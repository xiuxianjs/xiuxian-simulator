# 学习功法成功气泡（A 组）

本轮属于 A 组第三十九批：`skillBook/learn` 的 `learned` 成功回执迁移到 `buildBubble`（确认预览/失败/异常分支保留原样）。

## 已改造

- `src/response/skillBook/learn/res.ts`（`/学习功法 <实例ID> [确认]`）成功（`outcome === 'learned'`）：
  - 原 `FormatGui` 的 `md.addText(successMessage)` + 空行改为 `buildBubble`：`title: ''`（与原空标题一致，不新增可见文本）、单一 `section.lines = successMessage.split('\n')`，`footer` 仍为 `我的功法`（`/我的功法`）。
  - `successMessage` 文本逐字不变：`✅ 学习成功`、`【${name}】`、`类型: ${skillType}`，替换时 `已替换旧功法`、`熟练度继承: N%`、`📦 折算经验: N`、返还基础/升级经验与残页明细（`├─`/`└─`/`  •` 行原文）。
  - 未改：指令/参数解析与参数错误提示、`skill-books.learn` 参数 `{ bookId, confirm }`、`parseRobotSkillBookLearn` 校验、`confirmation_required` 预览分支旧 `FormatGui`（`⚠️ …` + `尚未替换 · 确认后按下列内容替换与返还` + 确认替换/返回我的功法按钮）、失败/中间件 `adviceRenderer` + `sendMiddlewareReply`、catch 提示、logger。

## 验证

- `--filter=skill-learn-presentation`（含 Go 夹具）：改动前 HEAD 基线 **2/3**，既有失败 `learning receipts preserve original group/private bubbles and exact confirmation/refund details`（预览补文的 advice/文本断言漂移）；改后同为 2/3 同用例失败，非本批引入。
- 对比图同源夹具（Go `TestRobotBusinessSkillLearn` 的两条 `learned` 成功回执）在改动前/后真实路由输出上计算 `bubbleSemantics`：**两组 `text` 与 `commands` 完全相等**（`JSON.stringify` 深度相等；114/114 与 19/19 字符），证明迁移未改变事实文本与命令集；`bubbleSemantics` 是 `skill-learn-presentation` 成功路径的现有判据。
- `node node_modules/@typescript/native/bin/tsc --noEmit` 通过；`learn/res.ts` ESLint `--max-warnings=0` 与 Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/skill-learn-before-after/comparison.png`
- 2 组：学习功法成功（带替换/返还明细的一条、简短一条）。左右为同一 Go 夹具响应改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮（五常驻底栏）。

## 提交

- main：`c758dec3`（Optimize skill book learn success bubble，已推送；本行记录为后续文档补充提交）。
