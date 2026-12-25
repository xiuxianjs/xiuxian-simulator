# 月度排名奖励列表气泡（A 组）

本轮属于 A 组第五十五批：`ranking/viewMonthlyRewards` 的成功奖励列表迁移到 `buildBubble`（LOCKED/INVALID_USER/TOWER_CLOSED/失败分支保留原样）。

## 已改造

- `src/response/ranking/viewMonthlyRewards/res.ts`（`/月度排名奖励`）成功：
  - 原 md 手写拼装改为 `buildBubble`（`title: ''`）：
    - 首块 `title: '月度排名奖励'`，`lines` = 当前排名（`currentRank > maxRank` 时 `当前排名：未上榜` 否则 `当前排名：第 N 名`）、本月最高排名（`bestRank && bestRank <= maxRank` 时 `本月最高排名：第 N 名` 否则 `本月最高排名：未上榜`）、全部 `statusLines`、`【 奖励档位 】`；
    - 每档奖励 `section.lines = [rangeText, ...(CLAIMED→'✅ 已领取'|其它非可领取→'未达成'), ...(rewardTexts.length>0 ? [rewardTexts.join('、')] : [])]`，`CLAIMABLE` 时 `section.actions = [{ label:'可领取', command:'/领取月度奖励 ${reward.id}' }]`；
    - 末尾事实块 `💡月度奖励基于本月达到的最高排名`。
  - 页脚保持原条件/顺序：`hasClaimableReward` 时 `全部领取`（`/领取月度奖励 全部`）、`首通奖励`（`/首通排名奖励`）、`通天塔`（`/通天塔`）。
  - 未改：`ranking.monthly-rewards` 参数 `{}`、`parseRobotMonthlyRewards` 校验、`LOCKED → sendFifthLayerLockedPage(…title:'月度排名奖励')`、`INVALID_USER` 的 `你还未踏入修仙之路`、`TOWER_CLOSED` 的 `result.message`、catch 的 `查看月度排名奖励失败，请稍后再试或联系运营。`；移除不再使用的 `addOptions` 导入（`FormatGui` 仍被其它分支使用）。

## 验证

- `--filter=ranking-query-presentation`（含 Go 夹具）→ **7/7 通过**（`monthly` 用例断言 `本月最高排名：第 2 名`、`本月已领取 1 个档位`、`最高领奖排名：第 8 名`、`灵晶 x2`、`灵石 x4`、`/领取月度奖励 1`、`/领取月度奖励 全部`、`/首通排名奖励`、`/通天塔` 全部通过；其余 overview/first/claim/challenge 用例继续通过）。本测试未修改。
- 同源夹具（`ranking-query-presentation.test.mjs` 的 `monthly` 状态）改动前（b7c71c03）/改动后真实路由输出 `bubbleSemantics`：**深度相等**（text 104/104，commands 9/9）。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/ranking-monthly-rewards-before-after/comparison.png`
- 1 组：月度排名奖励（月度排名/最高排名/statusLines/奖励档位 + 可领取行内按钮 + `💡…` 提示；页脚 全部领取/首通奖励/通天塔）。左右为同一夹具改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮（五常驻底栏）。

## 提交

- main：`433d9ad6`（Optimize tower monthly reward list bubble，已推送；本行记录为后续文档补充提交）。
