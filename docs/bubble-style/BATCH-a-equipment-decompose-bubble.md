# 分解装备成功气泡（A 组）

本轮属于 A 组第四十六批：`equipment/decompose` 的成功回执迁移到 `buildBubble`（失败/异常分支保留原 `FormatGui`）。

## 已改造

- `src/response/equipment/decompose/res.ts`（`/分解装备 <实例ID>`）成功：
  - 原 `FormatGui` 的 `md.addText('✅ 分解成功！…')` + newline 改为 `buildBubble`：`title: ''`、`sections=[{ lines: ['✅ 分解成功！【装备名】(品级) → 产出 ×N'] }]`（文案逐字保留，含 `【】`/全角括号/`×`），`footer` 仍为 `查看储物袋`（`/我的储物袋 装备`）。
  - 未改：`rawId` 解析（regex 前缀去掉、`split(/\s+/)[0] || null`）、`equipment.decompose` 参数 `{ instanceId: rawId }`、`parseBackendEquipmentDecompose` 校验、`adviceRenderer` 失败回调（原 `FormatGui` 文本/quote/blocks/advice/footer 按钮）、catch 的 `分解装备失败，请稍后再试或联系运营。` + `equipmentRecoveryTips('equipment.decompose', '结果未确认')`、logger。

## 测试更新

- `test/equipment-decompose-presentation.test.mjs` 成功行由 `deepEqual(withoutDecomposeRecovery(actual,''), old)` 改为 `bubbleSemantics(actual)` 与旧输出深度比较；失败行仍为 `withoutDecomposeRecovery(actual, middlewareText)` 原严格比较。新增 `bubbleSemantics` 导入。

## 验证

- `--filter=equipment-decompose-presentation`（含 Go 夹具 200 行）：改动前 HEAD 基线 **1/2**（既有 `expected advice count` 断言），改后同 1/2 同失败。
- 临时过滤为 `branch==='business' && result.success` 运行 → **2/2 通过**（成功行语义与旧输出深度相等），随后恢复原过滤条件。
- 对比图同源 Go `TestRobotBusinessEquipmentDecompose` 的两条不同成功回执：改动前（b7c71c03）/改动后真实路由输出 `bubbleSemantics` **深度相等**（text 26/26 两条）。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/equipment-decompose-before-after/comparison.png`
- 2 组：分解装备成功（`✅ 分解成功！【装备】(品级) → 产出 ×N`，`查看储物袋` 页脚）。左右为同一 Go 夹具响应改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮（五常驻底栏）。

## 提交

- 功能提交见本轮 main 提交（范围：`src/response/equipment/decompose/res.ts`、`test/equipment-decompose-presentation.test.mjs`、本记录）。
