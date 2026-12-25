# 分解功法成功气泡（A 组）

本轮属于 A 组第四十二批：`skillBook/decompose` 的成功回执迁移到 `buildBubble`（参数错误/失败/异常分支保留原样）。

## 已改造

- `src/response/skillBook/decompose/res.ts`（`/分解功法 <实例ID>`）成功：
  - 原 `FormatGui` 的 `md.addText(successMessage)` + 空行改为 `buildBubble`：`title: ''`（与原空标题一致）、单一 `section.lines = successMessage.split('\n')`；`footer` 仍为 `查看储物袋`（`/我的储物袋 功法`）。
  - `successMessage` 文本逐字不变：`✅ 分解成功`、`【${name}】`、`类型: ${skillType}`、`品级: ${grade}`、`境界: ${realm}`、`📦 折算经验: ${totalExp}`、`└─ 基础返还: ${baseExp}`、可选 `获得功法残页:` 与逐条 `  • name xN (E经验/个)`。
  - 未改：参数解析与参数错误提示、`skill-books.decompose` 参数 `{ bookId }`、`parseBackendSkillBookDecompose` 校验、`failure = adviceRenderer(reply => sendMiddlewareReply(e, withBusinessRecovery('skill-books.decompose', reply), 'footer'))`、catch 提示；移除未使用的 `FormatGui`/`Format` 导入；保留 `export default response`。

## 验证

- `--filter=skill-decompose-presentation`（含 Go 夹具 86 行）：改动前 HEAD 基线 **1/2**（`expected advice count` advice 辅助断言，既有漂移）；改后同 1/2 同失败。
- 为验证成功语义：临时过滤为 `branch==='business' && result.success` 运行 → **2/2 通过**（成功行 `bubbleSemantics(actual)` 与旧输出深度相等），随后恢复原过滤条件。
- 对比图同源 Go `TestRobotBusinessSkillDecompose` 成功回执：改动前/后真实路由输出 `bubbleSemantics` **深度相等**（text 97/97 字符）。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/skill-decompose-before-after/comparison.png`
- 1 组：分解功法成功（`【…】`、类型/品级/境界、折算经验与基础返还/残页明细，`查看储物袋` 页脚）。左右为同一 Go 夹具响应改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮（五常驻底栏）。

## 提交

- main：`5dcd0c0a`（Optimize skill book decompose success bubble，已推送；本行记录为后续文档补充提交）。
