# 凶兽信息气泡（A 组）

本轮属于 A 组第五十八批：`worldBoss/info` 的成功情报页迁移到 `buildBubble`（失败/异常分支保留原 `FormatGui`）。

## 已改造

- `src/response/worldBoss/info/res.ts`（`/凶兽`）成功：
  - 标题 `世界凶兽`，`header` 保留 `主线`（`/查看主线`）、`秘境`（`/查看秘境`）、`妖塔`（`/妖塔`）。
  - 原手写 md 改为 `buildBubble` 单一事实块 `lines`（原文案与顺序）：`🐉 ${bossTitle}·${bossName}`、`境界档：${stageName}`、`活动时间：${activeTimeDesc}`、`状态：🟢 活动进行中` / `状态：🔴 未开放`、`【凶兽情报】`、`凶兽生命：…`、`每日挑战次数：… 次`、`战斗回合数：… 回合`；
    - `hasInstance`：`【今日战况】`、全服总伤害/总攻击次数/我的伤害/我的攻击次数/剩余挑战次数；`playerRank` 时 `当前排名：第 N 名`；`claimableRewardCount>0` 时 `可领取奖励：N 份`，否则 `rewardPendingUntilEnd` 时 `奖励提醒：你已造成伤害，需待本期活动结束后领取`；
    - 否则 `今日凶兽尚未出现（首位挑战者将唤醒凶兽）`、`剩余挑战次数：N / dailyAttempts`。
  - 页脚保持原条件/顺序：`isActive && remainingAttempts>0` 时 `挑战凶兽`（`/挑战凶兽`）、`remainingAttempts>1` 时 `打完剩余`（`/挑战凶兽 全部`）、始终 `凶兽排行`（`/凶兽排行`）、`凶兽奖励`（`/凶兽奖励`）、`claimableRewardCount>0` 时 `领取凶兽奖励`（`/领取凶兽奖励`）。
  - 未改：`world-boss.info` 参数 `{}`、`parseRobotWorldBossInfo` 校验、`sendFailure` 旧 `FormatGui` 与 `loaded.handled`、catch 的 `查询凶兽信息失败，请稍后再试。`。

## 验证

- `--filter=world-boss-queries-presentation`（含 Go 夹具）→ **7/7 通过**（覆盖凶兽 info 活跃/未开放/未出现/大数值/格式与命令断言，及 rewards/ranking 等用例）。本测试未修改。
- 同源 Go 夹具 `world-boss.info` 的两条不同成功回执改动前（b7c71c03）/改动后真实路由输出 `bubbleSemantics`：**两组深度相等**（text 122/122、167/167；commands 11/11、10/10）。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/worldboss-info-before-after/comparison.png`
- 2 组：凶兽信息（不同 state/战况数据；活跃挑战/未出现等状态与页脚按钮）。左右为同一 Go 夹具响应改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮（五常驻底栏）。

## 提交

- main：`4444087d`（Optimize world boss info bubble，已推送；本行记录为后续文档补充提交）。
