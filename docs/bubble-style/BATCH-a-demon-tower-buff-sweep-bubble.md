# 妖塔 Buff 选择 / 扫荡成功气泡（A 组）

本轮属于 A 组第三十批：`demonTower/buff` 与 `demonTower/sweep` 的结算成功页迁移到 `buildBubble`（usage/失败/异常分支保留原样）。

## 已改造

- `src/response/demonTower/buff/res.ts`（`/妖塔选buff <类型> [次数]`）成功（非 usage）：
  - 标题 `妖塔 Buff` ✅ + 引用块：`已选择 Buff：X` / `已批量选择 Buff：X ×N`、`当前累计 Buff：`、按 >0 显示的 `生命 +N%`/`攻击 +N%`/`暴伤 +N%`、`还需选择 N 次 Buff` 或 `继续挑战下一层吧！`（原 `lines` 中的空行/缩进去掉，事实文本不变）。
  - 页脚保持原条件分支：还需选择 → 每个 `buffOptions` 的 `label=cnKey`、命令 `/妖塔选buff ${cnKey} 1`；选满 → `挑战1🌟/2🌟/3🌟`（`/妖塔挑战 1|2|3`）。
  - 未改：`demonTowerBuffArguments` 解析、`demon-tower.buff` 参数、usage 分支的旧 `FormatGui`（`请指定 buff 类型…` 文案原样）、`sendFailure` 与 catch。
- `src/response/demonTower/sweep/res.ts`（`/妖塔扫荡`）成功：
  - 标题 `妖塔扫荡` ✅ + 引用块：`一键扫荡完成！跳过前 N 层`、`获得灵石：+N`、可选天赋加成说明、`获得积分：+N`、`累计星数：N🌟`、可选 `里程碑达成：…`、以及 `需要为 N 层选择 Buff` / 可选 Buff 列表（`· label → /妖塔选buff cnKey`）/ `选完 Buff 后从第 N 层开始手动挑战` 或 `全塔已扫荡完毕！`。
  - 页脚保持双层行结构：第一行每个可用 Buff `cnKey`（`… 1`），`buffsToSelect>1` 时第二行 `cnKey xN`（`… N`）；无可用 Buff 时无页脚。
  - 未改：`trackDemonTowerSweep(e.uid, { layersSwept })` 埋点、`demon-tower.sweep` 参数 `{}`、`parseSweep` 校验、失败 callback/catch。

## 验证

- `--filter=demon-tower-actions`（含 Go 夹具）→ **5/5 通过**：`buff keeps usage, single/bulk, accumulated buffs and remaining choice buttons` 与 `sweep keeps actual rewards, milestones and single/bulk buff buttons` 的服务端文案、命令集断言均通过（两测试本来即语义包含断言，未改测试）；reset/失败/transport 用例继续通过。
- `node node_modules/@typescript/native/bin/tsc --noEmit` 通过；两个改动文件 ESLint `--max-warnings=0` 与 Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/demon-buffsweep-before-after/comparison.png`
- 3 组：妖塔选 Buff 单次（还需选择，剩余选项按钮）、批量 ×3（选满挑战按钮）、妖塔扫荡（奖励/里程碑/单次+批量 Buff 页脚）。左右为同一 Go 夹具响应改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮（五常驻底栏）。

## 提交

- 功能提交见本轮 main 提交（范围：`src/response/demonTower/buff/res.ts`、`src/response/demonTower/sweep/res.ts`、本记录）。
