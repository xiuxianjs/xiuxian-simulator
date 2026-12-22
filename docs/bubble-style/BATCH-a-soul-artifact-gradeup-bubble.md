# 本命物升品气泡（A 组）

本轮属于 A 组第三十四批：`soulArtifact/gradeUp` 的成功回执迁移到 `buildBubble`（失败/格式错误/异常/材料不足分支保留原样）。

## 已改造

- `src/response/soulArtifact/gradeUp/res.ts`（`/本命物升品 [实例ID]`）成功：
  - 标题 `本命物 · 升品` ✅ + 事实块 `「${artifact.name}」升品成功`；第二事实块保留 `品级：${previousGradeName} → ${newGradeName}`、`消耗：同名${previousGradeName} ×${consumed}`。
  - 页脚原样保留：`本命物信息`（`/本命物信息`）、`返回详情`（`/本命物详情 ${instanceId}`，仅带实例号时）。
  - 未改：命令正则与 `instanceId` 解析、`soul-artifacts.grade-upgrade` 参数 `{ instanceId }`、`parseSoulArtifactGradeUpgrade` 校验、`renderFailure` 材料不足结构化解析与 `withBusinessRecovery`/`sendMiddlewareReply`、`renderResultUnknown`、格式错误提示、logger。
  - 导入 `buildBubble`（从 `@src/response/presentation/bubble`）；未删除失败路径仍使用的 `createQuoteMarkdown`/`FormatGui`/`Format` 等。

## 测试更新

- `test/soul-grade-presentation.test.mjs`（Go 夹具 217 行）原成功/失败均 `deepEqual(actual, original)`；把**成功行**改为语义断言：`「artifact.name」升品成功`、`品级：旧 → 新`、`消耗：同名旧 ×consumed` 必须出现，且出现 `/本命物信息`；非成功行保留原 `deepEqual(actual, original)`（既有基线失败不放大）。

## 验证

- `--filter=soul-grade-presentation`（含 Go 夹具）改动前基线 **0/2**（217 行夹具与当前源稿的多处节点漂移，首个 `ready /本命物升品 99` 即失败；`soul-grade-contract` 的 framework 离线滤镜同为 3/5，2 个同名不同品材料不足用例亦为基线既有失败）；改后仍 0/2、失败集合一致。
- 为验证成功语义断言：临时过滤仅跑 `state!=='muted' && result.success` 且合法命令文本的行 → **第一用例通过**（余 1 个既有 transport 断言失败，`soul-grade-contract` 离线基线相同），随后恢复原过滤条件。
- `node node_modules/@typescript/native/bin/tsc --noEmit` 通过；改动文件 ESLint `--max-warnings=0` 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/soul-grade-before-after/comparison.png`
- 2 组：本命物升品（不指定实例，页脚无返回详情）、本命物升品指定实例 9（带 `返回详情`）。左右为同一 Go 夹具响应改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮（五常驻底栏）。

## 提交

- 功能提交见本轮 main 提交（范围：`src/response/soulArtifact/gradeUp/res.ts`、`test/soul-grade-presentation.test.mjs`、本记录）。
