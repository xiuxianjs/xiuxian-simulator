# 装备详情气泡（A 组）

本轮属于 A 组第八十批：`equipment/equipmentDetail` 的成功装备详情迁移到 `buildBubble`（失败/异常回调保留原 `FormatGui`）。

## 已改造

- `src/response/equipment/equipmentDetail/res.ts`（`/我的武器|饰品|法袍|衣服|鞋子|头饰|羽翼`）成功：
  - 原手写 md 改为 `buildBubble`：
    - `lines = ['装备名称：name', '品级：grade?.name ?? 未知', '装备ID：id', ...(crafterName ? ['打造者：…'] : []), '【属性信息】', ...(attrs.length>0 ? attrs : ['暂无属性加成']), '状态：已锁定/未锁定']`（`attrs = formatStatParts(equippedItem,'full','：').map(s => '   '+s)` 原逻辑原样）；
    - `recoveryEffects?.length` 时追加 `{lines:['资源恢复固有效果', ...recoveryEffects.flatMap(effect => [recoveryEffectText(effect), effect.conditionText])]}`（等价原 `md.addBlockquote(recoveryEffectsMarkdown(...))` 的文本顺序）；
    - `title: \`${playerName}的${equipmentTypeName}详情\``、`isPrivate`、`bid` 原值；`footer` 原顺序：`升级`（`/升级装备 ${id}`）、`精炼`（`/精炼装备 ${id}`）、`卸下 ${equipmentTypeName}`（`/卸下 ${equipmentTypeName}`）。
  - 未改：指令正则 `我的(武器|饰品|法袍|衣服|鞋子?|头饰|羽翼)`、`equipment.detail` 参数 `{typeName: equipmentTypeName}`、`parseRobotEquipmentDetail` 校验、失败回调 `adviceRenderer(async reply=>…)` 的旧 md（text/quote/blocks/advice/buttons）、catch 的 `logger.error('获取装备详情失败:', error)` 与 `获取装备详情失败，请稍后重试` + `equipmentRecoveryTips('equipment.detail','查询失败')` 旧 `FormatGui`；新增 `recoveryEffectText`/`buildBubble` 导入，移除未用的 `recoveryEffectsMarkdown`。

## 测试更新

- `test/equipment-queries-presentation.test.mjs`：仅对 `name==='detail'` 且 `row.result.success` 的行把 `deepEqual(withoutEquipmentRecovery(actual,row), old)` 改为 `bubbleSemantics(comparable)` vs `bubbleSemantics(expected)` 比较（equipment.equipped success 与全部失败行仍 strict 原断言）；顶部新增 `bubbleSemantics` 导入。

## 验证

- `--filter=equipment-queries-presentation`（Go 夹具 175 行）：改动前 HEAD 基线 **1/2**，改后同 **1/2** 同失败（既有 `/我的装备 ready` 的旧 `equipped` 视图按钮差异，非本批）；本测试其余用例继续通过。
- `--filter=equipment-query-recovery`（36 用例）：改动前 HEAD 基线 **30/36**，改后同 **30/36** 同失败集合（既有 `/储物袋 装备 武器 2 http/feedback private=false/true` 的 `查询装备失败，请稍后重试` 相关，非本批）。
- 同源 Go 夹具 `equipment.detail` 未锁定/已锁定两条成功回执改动前（b7c71c03）/改动后真实路由输出 `bubbleSemantics`：**两组深度相等**（text 147/147；commands 8/8，含升级/精炼/卸下页脚）。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/equipment-detail-before-after/comparison.png`
- 2 组：装备详情 · 未锁定 / 已锁定（装备名称、品级、装备ID、打造者、属性信息、状态，页脚 升级/精炼/卸下）。左右为同一 Go 夹具响应改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮。

## 提交

- 功能提交见本轮 main 提交（范围：`src/response/equipment/equipmentDetail/res.ts`、`test/equipment-queries-presentation.test.mjs` 断言、本记录）。
