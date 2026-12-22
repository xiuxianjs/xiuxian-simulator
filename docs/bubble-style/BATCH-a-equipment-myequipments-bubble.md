# 我的装备气泡（A 组）

本轮属于 A 组第八十三批：`equipment/myEquipments` 的成功装备概览迁移到 `buildBubble`（失败回调/catch 保留原 `FormatGui`）。

## 已改造

- `src/response/equipment/myEquipments/res.ts`（`/我的装备`）成功：
  - `sections`：
    - 空槽位 `equippedSlots.length===0`：`{plain:true,lines:['暂无装备类型数据']}`，并追加 `equipmentRecoveryTips('equipment.equipped','暂无装备类型数据')` 每条 `{lines:[tip.description], actions:[{label: command 去斜杠, command}]}`（等价原 `appendMiddlewareAdvice`）；
    - 逐槽位：`{lines:[equippedItem ? 'type.name：equipment.name' : 'type.name：未装备'], ...(equippedItem ? {actions:[详情 /我的type.name, 卸下 /卸下 type.name]} : {})}`（等价原 addText + addOptions）；
    - `data.sets.length>0`：`{title:'套装效果',lines:[]}`，每个 set `lines = [\`${setInfo.name ?? '未知套装'}（${setInfo.count}件）：\`, ...setInfo.effects.map(e=>formatSetEffectLine(e.effect,e.active)).join('\n').split('\n')]`；`setInfo.recoveryEffects?.length` 时追加 `资源恢复固有效果` + `recoveryEffectText(effect)`/`effect.conditionText` 行（等价原 blockquote 文本顺序）；
  - `buildBubble({isPrivate,bid,title:\`${playerName}的装备\`,sections,footer})`；`playerName === '' ? '未知玩家' : playerName ?? '未知玩家'` 原逻辑；
  - `footer` 原顺序：`属性面板`（`/属性面板`）、`一键装备`（`/一键装备`）、`升级装备`（`/升级装备`）、`精炼装备`（`/精炼装备`）、`一键分解预览`（`/一键分解装备`）、`canUseFifthLayerFeature` 时 `模板`（`/战斗模板`）、`储物袋`（`/我的储物袋 装备`）。
  - 未改：`equipment.equipped` 参数 `{}`、`parseBackendEquipped` 校验、失败回调 `adviceRenderer(async reply=>…)`（text/quote/blocks/advice/buttons 旧 `FormatGui`）、catch 的 `logger.error('获取装备信息失败:', error)` 与 `获取装备信息失败，请稍后重试` + `equipmentRecoveryTips('equipment.equipped','获取装备信息失败，请稍后重试')` 旧 `FormatGui`；移除未用的 `recoveryEffectsMarkdown`/`addOptions` 导入，新增 `recoveryEffectText`/`buildBubble`。

## 验证

- `--filter=equipment-queries-presentation`（Go 夹具 175 行）改动前 HEAD 基线 **1/2**，改后同 **1/2** 同失败（既有 `/我的装备 ready` 旧 equipped 视图与旧 fixture 按钮差异，非本批新增；本测试未再修改）。
- `--filter=equipment-query-recovery`（36 用例）改动前基线 **30/36**，改后同 **30/36** 同失败集合（既有 `/储物袋 装备 武器 2 http/feedback` 的失败反馈，非本批）。
- 同源 Go 夹具 `equipment.equipped` 的 ready（含槽位 + 2 套套装）与 no-types（无装备类型）两条成功回执改动前（b7c71c03）/改动后真实路由输出 `bubbleSemantics`：**两组深度相等**（text 97/97、121/121；commands 20/20、11/11，含详情/卸下/页脚条件按钮）。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/equipment-myequipments-before-after/comparison.png`
- 2 组：我的装备 · 有槽位与套装（槽位名称/装备名 + 详情/卸下按钮、套装效果名字/件数/词条 + 恢复效果、页脚）、我的装备 · 无类型（暂无装备类型数据 + 恢复建议 + 页脚）。左右为同一 Go 夹具响应改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮。

## 提交

- 功能提交见本轮 main 提交（范围：`src/response/equipment/myEquipments/res.ts` + 本记录）。
