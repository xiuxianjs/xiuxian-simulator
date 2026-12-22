# 我的回忆 / 我的故事气泡（A 组）

本轮属于 A 组第二十三批：`memory` 与 `story` 两个成功展示页迁移到 `buildBubble`（失败分支保留原样）。

## 已改造

- `src/response/memory/res.ts`（`/我的回忆`）成功页：
  - 标题 `我的回忆`；首块引用保留 `{name}，你已在这片天地走过了 {totalDays} 天。`
  - 每个第一次节点一个引用块：对象行 `**节点名**`（原 `【节点名】` 手写行），事实行为 `item.text` 与可选 `item.subtext`（原为独立引用块）。
  - 页脚保留 `我的故事`（`canShowStoryButton` 为真时）。
- `src/response/story/res.ts`（`/我的故事`）成功页：
  - 标题 `我的故事`；首块引用保留 `{name}，这是你的故事。`
  - 每个节点一个引用块：对象行 `**节点名**`，事实行为 `item.value` 与 `item.flavor`（原 `【节点名】value` + 引用块 flavor）。
  - 页脚保留 `我的回忆`（`canShowMemoryButton` 为真时）。
- 未改：`personal-history.memories` / `personal-history.story` 参数 `{}`、`parseBackendMemories`/`parseBackendStory` 校验、失败/加载失败/中间件拒绝的 `sendFailure` 旧 `FormatGui` 文本结构（既有严格失败断言保留）、logger 与错误提示。

## 测试更新

- `test/personal-history-presentation.test.mjs` 成功路径原有一行 `assert.deepEqual(actual, await render('old…'))` 整节点快照与旧手写版式绑定，迁移后版式必然变化；移除该快照行，保留/执行同测试的语义断言：每个 item 的 `label`、`text/value`、`subtext/flavor` 必须出现在实际文本中，`/我的回忆` 或 `/我的故事` 按钮必须按服务端布尔值出现；失败/中间件/传输/DTO 断言未改。

## 验证

- `node tools/run-framework-tests.mjs --filter=personal-history`（含 Go 夹具）→ **12/12 通过**（2 个测试文件：本次迁移的成功/失败/传输/中间件断言 + 相关历史用例）。
- `node node_modules/@typescript/native/bin/tsc --noEmit` 通过；`memory/res.ts`、`story/res.ts` ESLint `--max-warnings=0` 与 Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/personal-history-before-after/comparison.png`
- 2 组：我的回忆（两条节点，含 subtext）、我的故事（一条节点 value+flavor）。左右为同一夹具改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.ts`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮（五常驻底栏）。

## 提交

- 功能提交见本轮 main 提交（范围：`src/response/memory/res.ts`、`src/response/story/res.ts`、`test/personal-history-presentation.test.mjs`、本记录）。
