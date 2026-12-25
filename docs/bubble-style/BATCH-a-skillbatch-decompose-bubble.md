# 一键分解功法气泡（A 组）

本轮属于 A 组第一百批：`skillBook/batchDecompose` 的选择范围、分解预览（含确认/取消 footer）、确认成功、取消、提示、超时六类发送迁移到 `buildBubble`；查询/确认请求、订阅等待与校验保持。

## 已改造

- `src/response/skillBook/batchDecompose/res.ts`：
  - **choose**：`buildBubble({isPrivate,bid,title:'',sections:[{lines:[{bold:'一键分解功法'},'选择分解范围，每次最多分解300本。','💡 已锁定、已学习、使用中的功法不会被分解']}],footer:footerRows})`；`footerRows` 仍按原 `全部 (N本)` + 每 3 个品级一行 `name (count本)` 构建。
  - **preview**：`previewLines` 依次 `{bold:'⚠️ 分解确认'}`、`分解范围：…`、`待分解总数：N 本`、`本次分解：N 本；剩余：N 本`、`{bold:'范围内品级分布：'}`、各 `• 名称 ×count`、`预估总经验：…`、有预估物品时 `{bold:'预估获得：'}` + `• name xamount`、`确认时重新筛选当前品级范围；要保留的功法请先锁定`、`请在 60 秒内发送 ${displayCommandText('确认分解')} 或 ${displayCommandText('取消')}。`；footer `[confirmFooter]`（确认分解/取消，commands 原样）。
  - **OK（确认成功）**：`sections:[{lines:[{bold:'✅ 分解成功'}, ...okLines.slice(1)]}]`，`okLines` 为 `分解范围：…`、可选 `数量过多，本次已分解N本，剩余N本可分解。`、`分解数量：N 本`、`总计折算经验：…`、有物品时 `获得功法残页：` + `• name xquantity`；footer `继续分解 /一键分解功法 argPart`、`查看储物袋 /储物袋 功法`。
  - **取消**：sections `已取消分解操作` + `withBusinessRecovery('skill-books.batch-decompose-query',{title:'',heading:'',text:'已取消分解操作',buttons:[],advice:[]}).advice` 每条 `{lines:[tip.description],actions:[{label: tip.command 去斜杠,command}]}` + plain `💡 可以先锁定不想分解的功法，再使用一键分解`；footer `分解预览 /一键分解功法`。
  - **提示**：`{plain:true,lines:[\`请回复【${displayCommandText('确认分解')}】或【${displayCommandText('取消')}】\`]}`，footer `[hintFooter]`（确认分解/取消 commands 原样）。
  - **超时**：sections `⏰ 确认超时，分解操作已自动取消` + `withBusinessRecovery('skill-books.batch-decompose-query',{…text:'确认超时'…}).advice` 每条 → tip section；footer `分解预览 /一键分解功法`。
  - 未改：`feedbackFor`/`feedback`/`executeFeedback`（adviceRenderer→sendMiddlewareReply/withBusinessRecovery）、参数 `gradeName: argPart`、`skill-books.batch-decompose-query`/`skill-books.batch-decompose`、`parseRobotSkillBookBatchQuery`/`parseBackendSkillBookBatchDecompose` 校验、`BackendAPIError ROBOT_RECEIPT_UNAVAILABLE` 的旧 sendMiddlewareReply 分支、`subscribe.mount` 等待与 `hookNext(true,true)`/`subscribe.cancel`、60s timeout 调度/文案与失败提示句；移除未用 `Format`/`FormatGui`/`appendMiddlewareAdvice`，新增 `buildBubble`。

## 验证

- `--filter=batch-decompose`（包含 equipment 与 skill 的 contract/presentation/recovery 共 65 用例）：改动前 HEAD 基线 pass **41** / fail **24**，改后同 pass **41** / fail **24**（同既有失败集合首项等；既有 recovery 断言如 `请在60秒内回复【/确认分解】或【/取消】` 均为基线旧问题，测试未改；未把该测试当通过证据）。
- 同源 Go 夹具 `ROBOT_SKILL_BATCH` 两条成功回执 `/一键分解功法`（mode choose 选择范围）与 `/一键分解功法 全部`（mode preview 确认预览）经真实路由改动前（b7c71c03）/改动后 `bubbleSemantics` **两组深度相等**：text 48/48、136/136；commands 7/7。
- 说明：确认成功/取消/提示/超时分支需要订阅中的第二事件（确认/取消）或 60s 定时器，本轮未制作这些分支的对比图，只完成 `tsc`/ESLint/代码对照并在同一失败基线集合下运行测试；此限制诚实记录。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/skill-batch-decompose-before-after/comparison.png`
- 2 组：一键分解功法 · 选择范围（标题、选择范围说明、锁定保护提示、全部/品级按钮）、一键分解功法 · 确认预览（⚠️ 分解确认、范围、待分解/本次/剩余数量、品级分布、预估总经验/物品、确认时提示与 60 秒确认指引、确认分解/取消 footer）。左右为同一 Go 夹具响应改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮。

## 提交

- main：`ba0b48a3`（Optimize batch skill decompose bubbles，已推送；本行记录为后续文档补充提交）。
