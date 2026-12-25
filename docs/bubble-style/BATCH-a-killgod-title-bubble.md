# 领取杀神称号气泡（A 组）

本轮属于 A 组第七批：`killGodList/claimTitle` 迁移到 `buildBubble`，与首批称号入口保持一致。

## 已改造

- `src/response/killGodList/claimTitle/res.ts`（`/领取杀神称号`）：
  - 成功：`领取杀神称号 ✅` + 引用块 `已获得称号「杀神」`，页脚保留 `杀神榜`、`我的称号` 两个入口。
  - 异常/兜底：`领取杀神称号 ❌` + 原因行，保留 `titleRecoveryTips('pvp.kill-god-title-claim', …)` 的恢复说明与核对按钮（`/我的称号`、`/杀神榜` 等），页脚同样保留两个入口。
  - 服务端中间件拒绝分支继续调用 `sendMiddlewareReply`，只在原有按钮前补充同一组页脚按钮；不改写服务端文案、不发重复请求。
  - 未改：`pvp.kill-god-title-claim` 参数 `{}`、解析器 `parseRobotKillGodTitleClaim`、原 command 与权限/上榜条件判断。

## 验证

- 复用既有 `test/framework/title-recovery.test.ts`（含 kill-god 领取的 HTTP/feedback 双通道拒绝、畸形回执、无权限/上榜条件、成功回执与私聊群聊）：
  `node tools/run-framework-tests.mjs --filter=title --offline` → 87/87 通过。
- `node node_modules/@typescript/native/bin/tsc --noEmit` 通过；改动文件 `npx eslint … --max-warnings=0` 与 Prettier 通过。
- 离线真实路由/消息节点测试，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/killgod-title-before-after/comparison.png`
- 2 组：领取成功、服务端拒绝（拒绝路径经中间件渲染，改前后保持一致，用于确认未改文案/命令）。同目录保留 `capture.ts`、before/after JSON 与 `render.py`；蓝字为 `MD.button`，灰框为 `BT.group` 普通按钮（五常驻底栏）。

## 提交

- main：`d58e4960`（Optimize kill-god title claim bubble，已推送；本行记录为后续文档补充提交）。
