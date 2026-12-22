# 通知欢迎气泡（A 组）

本轮属于 A 组第九批：迁移共享欢迎气泡构建器 `src/notification/welcome.ts` 到 `buildBubble`，覆盖 `notification/welcome` 与 `notification/permission` 两个入口。

## 已改造

- `src/notification/welcome.ts` 的 `buildNotificationWelcome(event)`：
  - 三个分支（`guild.join` 入群指引、`private.friend.add` 加好友欢迎、`message-permission` 通知通道授权成功）全部改为 `buildBubble` 单个 `section`：文案、行顺序、行内按钮顺序与原实现逐字一致。
  - 保留原行为：`isPrivate` 按 `target.scope === 'c2c'`、`bid: event.UserId`、`mention: false`、`bar: false`（主动通知不挂常驻底栏）、原三种标题（`修仙 · 入群指引` / `修仙 · 欢迎道友` / `修仙 · 通知通道`）。
  - 说明与按钮仍在同一个引用块内（`section.actions` 紧随事实行输出）。
- 未改 `sendNotificationWelcome` 的平台判定、可用性/通道检查、`platformDeliveryLease` 租约、幂等回执、超时与收取逻辑。

## 覆盖入口

| 入口 | 说明 |
| --- | --- |
| `src/response/notification/welcome/res.ts` | 由 `sendNotificationWelcome` 调用 `buildNotificationWelcome` 发出上述三支气泡 |
| `src/response/notification/permission/res.ts` | `message-permission` 分支同样经 `sendNotificationWelcome`；另一分支的群申请处理与平台生命周期逻辑未动 |

## 验证

- 原版基线：`--filter=notification --offline` → 143/143 通过（改动前已跑）。
- 改后：同命令 → **143/143 通过**（含 `notification-welcome.test.ts` 的单引用块、按钮精确顺序、`bar:false` 无底栏按钮、文案与回执路径断言）。
- 备注：Windows 上该滤镜有两个用例在并行跑时偶发 `EBUSY: rmdir`（测试临时目录清理），隔离单跑与重跑完整滤镜均通过，判定为既有环境偶发，与本批展示改动无关。
- `node node_modules/@typescript/native/bin/tsc --noEmit` 通过；`src/notification/welcome.ts` ESLint `--max-warnings=0` 与 Prettier 通过。
- 离线真实路由/消息节点测试，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/welcome-notice-before-after/comparison.png`
- 3 组：入群欢迎、加好友欢迎、通知授权成功。左右两侧由同一组事件分别调用改动前（b7c71c03 worktree）/改动后的 `buildNotificationWelcome`，取实际 FormatGui 输出节点渲染；同目录有 `capture.ts`、before/after JSON 与 `render.py`。本批不挂常驻底栏（保留原 `bar:false`），图中无五底栏按钮。

## 提交

- main：`de24b486`（Optimize notification welcome bubbles，已推送；本行记录为后续文档补充提交）。
