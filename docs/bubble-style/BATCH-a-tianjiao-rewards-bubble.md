# 登天奖励气泡（A 组）

本轮属于 A 组第五十九批：`tianjiao/rewards` 的成功奖励页迁移到 `buildBubble`（LOCKED/异常分支保留原 `FormatGui`）。

## 已改造

- `src/response/tianjiao/rewards/res.ts`（`/登天奖励`）成功：
  - 标题 `title: ''`；原手写 md 改为 `buildBubble` 单一事实块 `lines`：`🎁 ${stageName}登天奖励`、`当前大境界 1-10 名奖励`、逐档 `第${rank}名：${rewardText}${claimedAt ? ' · 已于 ' + formatGameTime(claimedAt) + ' 领取' : ''}`、`我的领取记录`、无记录 `暂无领取记录` 或各记录 `${stageName} 第${rank}名：${rewardText} · ${formatGameTime(claimedAt)}`、`recordTotal > records.length` 时 `仅展示最近20条，共 ${recordTotal} 条记录`。
  - 页脚原顺序：`登天梯`（`/登天梯`）、`我的活动`（`/我的活动`）、`排行榜`（`/排行榜`）。
  - 未改：`tianjiao.rewards` 参数 `{}`、`parseRobotTianjiaoRewards` 校验、`LOCKED` 的 `result.message` + `我的活动` 页脚、`loaded.handled`、catch 的 `error instanceof Error ? error.message : '登天梯查询失败'`。

## 验证

- `--filter=tianjiao-presentation`（含 Go 夹具）→ **6/6 通过**（`rewards preserve tier, dates, history total and navigation` 断言 `灵石 x11`、`10-08`、`仅展示最近20条，共 21 条记录`、`/登天梯`、未开放 `尚未开放` 均通过；其余 leaderboard/challenge 用例继续通过）。本测试未修改。
- 同源夹具（`tianjiao-presentation.test.mjs` 的 `reward` 状态）改动前（b7c71c03）/改动后真实路由输出 `bubbleSemantics` **深度相等**（text 124/124，commands 7/7）。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/tianjiao-rewards-before-after/comparison.png`
- 1 组：登天奖励（档位奖励含领取时间、我的领取记录含历史总数提示、页脚 登天梯/我的活动/排行榜）。左右为同一夹具改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮（五常驻底栏）。

## 提交

- main：`1d149953`（Optimize tianjiao reward bubble，已推送；本行记录为后续文档补充提交）。
