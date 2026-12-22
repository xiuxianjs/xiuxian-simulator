# 稻草人伤害测试气泡（A 组）

本轮属于 A 组第九十二批：`scarecrow` 成功摘要（普通挑战 / 配装挑战）迁移到 `buildBattleBubble`（failure/catch 保留旧 `FormatGui`）。

## 已改造

- `src/response/scarecrow/res.ts` 成功：整段旧 md 按原顺序汇入一个 `lines` 数组（混合 `{bold:…}`）：
  - `{bold: simulation ? '稻草人 · 配装挑战' : '稻草人伤害测试'}`、`测试回合：rounds | 总伤害：formatDamage(summary.totalDamage)`；
  - `target` 存在时：`标准靶：…｜生命 …`、`物防 …｜法防 …`、`靶子不行动、不死亡；百分比伤害按上述生命基准计算。`；
  - `simulation` 时：配装行 `overrides` → `item.name（item.value）` 或 `全部沿用当前`；
  - `{bold:'技能统计'}` + 各 `${skillName}：count次 / damage伤害 (damageShareText%)`；
  - `summary.buffDamage>0` 时 `{bold:\`Buff伤害：…\`}` + `持续伤害(DOT)：…伤害 (…%)`；
  - `{bold:'暴击统计'}` + 暴击次数/攻击次数/暴击率行；`maxSingleDamage>0` 时 `最大单次伤害：…（回合… …）`。
- `message.send(buildBattleBubble({isPrivate,bid,title:'',sections:[{lines}],footer:[文字记录 /查看战斗过程 logId, 再次挑战 simulation ? /稻草人配装挑战 rounds : /挑战稻草人, ...(simulation ? 返回稻草人 /稻草人 : [])]}, [{id:logId}]))`。
- 未改：指令解析（`稻草人配装挑战`/`挑战稻草人`/roundsText）、`runRobotBusiness` op（`scarecrow.challenge` / `scarecrow.loadout-challenge`）及 `{roundsText}`、`parseBackendScarecrow`、`sendFailure` 的旧 `FormatGui`（title/ footer 条件）、catch 文案；`Format` 保留给 sendFailure，新增 `buildBattleBubble`，移除未用 `BattleFormatGui`。

## 测试更新

- `test/scarecrow-presentation.test.mjs` 成功行（`row.result.success`）不再逐节点严格比较旧 md 结构，改为比较经数字格式规范化（`h.formatDamage`，并把旧格式逗号数归一）后的 `bubbleSemantics(actual[0])` vs `bubbleSemantics(oldRaw[0])`；失败行（`success=false`）仍保留原严格比较（含原 3 位逗号数字归一）。新增 `bubbleSemantics` 导入。

## 验证

- `--filter=scarecrow` 改后 **9/9 通过**（含 Go 夹具实际稻草人战斗摘要、配装挑战、拒绝/失败分支；见测试更新）。
- 同源 Go 夹具 `ROBOT_SCARECROW_RESPONSE` 的一条成功带 `target` 战斗回执，经真实路由 `/挑战稻草人` 改动前（b7c71c03）/改动后 `bubbleSemantics` 深度相等：text 162/162，commands 8/8。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier、`node --check` 测试文件通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/scarecrow-before-after/comparison.png`
- 1 组：稻草人伤害测试（技能统计/暴击统计/最大单次伤害摘要 + 文字记录/再次挑战 + 战斗回忆键盘）。左右为同一 Go 夹具响应改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮。

## 提交

- 功能提交见本轮 main 提交（范围：`src/response/scarecrow/res.ts`、`test/scarecrow-presentation.test.mjs` + 本记录）。
