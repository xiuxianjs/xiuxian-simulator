# 妖塔重置成功气泡（A 组）

本轮属于 A 组第二十九批：`demonTower/reset` 的成功回执迁移到 `buildBubble`（失败/异常分支保留原样）。

## 已改造

- `src/response/demonTower/reset/res.ts`（`/妖塔重置`）成功：
  - 标题 `妖塔重置` ✅ + 引用块保留服务端 `loaded.data.message` 原文。
  - 页脚按原顺序保留：`挑战1🌟`、`挑战2🌟`、`挑战3🌟`、`妖塔扫荡`、`妖塔信息`（命令 `/妖塔挑战 1|2|3`、`/妖塔扫荡`、`/妖塔` 不变）。
  - 未改：`sendFailure`（`FormatGui` + `万宝楼`/`本命物` 失败页脚）、`runRobotBusiness('demon-tower.reset', {}, parseReset, …)`、中间件拒绝回调、`.catch` 兜底提示与 `handled` 语义。

## 验证

- `--filter=demon-tower-actions`（含 Go 夹具）→ **5/5 通过**：其中 `reset keeps the server receipt and navigation after spending one flag` 已按服务端 message 与 `/妖塔扫荡`、`/妖塔` 命令做包含断言（原测试不依赖整体节点快照），迁移后通过；失败/传输/中间件用例继续通过。
- `node node_modules/@typescript/native/bin/tsc --noEmit` 通过；改动文件 ESLint `--max-warnings=0` 与 Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/demonreset-before-after/comparison.png`
- 1 组：妖塔重置成功（服务端回执 + 5 个原页脚按钮）。左右为同一夹具改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.ts`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮（五常驻底栏）。

## 提交

- main：`29ec8fc7`（Optimize demon tower reset bubble，已推送；本行记录为后续文档补充提交）。
