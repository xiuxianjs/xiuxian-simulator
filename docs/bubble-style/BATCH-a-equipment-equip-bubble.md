# 装备成功气泡（A 组）

本轮属于 A 组第四十五批：`equipment/equipItem` 的成功回执迁移到 `buildBubble`（失败/异常分支保留原 `FormatGui`）。

## 已改造

- `src/response/equipment/equipItem/res.ts`（`/装备 <名称或ID>`）成功：
  - 原 `md.addText('✅ '+result.data.message)` + 可选装备卡片（`Format.createMarkdown` 多次 `addNewline`）+ `appendRecoveryChanges` 改为 `buildBubble`：`title: ''`、`sectionLines = ['✅ '+message]` 与可选 `cardLines`（`装备名称/品级/类型` + 按条件 >0 输出的 物理/法术攻击、物法防御、生命、速度、暴击率、暴击伤害及百分比加成行，顺序与原文案不变）；前有卡片时先 `sectionLines` 再 `cardLines`，无卡仅 `sectionLines`；`recoveryChanges` 非空时追加事实块；`footer` 仍为 `我的装备`（`/我的装备`）。
  - 未改：`parseEquipCommand` / `equipment.equip` 参数 `{ identifier }`、`parseRobotEquipmentEquip` 校验、`adviceRenderer` 失败回调（原 `FormatGui` 文本/quote/blocks/advice）、catch 的 `装备操作失败，请稍后重试` + `equipmentRecoveryTips('equipment.equip', …)`、logger；移除仅成功分支使用的 `appendRecoveryChanges` 导入。

## 测试更新

- `test/equipment-equip-presentation.test.mjs`：成功行由 `deepEqual(withoutEquipmentRecovery(actual,{...row,op:'equipment.equip'}), old)` 改为 `bubbleSemantics(actual)` 与 `bubbleSemantics(old)` 深度比较；失败/中间件行仍走原严格比较。新增 `bubbleSemantics` 导入。旧 `original` 夹具与当前源稿存在既有漂移（旧快照含 `装备属性` 行），该测试既有失败集合未变。

## 验证

- `--filter=equipment-equip-presentation`（含 Go 夹具 112 行）：改动前 HEAD 基线 **1/2**（`/装备 2 ready` 的 `装备属性` 文本差异为既有夹具漂移），改后同 1/2 同失败。
- 对比图同源 Go `TestRobotBusinessEquipmentEquip` 的两条不同成功回执：改动前（b7c71c03）/改动后真实路由输出 `bubbleSemantics` **深度相等**（text 141/141 与 135/135 字符，全部条件属性文案/命令一致）。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/equipment-equip-before-after/comparison.png`
- 2 组：装备成功（`✅ 成功装备…` + 装备名称/品级/类型/属性清单，`我的装备` 页脚）。左右为同一 Go 夹具响应改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮（五常驻底栏）。

## 提交

- 功能提交见本轮 main 提交（范围：`src/response/equipment/equipItem/res.ts`、`test/equipment-equip-presentation.test.mjs`、本记录）。
