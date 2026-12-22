# 取消培元丹气泡（A 组）

本轮属于 A 组第二十五批：`peiyuanDan/cancel` 的成功回执迁移到 `buildBubble`（失败/拒绝分支保留原样）。

## 已改造

- `src/response/peiyuanDan/cancel/res.ts`（`/取消培元丹`）成功路径：
  - 标题 `取消培元丹` ✅ + 引用块 `培元丹效果已取消`、服务端 `result.data.message`（含「2颗培元丹不返还」等原文）。
  - 页脚保留 `查看属性`（`/属性面板`）与 `继续服用`（`/服用 培元丹 1`）；原有 `sendMiddlewareReply` 失败分支（`adviceRenderer` + `withBusinessRecovery('peiyuan.cancel', …)`，含 `not_pending`）保持原样，不重试。
  - 未改：命令正则与提示、`peiyuan.cancel` 参数 `{}`、`parseBackendPeiyuanCancel` 校验、`logger.error`。

## 测试更新

- `test/peiyuan-cancel-presentation.test.mjs` 成功分支原为 `deepEqual(actual, expected)` 整体节点快照（绑定旧手写版式），替换为语义断言：`row.result.data.message` 必须出现在输出、`/属性面板` 与 `/服用 培元丹 1` 命令必须出现；失败分支的 `bubbleSemantics` 比较与其余断言未改。

## 验证

- `node tools/run-framework-tests.mjs --filter=peiyuan-cancel`（含 Go 夹具）→ 2 项中 1 通过、1 既有失败（`withoutExpectedAdvice` 对非成功行期望 advice 数 1 实际 0）；改动前 worktree 同一滤镜同为 1/2 且同一用例失败，属既有断言漂移。成功回执的语义断言与 `pill-confirmation` 全部通过。
- `node tools/run-framework-tests.mjs --filter=pill-confirmation --offline` → **87/87 通过**（取消成功/未待确认/参数错误/幂等等）。
- `node node_modules/@typescript/native/bin/tsc --noEmit` 通过；改动文件 `npx eslint … --max-warnings=0` 与 Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/peiyuan-cancel-before-after/comparison.png`
- 1 组：`/取消培元丹` 已取消成功回执（含 `查看属性`、`继续服用` 页脚）。左右为同一夹具改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.ts`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮（五常驻底栏）。

## 提交

- 功能提交见本轮 main 提交（范围：`src/response/peiyuanDan/cancel/res.ts`、`test/peiyuan-cancel-presentation.test.mjs`、本记录）。
