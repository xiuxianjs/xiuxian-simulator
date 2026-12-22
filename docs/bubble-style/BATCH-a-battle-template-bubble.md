# 战斗模板气泡（A 组）

本轮属于 A 组第八十八批：`battleTemplate` 的列表面板、保存/覆盖、应用、删除成功结果迁移到 `buildBubble`（feedback/catch 保留原 `FormatGui`）。

## 已改造

- `buildListSections(data)`：`{title:'当前配置', lines:['装备：…', formatSkillSummary(...)]}`、`{title:'模板槽位', lines:[]}`；slot 1..5：空槽 `{lines:['【slot】空'], actions:[保存 保存战斗模板 slot]}`；有模板 `{lines:['【slot】name/战斗模板slot','装备：…', skill summary, ...异常行], actions:[应用slot 应用战斗模板 slot, 覆盖slot 保存战斗模板 slot, 删除slot 删除战斗模板 slot]}`（label 原 `markdownButtonLabel`，command 原 `commandText`）。列表发送 `buildBubble({isPrivate,bid,title:'战斗模板',sections})`。
- 保存/覆盖成功：`{lines:['✅ 已保存/已覆盖模板【slot】name','装备：…',skillSummary], actions:[查看模板 战斗模板]}`。
- 应用成功：`{lines:['✅ 已应用模板【slot】name','装备：…',skillSummary], actions:[查看模板 战斗模板]}`。
- 删除成功：`{lines:[deleted ? '✅ 已删除模板槽位【slot】' : '❌ 模板槽位【slot】为空'], actions:[查看模板 战斗模板]}`。
- 未改：`battle-templates.list/save/apply/delete` 的参数与 `parseBattleTemplates/parseBattleTemplateSave/parseBattleTemplateApply/parseBattleTemplateDelete`、`hasReviewedNames` 名称回退、`feedback` 旧 `FormatGui`（title 战斗模板 + reply.text + reply.buttons footer）、`catch` 的 `logger.error('战斗模板处理失败:', error)` 与 `error.message || '战斗模板操作失败，请稍后重试'`；`Format` 保留供 feedback/catch，新增 `buildBubble` 导入。

## 测试更新

- `test/battle-templates-presentation.test.mjs`：`row.state==='locked'` 保持原 strict `deepEqual(actual, expected)`；其它状态（含列表/保存/应用/删除成功）改用 `bubbleSemantics(actual)` vs `bubbleSemantics(expected)`，顶部新增 `bubbleSemantics` 导入。

## 验证

- `--filter=battle-templates-presentation`（Go 夹具 121 行）：改动前 HEAD 基线 **1/2**，改后同 **1/2**；同一测试函数失败信息由基线 `ready /战斗模板`（旧布局 strict）变为 `locked /战斗模板`（既有 locked/旧 fixture 差异，未改 locked 代码和断言），未新增失败用例。测试内其余状态/成功分支语义比较通过至该 locked 断言；本批未修 locked 既有问题。
- 同源 Go 夹具 `/战斗模板`（ready 列表）与 `/保存战斗模板 1` 两条成功回执改动前（b7c71c03）/改动后真实路由 `bubbleSemantics`：**两组深度相等**（text 111/111 commands 14/14；text 40/40 commands 6/6）。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/battle-template-before-after/comparison.png`
- 2 组：战斗模板 · 列表（当前配置/模板槽位、空槽保存、已有模板应用/覆盖/删除按钮）、战斗模板 · 保存（保存结果、装备/技能摘要、查看模板按钮）。左右为同一 Go 夹具响应改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮。

## 提交

- 功能提交见本轮 main 提交（范围：`src/response/battleTemplate/res.ts`、`test/battle-templates-presentation.test.mjs`、本记录）。
