# 神魂操作结果气泡（A 组）

本轮属于 A 组第五十一批：`soulPath/confirm` 的成功回执迁移到 `buildBubble`（凭证格式无效/失败/异常分支保留 `sendMiddlewareReply`）。

## 已改造

- `src/response/soulPath/confirm/res.ts`（`/确认神魂 <token>`）成功：
  - 原 `sendSoulGui(e,'神魂操作结果',md,footer)` 的 md 分支拼装改为 `buildBubble`（`title:'神魂操作结果'`，`isPrivate: e.isPrivate ?? e.name?.startsWith('private.') ?? false`，`bid:e.UserId`）：
    - `mode==='choose'`：`result.message` 按 `。` 拆为首行标题 + 其余句；`已领悟【${nodeName}】。` 单独事实块；
    - 其它 mode 的 `result.path`：同构（`path.message` + `path.nodeName`）；
    - `result.nurture`：`重选 · directionName · tierName`、`稳定 a → b · 感悟 ±N · 熟练 ±N`（正数带 `+` 原逻辑照旧）、`新额外材料：…` 或 `无`。
  - 页脚原顺序：`道途印证`（`/道途印证`）、`道途`（`/元婴道途`）、`温养`（`/元婴神魂`）。
  - 未改：`getCommandArgument(e.MessageText,'确认神魂')` token 解析、`choose:` 前缀判断、`isSoulConfirmationToken` 格式校验与无效凭证提示 `确认凭证格式无效，请返回本人当前面板重新预览，不附其他参数或借用他人凭证。`、`soul-path.confirm` 参数 `{ token }`、内联 decode 校验（mode/choose 对应、path.message/nodeName 非空）、`adviceRenderer` + `withBusinessRecovery('soul-path.confirm', withoutSoulConfirmationActions({...reply,title:…}))` + `sendMiddlewareReply(...,'footer')` 失败路径、catch 的 `神魂确认结果未获完整确认，请先核对当前状态与原回执，不重复提交旧凭证。`、logger；移除不再使用的 `addSoulQuote`/`sendSoulGui`/`Format` 导入并修 arrow-linebreak lint。

## 验证

- `--filter=soul-confirm-presentation`（含 Go 夹具 28 行）：改动前 HEAD 基线 **1/2**（既有 `one explicit receipt note` 辅助断言失败），改后同 1/2 同失败。
- 对比图同源 Go `TestRobotBusinessSoulConfirm` 的 4 条成功回执（choose / action path 两条 / action nurture）：改动前（b7c71c03）/改动后真实路由输出 `bubbleSemantics` **四组全部深度相等**（text 40/40、42/42、38/38、54/54；commands 8/8）。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/soul-confirm-before-after/comparison.png`
- 4 组：神魂操作结果（choose 领悟、path 两条、nurture 重选）。左右为同一 Go 夹具响应改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮（五常驻底栏）。

## 提交

- main：`dff4a769`（Optimize soul path confirmation result bubble，已推送；本行记录为后续文档补充提交）。
