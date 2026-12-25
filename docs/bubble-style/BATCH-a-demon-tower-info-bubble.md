# 妖塔信息气泡（A 组）

本轮属于 A 组第三十一批：`demonTower/info` 的展示页迁移到 `buildBubble`（未改路由、参数与数据校验）。

## 已改造

- `src/response/demonTower/info/res.ts`（`/妖塔`）：
  - 标题 `妖塔`；`header` 保留 `主线`（`/查看主线`）、`秘境`（`/查看秘境`）、`凶兽`（`/凶兽`）。
  - 未达境界分支：引用块保留 `筑基后期及以上方可开启妖塔，当前境界：${realmName}`，页脚 `我的境界`（`/我的境界`）不变。
  - 尚未开始：引用块 `今日尚未开始闯塔`、`可扫荡层数：…`、`你的战力✊…`、`第N层：1🌟✊… 、 2🌟✊… 、 3🌟✊…`；`showSweepButton` 时追加 `使用「妖塔扫荡」可快速跳过前 N 层` 事实块。
  - 今日已结束：引用块 `今日闯塔已结束`、`最终进度：…`、`累计星数：…🌟`、`获得积分：N | 获得灵石：N`、`你的战力✊…`。
  - 进行中：引用块依次保留进度 4 行（`当前进度：…`、`本层星数：… / 9🌟`、`累计星数：…`、`已获积分：… | 已获灵石：…`）、战力与 `第N层怪物战力` 及三星战力（`1🌟✊…、2🌟✊…、3🌟✊…`）、`当前Buff：…`、`三星条件：…`。
  - `recordedLayers>0` 时追加历史块（`── 历史最高 ──`、`推进至第 N 层`、`历史累计最高星数：N🌟`、`满星层数：A / B`）；保留 `里程碑：已领取 A / B` 与可选 `下个里程碑：N🌟 → +M 积分`。
  - 页脚 `challengeFooter`（按 `showChallengeButtons` 的 挑战1/2/3🌟）与 `actionFooter`（按 `showSweepButton` 的 一键扫荡、按 `showResetButton` 的重置、始终的排行）按原双层 `footerRows` 与条件输出。
- 未改：`demon-tower.info` 参数 `{}`、`parseDemonTowerInfo` 校验、`runRobotBusiness` 的 `next` 透传与 `handled`。

## 验证

- `--filter=demon-tower-queries`（含 Go 夹具）改动前基线为 **0/2**：`information…` 首先因 Go 夹具行数变化（`assert.equal(rows.length,5)` 实际 4）中止，`ranking…` 为既有断言失败；改后同 0/2、失败一致。
- 为验证本批 info 语义断言：临时将过期的 `rows.length` 断言放宽为当前 4 后运行 → `information preserves locked, fresh, pending buff, completed and reset bubbles` **通过**（`ranking…` 仍为既有失败），随后恢复测试原样。
- `node node_modules/@typescript/native/bin/tsc --noEmit` 通过；改动文件 ESLint `--max-warnings=0` 与 Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/demon-info-before-after/comparison.png`
- 3 组：妖塔信息 尚未开始 / 闯塔中 / 今日已结束（含历史最高、里程碑、页脚按钮）。左右为同一 Go 夹具响应改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮（五常驻底栏）。

## 提交

- main：`62701720`（Optimize demon tower info bubble，已推送；本行记录为后续文档补充提交）。
