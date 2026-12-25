# 通天塔首通排名奖励领取气泡（A 组）

本轮属于 A 组第五十二批：`ranking/claimFirst` 的成功回执（单个 / 批量）迁移到 `buildBubble`（参数错误/失败/异常分支保持原样）。

## 已改造

- `src/response/ranking/claimFirst/res.ts`（`/领取首通奖励 <排名|全部>`）成功：
  - `BATCH_SUCCESS`：原 `FormatGui` 手写 md 改为 `buildBubble`（`title: ''`），`section.lines = ['✅ 批量领取成功', '已领取 N 个奖励：', rewardTexts.join('、')]`；`footer` 仍为 `继续查看`（`/首通排名奖励`）、`通天塔`（`/通天塔`）。
  - 单个成功：`['✅ 领取成功', '第 N 名奖励已领取：', rewardTexts.join('、')]`；`footer` 仍为 `继续领取`（`/首通排名奖励`）、`通天塔`。
  - 未改：`rankingClaimArgument(e.MessageText || '', false)` 与 `ranking.claim-first` 参数 `{ claimArg }`、`parseRobotFirstClaim` 校验、`PARAM_ERROR` 的 `❌ 参数错误` 使用说明旧 `FormatGui`、`loaded.handled` 处理、失败回调 `❌ 领取失败` + `reply.text` + 返回奖励页页脚、catch 的 `领取通天塔奖励失败，请稍后再试或联系运营。`。

## 验证

- `--filter=ranking-query-presentation`（含 Go 夹具）→ **7/7 通过**（`tower claim bubbles preserve single, batch, usage and false feedback navigation` 断言：`✅ 领取成功`、`灵晶 x3、灵石 x5`、`/通天塔`、`✅ 批量领取成功`、`已领取 2 个`、`/首通排名奖励`、`❌ 参数错误`、`❌ 领取失败`、`奖励已领取`；其余 overview/first/monthly/challenge 用例均通过）。本测试未修改。
- 同源夹具（`ranking-query-presentation.test.mjs` 的单条/批量 raw 回执）在改动前（b7c71c03）/改动后真实路由输出上计算 `bubbleSemantics`：**两组深度相等**（text 30/30、25/25）。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/ranking-first-claim-before-after/comparison.png`
- 2 组：首通奖励单个领取（✅ 领取成功 + 第 1 名奖励 + 奖励列表，继续领取/通天塔页脚）、批量领取（✅ 批量领取成功 + 已领取 2 个 + 奖励列表，继续查看/通天塔页脚）。左右为同一夹具改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮（五常驻底栏）。

## 提交

- main：`de6a04dc`（Optimize tower first-clear ranking claim bubble，已推送；本行记录为后续文档补充提交）。
