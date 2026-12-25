# 比试气泡（A 组）

本轮属于 A 组第九十六批：`spar`（单人/十连/队伍比试）成功消息迁移到 `buildBubble`（开始提示）与 `buildBattleBubble`（战斗结果），失败/建议分支保留。

## 已改造

- `src/response/spar/res.ts` 成功：
  - 开始提示：`buildBubble({isPrivate,bid,title:'',sections:[{plain:true,lines:[`${command}开始...`]}]})`（等价旧 `FormatGui({title:'',content: mdStart})`）。
  - 结果 sections：plain `[`${command}结果`, ...(batch?[`实际结算：${settledCount}次（共用一场战斗结果）`]:[])]`；战斗信息 lines `战斗类型：…${team?' （队伍战）':''}`、`胜利方：A→你方/B→对方/平局`、`总回合数：…`；`totalWaves>1` 时 `总波次：…`；消耗 lines `消耗元力：hpCost`、`今日次数：newCount/dailyMax`；修为 `修为获得：+${experienceText}`（普通/十连经验与 fishingBlessingSuffix 条件原样）；
  - `treasureEffects` 每条 `{lines:[description,...benefits.map(b=>({bold:b}))]}`；
  - `data.proficiencyResult?.gained` 时 `{lines:[`📖 比试参悟，获得 ${points} 点熟练点`], lineActions:[[{label: markdownButtonLabel('功法'),command:commandText('我的功法')}]]}`（等价原追加的同行按钮）。
  - `message.send(buildBattleBubble({isPrivate,bid,title:'',sections,footer:[文字记录 /查看战斗过程 logId, {label: team?'继续队伍比试':batch?'继续十连':'继续比试', command: `/${command} ${UID}`}]}, [{id: data.logId}]))`。
  - 未改：`trackSpar`（胜/负/平、targetId/totalRounds/totalWaves/settledCount）、`UID=data.targetUid`、`/比试` 指令与目标模式、suggestions 分支 `targetSuggestionsBubble`、sendFailure 的旧 `FormatGui` 与文案、`parseBackendSpar` 等；移除未用 `BattleFormatGui`/`appendTreasureEffects`，新增 `buildBattleBubble`/`buildBubble`。

## 验证

- `--filter=spar-batch` → **10/10 通过**。
- `--filter=spar-presentation`（Go 夹具）：改动前 HEAD 基线 pass **0** / fail **2**，改后同 **0/2** 同失败名（既有 `suggestTargets` 等夹具 args 差异及 admission 失败，未改测试；未把它当通过证据）。
- 同源 Go 夹具 `ROBOT_SPAR_RESPONSE` 三条 business 成功回执（胜/负/胜，含不同回合与经验文本），经真实路由 `/比试 2`：
  - 第1条开始提示：改动前（b7c71c03）/改动后 `bubbleSemantics` 深度相等（text 7/7；commands 5/5）；
  - 战斗结果消息（三条）：改动前/后 text 72/72、72/72、84/84；commands 9/9 全部深度相等。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/spar-before-after/comparison.png`
- 3 组：比试 · 胜利、比试 · 失败、比试 · 胜利（结果标题、实际结算（batch 时）、战斗类型/胜利方/总回合数、总波次（多波时）、消耗元力/今日次数、修为获得、宝物效果、参悟熟练点 + 功法按钮、文字记录/继续比试 footer + 战斗回忆 keyboard）。左右为同一 Go 夹具响应改动前（b7c71c03）/改动后真实路由结果消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮。

## 提交

- main：`decf9a13`（Optimize spar start and result bubbles，已推送；本行记录为后续文档补充提交）。
