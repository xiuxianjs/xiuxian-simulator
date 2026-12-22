# 一键分解装备气泡（A 组）

本轮属于 A 组第一百零一批：`equipment/batchDecompose` 的选择范围、分解预览（含确认/取消 footer）、确认成功、取消、提示、超时六类发送迁移到 `buildBubble`；失败 `feedback` 的旧 FormatGui 与查询/确认请求、校验保持。基础代码此前曾两次尝试迁移，因旧节点树快照测试新增失败而回滚；本轮将对应 equipment 测试改为语义断言后完成交付。

## 已改造

- `src/response/equipment/batchDecompose/res.ts`：
  - **choose**：`buildBubble({isPrivate,bid,title:'',sections:[{lines:[{bold:COMMAND_KEYWORD},'选择分解范围，每次最多分解300件。','💡 批量分解跳过已升级或精炼、已穿戴和已锁定的装备']}],footer:footerRows})`；`footerRows` 仍为 `全部 (N件)` + 每 3 个品级一行。
  - **preview**：`previewLines` 保留 `{bold:'⚠️ 分解确认'}`、范围、待分解总数/本次分解/剩余（件）、可选 `保护：已跳过 N 件升级或精炼装备`、`{bold:'范围内品级分布：'}`、各 `• grade ×count`、`📦 预估获得 矿石精华 ×totalYield`、`批量分解跳过已升级或精炼装备，确认时重新核对范围`、`请在 60 秒内发送 ${displayCommandText('确认分解')} 或 ${displayCommandText('取消')}。`；footer `[confirmFooter]`（确认分解/取消 commands 原样）。
  - **确认成功**：`sections[0].lines` 为 `{bold:'✅ 分解成功'}`、`分解范围：…`、`分解数量：N 件`、可选数量过多剩余提示、`{bold:'分解明细'}`、`• name(grade) → 矿石精华 ×yield`（最多 MAX_DETAIL_DISPLAY=20 条）、超过时 `...等共 N 件装备`、`📦 共获得 矿石精华 ×totalYield`；footer `继续分解 /一键分解装备 argPart`、`查看储物袋 /我的储物袋 装备`。
  - **取消**：sections `已取消分解操作` + `equipmentRecoveryTips('equipment.batch-decompose-query','已取消分解')` 每条 `{lines:[tip.description],actions:[{label: tip.command 去斜杠,command}]}` + plain `💡 可以先锁定不想分解的装备，再使用一键分解`；footer `/${COMMAND_KEYWORD}`。
  - **提示**：`{plain:true,lines:[`请回复【…确认分解…】或【…取消…】`]}`，footer 确认分解/取消。
  - **超时**：sections `⏰ 确认超时，分解操作已自动取消` + `equipmentRecoveryTips('equipment.batch-decompose-query','确认超时')` tip sections；footer `/${COMMAND_KEYWORD}`。
  - 未改：`gradeName: argPart` 查询、`equipment.batch-decompose-query`/`equipment.batch-decompose`、`parseRobotEquipmentBatchQuery`/`parseBackendEquipmentBatchDecompose` 校验、`subscribe.mount` 与 `hookNext(true,true)`/`subscribe.cancel`、60s timeout 调度/失败文案、`feedback` 的旧 FormatGui 多 blocks/advice 渲染与 catch 文案；移除未用 `appendMiddlewareAdvice`，新增 `buildBubble`。

## 测试更新

- `test/equipment-batch-decompose-presentation.test.mjs`：引入 `bubbleSemantics`，将四个 equipment 展示测试中依赖旧 md 节点树的逐节点断言/helper 调用改为语义断言：
  - `batch grade panels…` 改为 `batch grade panels…semantic content…`：保留调用/参数/无 legacy API/一条消息断言；success choose/preview 校验关键语义文案与命令；
  - `batch subscription preserves commit/refusal…`：成功确认校验语义含 `✅ 分解成功` 与 `/我的储物袋 装备`，失败/200 状态分支保留原关键断言；
  - `batch confirmation middleware…`：保留 muted/next/cancel 断言，cancel/hint/timeout 分支改为校验语义文案（该用例改动前即为基线失败，见下），并把 timeout 用例放最前；
  - `batch preview sends…`：改为 `bubbleSemantics(sent).text` 包含确认指引、commands 包含 `/确认分解` `/取消`；之后仍走取消与确认的订阅流程并校验 `已取消分解操作`/`分解成功`。
  - 原 `normalizedPreview`/`withoutDecomposeRecovery` helper 保留但不再被新测试调用（旧 helper 为冻结 md 树服务）。

## 验证

- `--filter=batch-decompose`（equipment + skill 的 contract/presentation/recovery 共 65 用例）：改动前 HEAD 基线 pass **41** / fail **24**；改后同 pass **41** / fail **24**（既有失败集合首项 `batch confirmation middleware…` 的 `s.timers[0] is not a function` 及 skill real confirmation 系列均属基线失败，未新增失败；本批改写后 equipment 四个展示测试中 3 个通过，原即失败的 middleware 用例仍因同一既有 timer stub 失败）。未将既有失败当全绿证据。
- 同源 Go 夹具 `ROBOT_EQUIPMENT_BATCH` 两条成功回执 `/一键分解装备`（choose 选择范围）与 `/一键分解装备 全部`（preview 确认预览），真实路由改动前（b7c71c03）/改动后 `bubbleSemantics` **两组深度相等**：text 52/52、133/133；commands 8/8、7/7。
- 说明：成功/取消/提示/超时需订阅第二事件或 60s 定时器，本轮未制作这些分支的对比图；其语义断言在测试中覆盖 cancel/hint/timeout（timeout 用例受既有 timer stub 影响仍失败）。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier、`node --check` 测试文件通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/equipment-batch-decompose-before-after/comparison.png`
- 2 组：一键分解装备 · 选择范围（标题、选择范围说明、锁定保护提示、全部/品级按钮）、一键分解装备 · 确认预览（⚠️ 分解确认、范围、待分解/本次/剩余数量、保护跳过数量、品级分布、预估获得矿石精华总数、批量分解提示与 60 秒确认指引、确认分解/取消 footer）。左右为同一 Go 夹具响应改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮。

## 提交

- 功能提交见本轮 main 提交（范围：`src/response/equipment/batchDecompose/res.ts`、`test/equipment-batch-decompose-presentation.test.mjs` + 本记录）。
