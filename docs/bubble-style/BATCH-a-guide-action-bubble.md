# 引气引导回执气泡（A 组）

本轮属于 A 组第十六批：`guide/action` 的失败回执迁移到 `buildBubble`。

## 已改造

- `src/response/guide/action/res.ts`（`/跳过引导`、旧的 `/继续` 引气按钮）：
  - 成功路径不变：仍只调用一次 `runRobotBusiness(event, 'guide.skip', {}, …, parentNext)`，不发送额外交接气泡。
  - `catch` 分支：原 `sendMiddlewareReply({ title:'引气入体', text:'暂时无法确认引气结果，请稍后核对。', buttons:[newcomerArrivalAction] })` 改为 `引气入体 ❌` + 引用块原因，行内保留 `引气入体` 按钮（`/跳过引导`，`autoEnter:true`）。
  - 未改：指令匹配（由路由 selects 处理）、`guide.skip` 参数 `{}`、父级 `next` 透传、失败时不重试。

## 验证

- 改动前基线（b7c71c03 worktree）：`node tools/run-framework-tests.mjs --filter=onboarding --offline` → 66 中 63 通过，3 个既有失败（`onboarding-milestones.test.ts`、`角色已建档但引导待补时发送恢复按钮`、`real scope isolates users…`）。
- 改后同命令 → 同样 63/66，失败用例名完全一致（既有失败非本批引入）；其中 `引气按钮和旧序章按钮都只请求一次引气结算` 用例通过（`/跳过引导`、`/继续` 各只请求一次 `guide.skip`）。
- `node node_modules/@typescript/native/bin/tsc --noEmit` 通过；改动文件 `npx eslint … --max-warnings=0` 与 Prettier 通过。
- 离线真实路由/消息节点测试，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/guide-action-before-after/comparison.png`
- 1 组：`/跳过引导` 服务端 500 时的失败回执（含 `引气入体` 手动按钮）。左右为同一夹具改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.ts`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮（五常驻底栏）。

## 提交

- main：`c7d500dd`（Optimize guide action fallback bubble，已推送；本行记录为后续文档补充提交）。
