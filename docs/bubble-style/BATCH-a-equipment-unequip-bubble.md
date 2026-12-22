# 卸下装备成功气泡（A 组）

本轮属于 A 组第四十三批：`equipment/unequipItem` 的成功回执迁移到 `buildBubble`（失败/异常分支保留原 `FormatGui`）。

## 已改造

- `src/response/equipment/unequipItem/res.ts`（`/卸下武器…`）成功：
  - 原 `md.addText('成功卸下'+equipmentTypeName)` + `appendRecoveryChanges(md, result.data.recoveryChanges)` 改为 `buildBubble`：`title: ''`、第一 `section.lines = ['成功卸下' + equipmentTypeName]`，`recoveryChanges` 非空时第二 `section.lines = recoveryChanges`（原 append 即 `section({ lines })` 的 blockquote）；`footer` 仍为 `我的装备`（`/我的装备`）。
  - 未改：equipmentType 解析与调用 `equipment.unequip-one` 参数、`parseRobotEquipmentUnequipOne` 校验、`adviceRenderer` 失败回调（原 `FormatGui` 文本/quote/blocks/advice/footer 按钮）、catch 的 `卸下装备操作失败，请稍后重试` + `equipmentRecoveryTips('equipment.unequip-one', …)`、logger；移除仅成功分支使用的 `appendRecoveryChanges` 导入。

## 测试更新

- `test/equipment-loadout-presentation.test.mjs`：对 `name==='unequip' && row.result.success` 的行由 `deepEqual(withoutEquipmentRecovery(actual,row), old)` 改为 `assert.deepEqual(bubbleSemantics(actual), bubbleSemantics(old))`；其它 `autoEquip` 行与非成功行保持原 `withoutEquipmentRecovery` 严格比较。新增 `bubbleSemantics` 导入。

## 验证

- `--filter=equipment-loadout-presentation`（含 Go 夹具 132 行）：改动前 HEAD 基线 **1/3**（2 个既有失败：`expected advice count`），改后同为 **1/3**、失败集合相同。
- 为验证成功语义：临时把该用例循环过滤为 `equipment.unequip-one` 成功行运行 → 该用例通过（余 1 个独立既有的 autoEquip 用例失败），随后恢复原过滤。
- 对比图同源 Go `TestRobotBusinessEquipment(UnequipOne|AutoEquip|Loadout)` 的两条不同成功回执：改动前/后真实路由输出 `bubbleSemantics` **深度相等**（text 长度 6/6 两条）。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/equipment-unequip-before-after/comparison.png`
- 2 组：卸下装备成功（`成功卸下<类型>` + 可选 recoveryChanges 事实行，`我的装备` 页脚）。左右为同一 Go 夹具响应改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮（五常驻底栏）。

## 提交

- 功能提交见本轮 main 提交（范围：`src/response/equipment/unequipItem/res.ts`、`test/equipment-loadout-presentation.test.mjs`、本记录）。
