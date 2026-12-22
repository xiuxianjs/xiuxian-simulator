# 凶兽奖励档位气泡（A 组）

本轮属于 A 组第五十七批：`worldBoss/rewards` 的成功奖励档位页迁移到 `buildBubble`（失败/异常分支保留原 `FormatGui`）。

## 已改造

- `src/response/worldBoss/rewards/res.ts`（`/凶兽奖励`）成功：
  - 标题 `凶兽奖励`，`header` 保留 `返回`（`/凶兽`）。
  - 原手写 md 改为 `buildBubble` 单一事实块 `lines`（顺序与原文案一致）：`💎 凶兽奖励档位 · ${stageName}`、`凶兽：${bossTitle}·${bossName}`、`基准伤害：${baseDamage}`、`（基准 = 凶兽总HP ÷ 预期攻击次数）`、各档 `${tierName}（${condText}）` + `→ ${灵石 ×formatNumber(spiritStone)、灵晶 ×formatNumber(spiritCrystal)}`（仅 >0 项）、`💡 活动结束后方可领取奖励，奖励 6 天内有效`、以及 `claimableRewardCount>0 ? 当前有 N 份奖励可领取 : 当前暂无可领取奖励`。
  - 页脚原顺序：`凶兽信息`（`/凶兽`）、`挑战凶兽`（`/挑战凶兽`）、`打完剩余`（`/挑战凶兽 全部`）、`claimableRewardCount>0` 时 `领取奖励`（`/领取凶兽奖励`）。
  - 未改：`world-boss.rewards` 参数 `{}`、`parseRobotWorldBossRewards` 校验、`sendFailure` 旧 `FormatGui` 与 `loaded.handled`、catch 的 `error.message || '查询奖励信息失败'`。

## 验证

- `--filter=world-boss-queries-presentation`（含 Go 夹具）→ **7/7 通过**（`rewards` 相关用例断言 `claimableRewardCount>0` 时 `/领取凶兽奖励` 命令出现、超大数值格式 `922.34亿亿`、响应整数无效原文等均通过；其余 info/ranking/suggestion 用例继续通过）。本测试未修改。
- 同源 Go 夹具 `world-boss.rewards` 的两条不同成功档位回执（不同 claimable 状态）改动前（b7c71c03）/改动后真实路由输出 `bubbleSemantics`：**两组深度相等**（text 133/133、136/136；commands 8/8、9/9）。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/worldboss-rewards-before-after/comparison.png`
- 2 组：凶兽奖励档位（标题、凶兽名、基准伤害说明、各档条件与奖励、活动提示 + 可领取状态；页脚 凶兽信息/挑战凶兽/打完剩余/可能 领取奖励）。左右为同一 Go 夹具响应改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮（五常驻底栏）。

## 提交

- main：`7c062beb`（Optimize world boss reward tiers bubble，已推送；本行记录为后续文档补充提交）。
