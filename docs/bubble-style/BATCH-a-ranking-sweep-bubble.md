# 扫荡排名气泡（A 组）

本轮属于 A 组第六十八批：`ranking/sweepLower` 的列表页与扫荡结算成功页迁移到 `buildBubble`（空列表/失败/异常分支保留原 `FormatGui`）。

## 已改造

- `src/response/ranking/sweepLower/res.ts`（`/扫荡排名 [排名] [次数]`）：
  - `LIST`：首块 `title:'扫荡列表'` + `lines:['当前排名：第N名']`；每条 `{lines:[\`【rank】name ✊${formatNumber(power)}\`], actions: [查看(非 fake), 扫荡(/扫荡排名 rank 1), X10(/扫荡排名 rank 10)]}`；
    `title:''`；`header` 原顺序 `通天塔/妖塔/珍宝楼/灵脉攻防战`；`footer` 原顺序 `连续爬(/连续爬塔)/首通奖(/首通排名奖励)/月度奖(/月度排名奖励)/扫荡(/扫荡排名)`。
  - 扫荡结算（非 LIST_EMPTY/LIST）：
    - 首块 `title:'通天塔 · 扫荡'`，`lines: [\`扫荡次数：${sweepCount}次\`, \`获得修为：+${experienceText}  声望：+${reputationGained}\`]`（`experienceText` 原三目逻辑：`normalExperienceGained === undefined ? experienceGained+experienceBonusText : String(normalExperienceGained)`）；`talentExperienceBonus` 时追加 `天赋：修为 +N（已计入）`；
    - `treasureEffects` 每条 `notice` → `{ lines: [notice.description, ...notice.benefits.map(benefit => ({ bold: benefit }))] }`（等价原 `appendTreasureEffects` 的 `md.addText(description)` + 每条 `md.addBold(benefit)`；原换行/空行由气泡分隔表达）；
    - `title:''`、`footer` 原顺序：`继续扫`（`/扫荡排名 ${args.rankArg} ${args.countArg}`）、`扫荡`（`/扫荡排名`）。
  - 未改：`rankingSweepArguments(e.MessageText || '')`、`ranking.sweep` 参数原样、`parseRobotTowerSweep`、`LIST_EMPTY` 的 `你已经是最后一名了，没有更低排名的对手` 旧 `FormatGui`、`runRobotBusiness` 的失败回调旧 `FormatGui(reply.text)`、catch 的 `error instanceof Error ? error.message : '扫荡排名失败，请稍后再试'` 旧 `FormatGui`；移除未使用的 `appendTreasureEffects`/`addOptions` 导入。

## 验证

- `--filter=ranking-query-presentation`（含 Go 夹具）→ **7/7 通过**（`tower sweep retains list controls, empty state and direct settlement receipt` 断言全部通过：`/查看信息 7`、`/扫荡排名 3 1`、`/扫荡排名 3 10`、空列表 `没有更低排名的对手`、`扫荡次数：5次`、`获得修为：+75`、`/扫荡排名 3 5`；其它 overview/first/monthly/claim/challenge 用例继续通过）。本测试未修改。
- 同源夹具（`ranking-query-presentation.test.mjs` 的 `view` + sweep 状态）改动前（b7c71c03）/改动后真实路由输出 `bubbleSemantics`：**两组深度相等**（list text 24/24 commands 16/16；sweep text 33/33 commands 7/7）。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/ranking-sweep-before-after/comparison.png`
- 2 组：扫荡列表（扫荡列表标题/当前排名/目标条目与查看、扫荡、X10 按钮，header/footer）、扫荡结果（通天塔 · 扫荡、次数/修为/声望，继续扫/扫荡）。左右为同一夹具改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮。

## 提交

- main：`d0e12647`（Optimize ranking sweep list and settlement bubble，已推送；本行记录为后续文档补充提交）。
