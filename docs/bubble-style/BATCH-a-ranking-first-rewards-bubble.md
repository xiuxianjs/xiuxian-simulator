# 首通排名奖励列表气泡（A 组）

本轮属于 A 组第五十四批：`ranking/viewFirstRewards` 的成功奖励列表迁移到 `buildBubble`（LOCKED/INVALID_USER/TOWER_CLOSED/失败分支保留原样）。

## 已改造

- `src/response/ranking/viewFirstRewards/res.ts`（`/首通排名奖励`）成功：
  - 原 `FormatGui` 手写 md（`md.addBold('首通排名奖励')`、当前排名、逐档 `【第 N 名】` + 状态/可领取按钮 + `  description`、`💡首次达到对应排名即可领取`）改为 `buildBubble`（`title: ''`）：
    - 首块 `title: '首通排名奖励'` + `lines: [当前排名：第 N 名 / 未上榜]`（比较 `userRank > maxRank` 原逻辑）；
    - 每档 `section.lines = ['【第 N 名】', ...(非 CLAIMABLE 的状态文案 '✅ 已领取'|'🎁 可领取'|'未达成'), ...(description)]`，`CLAIMABLE` 时 `section.actions = [{ label:'可领取', command:'/领取首通奖励 N' }]`；
    - 末尾事实块 `💡首次达到对应排名即可领取`。
  - 页脚保持原条件/顺序：`hasClaimableReward` 时 `全部领取`（`/领取首通奖励 全部`）、始终 `月度奖励`（`/月度排名奖励`）、`通天塔`（`/通天塔`）。
  - 未改：`ranking.first-rewards` 参数 `{}`、`parseRobotFirstRewards` 校验、`LOCKED → sendFifthLayerLockedPage(…title:'首通排名奖励')`、`INVALID_USER` 的 `你还未踏入修仙之路`、`TOWER_CLOSED` 的 `result.message`、catch 的 `首通排名奖励失败，请稍后再试或联系运营。`；移除成功分支不再使用的 `addOptions` 导入（`FormatGui` 仍被其它分支使用）。

## 验证

- `--filter=ranking-query-presentation`（含 Go 夹具）→ **7/7 通过**（`首通奖励` 用例断言 `当前排名：第 2 名`、`首通奖励说明`、`✅ 已领取`、`首次达到对应排名`、`/领取首通奖励 3`、`/领取首通奖励 全部`、`/月度排名奖励`、`/通天塔` 全部通过；其余 overview/monthly/challenge/claim/批量用例继续通过）。本测试未修改。
- 同源夹具（`ranking-query-presentation.test.mjs` 的 `first` 状态）改动前（b7c71c03）/改动后真实路由输出 `bubbleSemantics`：**深度相等**（text 61/61，commands 9/9）。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/ranking-first-rewards-before-after/comparison.png`
- 1 组：首通排名奖励（当前排名第 2 名、两档奖励：第 3 名可领取行内按钮 + 首通奖励说明、第 1 名已领取，页脚 全部领取/月度奖励/通天塔）。左右为同一夹具改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮（五常驻底栏）。

## 提交

- main：`40202f80`（Optimize tower first-clear reward list bubble，已推送；本行记录为后续文档补充提交）。
