# 切换功法成功气泡（A 组）

本轮属于 A 组第四十一批：`skillBook/switch` 的 `OK` 成功回执迁移到 `buildBubble`（选项列表/需确认/失败/异常分支保留原样）。

## 已改造

- `src/response/skillBook/switch/res.ts`（`/切换战技|被动技|神通 …`，三个处理器共用 `createSwitchHandler`）的 `case 'OK'` 成功：
  - 原 `FormatGui` 的 `md.addText(successMessage)` + `appendRecoveryChanges(md, switchResult.recoveryChanges)` 改为 `buildBubble`：`title: ''`（与原空标题一致）、`section.lines = successMessage.split('\n')` 保留 `✅ 切换成功`、`【${name}】`、`类型: ${skillType}`、可选 `已将【旧功法】切换为已学习状态`；`recoveryChanges` 非空时追加第二 `section`（原即 `section({ lines })` 的 blockquote）；`footer` 仍为 `查看我的功法`（`/我的功法`）。
  - 未改：三个 skillType 工厂、指令前缀/参数解析、`skill-books.switch` 参数 `{ skillType, bookId, confirm }`、内联 decode 校验（类型一致 / SHOW_LIST / OK / `confirmation_required`）、`SHOW_LIST` 的 `renderSkillSelectionList`、`NEED_CONFIRM` 旧 `FormatGui`（`⚠️ …`、`尚未切换`、确认切换/返回我的功法按钮）、失败 `adviceRenderer` 等分支；移除仅本分支使用的 `appendRecoveryChanges` 导入。

## 验证

- `--filter=skill-switch-presentation`（含 Go 夹具 126 行）：改动前 HEAD 基线 **1/2**，既有失败 `skill switching options, confirmation and transaction results preserve original group/private bubbles` 在 `assert.ok(bubbleSemantics(actual).text.includes('选择功法后由服务器检查；替换当前功法时需核对比较并确认'))`；改后同 1/2 同失败。
- 对比图同源夹具（Go `TestRobotBusinessSkillSwitch` 的两条 `code==='OK'` 不同回执）：改动前/后真实路由输出的 `bubbleSemantics` **深度相等**（text 19/19 与 72/72）。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/skill-switch-before-after/comparison.png`
- 2 组：切换功法成功（简短 `【…】`+类型 / 带 recoveryChanges 事实行；`查看我的功法` 页脚）。左右为同一 Go 夹具响应改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮（五常驻底栏）。

## 提交

- main：`cb1d5706`（Optimize skill book switch success bubble，已推送；本行记录为后续文档补充提交）。
