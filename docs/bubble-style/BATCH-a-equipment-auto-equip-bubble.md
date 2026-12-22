# 一键装备结果气泡（A 组）

本轮属于 A 组第四十四批：`equipment/autoEquip` 的成功回执迁移到 `buildBubble`（失败/异常分支保留原 `FormatGui`）。

## 已改造

- `src/response/equipment/autoEquip/res.ts`（`/一键装备`）成功：
  - 原 `FormatGui` 的 `md` 串（逐部位 `✅ …装备了…` / `✔️ …（已是最佳）` / `➖ …无可用装备` / `❌ …reason` + `msg`）改为 `buildBubble` 标题 `一键装备结果`（原 title 同名）+ `section.lines`（逐部位行与 `msg` 顺序不变）。
  - 可选中与可选 `⚔️ 当前战力✊${power}` 保留为独立事实块（`power !== undefined` 条件不变）。
  - `interruption` 条件与原文案不变；`equipmentRecoveryTips('equipment.auto-equip', interruption)` 的每条 advice 转为 `section.lines=[tip.description]` + `section.actions=[{ label: tip.command.replace(/^\//,''), command: tip.command }]`（与原 `appendMiddlewareAdvice` 的 `createQuoteMarkdown([description],[label,command])` 同语义）；`recoveryChanges` 非空时追加事实块（原 `appendRecoveryChanges` 即 `section({ lines })`）。
  - 未改：参数/`equipment.auto-equip` 请求、`parseRobotEquipmentAutoEquip` 校验、`adviceRenderer` 失败回调（原 `FormatGui`）、catch 的 `一键装备失败，请稍后重试` + `equipmentRecoveryTips('equipment.auto-equip','一键装备失败，请稍后重试')`、logger；移除仅成功分支使用的 `appendRecoveryChanges` 导入。

## 测试更新

- `test/equipment-loadout-presentation.test.mjs` 成功行断言条件由仅 unequip 扩展到 `row.result.success`：统一用 `bubbleSemantics(actual)` 与旧输出 `bubbleSemantics` 深度比较（不再比较节点结构）；非成功行仍用 `withoutEquipmentRecovery(actual,row)` 与旧输出严格比较。
- 该旧夹具 `original` 与当前源码存在既有漂移（`autoEquip` 旧快照缺新 advice 文本/`/我的装备` 页脚等、另有 `expected advice count` 辅助断言），因此该测试的既有失败集合未变。

## 验证

- `--filter=equipment-loadout-presentation`（含 Go 夹具 132 行）：改动前 HEAD 基线 **1/3**（2 个既有失败），改后同为 **1/3**、失败集合一致。
- 对比图同源 Go `TestRobotBusinessEquipment(UnequipOne|AutoEquip|Loadout)` 的两条不同 `equipment.auto-equip` 成功回执：对改动前（b7c71c03）与改动后真实路由输出计算 `bubbleSemantics`，**两组深度相等**（text 52/52、106/106 字符；含 advice 建议文案与 `当前战力`）。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/equipment-auto-equip-before-after/comparison.png`
- 2 组：一键装备结果（已是最佳/装备成功/无可用装备等逐部位行 + msg + advice/战力/返还变化）。左右为同一 Go 夹具响应改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮（五常驻底栏）。

## 提交

- 功能提交见本轮 main 提交（范围：`src/response/equipment/autoEquip/res.ts`、`test/equipment-loadout-presentation.test.mjs`、本记录）。
