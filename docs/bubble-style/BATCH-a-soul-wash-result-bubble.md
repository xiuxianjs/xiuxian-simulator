# 本命物洗涤确认/取消结果气泡（A 组）

本轮属于 A 组第二十七批：`soulArtifact/washCancel` 与 `soulArtifact/washConfirm` 的成功回执迁移到 `buildBubble`（失败/拒绝对话由共享 `soulWashFeedback` 保持原样）。

## 已改造

- `src/response/soulArtifact/washCancel/res.ts`（`/取消本命物洗涤`）成功：
  - 标题 `本命物洗涤已放弃` ✅ + 引用块保留服务端 `result.message`；行内按钮改为同块 `actions`：`本命物信息`、`重新洗涤`（命令值不变，仍经 `FormatGui` 统一前缀）。
  - 未改：命令正则、`soul-artifacts.wash-cancel` 参数 `{}`、解析与 `status==='cancelled'` 校验、`soulWashFeedback` 失败回调、catch 的旧失败提示。
- `src/response/soulArtifact/washConfirm/res.ts`（`/确认本命物洗涤`）成功：
  - 标题 `本命物洗涤已保留` ✅ + 引用块保留服务端 `result.message`；第二事实块 `查看面板：` + 行内按钮 `本命物信息`（原引用块内手写按钮）。
  - 未改：命令正则、`soul-artifacts.wash-confirm` 参数 `{}`、解析校验、失败回调与 catch 的旧提示。
- 两文件移除了迁移后不再使用的 `commandText`、`markdownButtonLabel`、`FormatGui` 导入。

## 测试更新

- `test/soul-wash-decision-presentation.test.mjs` 成功行的整体 `deepEqual(actual, expected)` 快照替换为语义断言：文本必须含 `本命物洗涤`、若 `row.result.data.message` 为字符串必须出现、命令必须含 `/本命物信息`；非成功行原 `removeExpectedWashNode(expected,'restart')` 深比较与恢复辅助断言未改。新增 `bubbleSemantics` 导入。

## 验证

- `--filter=soul-wash-decision-presentation`（含 Go 夹具）→ 2 项中 1 通过、1 既有失败（`withoutSoulWashRecovery` 对非成功行期望 advice 数 1 实际 0）；改动前 worktree 同一滤镜同为 1/2 且同一用例失败，属既有恢复辅助断言漂移。
- 为确认成功断言，临时把该用例循环过滤为 `row.result.success` 后运行 → **2/2 通过**，随后还原过滤条件。
- `--filter=soul-wash --offline` → **97/97 通过**；`--filter=cultivation-recovery --offline` → **215/215 通过**（含洗涤确认/取消相关真实路由断言）。
- `node node_modules/@typescript/native/bin/tsc --noEmit` 通过；两文件 ESLint `--max-warnings=0` 与 Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/soul-wash-before-after/comparison.png`
- 2 组：取消本命物洗涤已放弃（`本命物信息`、`重新洗涤`）、确认本命物洗涤已保留（`查看面板：` + `本命物信息`）。左右为同一夹具改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.ts`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮（五常驻底栏）。

## 提交

- 功能提交见本轮 main 提交（范围：`src/response/soulArtifact/washCancel/res.ts`、`src/response/soulArtifact/washConfirm/res.ts`、`test/soul-wash-decision-presentation.test.mjs`、本记录）。
