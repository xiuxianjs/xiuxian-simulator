# 确认培元丹气泡（A 组）

本轮属于 A 组第十批：`peiyuanDan/confirm` 迁移到 `buildBubble`，并记录一个非展示入口复核结论。

## 已改造

- `src/response/peiyuanDan/confirm/res.ts`（`/确认培元丹`）：
  - 成功：`培元丹确认 ✅`（标题 `培元丹确认`），引用块首行 `培元丹确认已处理`；有属性变化时列出 `原预览变化回执（当前属性以属性面板为准）：` 与每条 `↑/↓/— 属性：旧值 → 新值（±变化）`；无变化时给 `本次没有属性变化；请核对属性面板，丹药不会因此返还。`
  - 页脚保留 `查看属性`（`/属性面板`），仅有变化时追加 `继续服用`（`/服用 培元丹 1`）。
  - 未改：参数校验（不接收额外参数）、`peiyuan.confirm` 读取、`parsePeiyuanConfirm`、`App` 的 `CONFIRM_FAILED` 处理与原 `sendMiddlewareReply` 失败分支（含 `withBusinessRecovery('peiyuan.confirm', …)`）。

## 本轮复核合格（非展示入口）

- `src/response/commandError/ignore/res.ts`：4 行空处理器，有意忽略匹配且不产生任何玩家气泡/按钮，无可排版内容；仅记录依据，未改代码。

## 验证

- 原版/改后 `node tools/run-framework-tests.mjs --filter=pill-confirmation --offline` → **87/87 通过**（`pill-confirmation-recovery.test.ts`：确认/取消/明悟丹的参数错误、失败通道、属性变化/无变化/幂等等既有断言全部保留）。
- `node node_modules/@typescript/native/bin/tsc --noEmit` 通过；改动文件 `npx eslint … --max-warnings=0` 与 Prettier 通过。
- 离线真实路由/消息节点测试，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/peiyuan-confirm-before-after/comparison.png`
- 2 组：确认培元丹 · 属性变化（两行 ↑/↓）、确认培元丹 · 无属性变化。左右为同一夹具在改动前（b7c71c03）/改动后真实路由发出的消息节点；同目录有 `capture.ts`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮（五常驻底栏）。

## 提交

- main：`0c36ba4a`（Optimize peiyuan confirmation bubble，已推送；本行记录为后续文档补充提交）。
