# 挑战排名气泡（A 组）

本轮属于 A 组第七十批：`ranking/challengeRank` 的战斗结果与参数错误主结果迁移到 `buildBattleBubble`/`buildBubble`（失败/异常分支保持原 `FormatGui`）。

## 已改造

- `src/response/ranking/challengeRank/res.ts`（`/挑战排名 [排名]`）：
  - `PARAM_ERROR`：`buildBubble({ isPrivate, bid, title:'', sections:[{lines:['请输入正确的格式：/挑战排名 [排名]']}] })`；
  - 成功结果：`lines = [{ bold: data.battle.winner==='A' ? '挑战成功！' : '挑战失败' }, data.message, \`修为 +${experienceText}  声望 +${data.reputationGained}\`, \`总回合数：${rounds}；胜利方：${winner==='A'?'你方':'对方'}\`, ...talentExperienceBonus ? [\`天赋：修为 +N（已计入）\`] : []]`；`experienceText` 沿用 `normalExperienceGained === undefined ? experienceGained+experienceBonusText : String(normalExperienceGained)`；
  - `treasureEffects` 每条 notice → `{ lines: [notice.description, ...notice.benefits.map(benefit => ({ bold: benefit }))] }`（等价原 `appendTreasureEffects`）；
  - `buildBattleBubble({ isPrivate, bid, title:'', sections, footer }, [{ id: data.logId }])`：`footer` 原条件顺序 `data.logId ? 文字记录(/查看战斗过程 ${logId}) : []`、`通天塔`（`/通天塔`）、`首通奖励`（`/首通排名奖励`）；存在 `logId` 时保留战斗回忆 link 键盘；
  - 未改：`rankingChallengeArgument(e.MessageText || '')` 与 `ranking.challenge` 参数 `{ rankArg }`、`parseRobotTowerChallenge` 校验、`loaded.handled`；`runRobotBusiness` 失败回调旧 `FormatGui`（`reply.text`、`reply.buttons.length ? reply.buttons : undefined`）、catch 的 `error.message || '挑战排名失败，请稍后再试'`。
  - 移除未用的 `appendTreasureEffects`/`BattleFormatGui` 导入，新增 `buildBubble`/`buildBattleBubble` 导入。

## 验证

- `--filter=ranking-query-presentation`（含 Go 夹具）→ **7/7 通过**（`tower challenge preserves battle result, memory links and insufficient-qi potion footer`：`挑战成功！`/`排名提升`/`修为 +15`/`声望 +20`/`总回合数：1`、`/查看战斗过程 battle-1`、`/通天塔`、`/首通排名奖励`、战斗回忆 URL、失败回复的建议按钮、参数错误 `请输入正确的格式：/挑战排名 [排名]` 均通过；其它 overview/first/monthly/claim/sweep 用例继续通过）。本测试未修改。
- 同源夹具（`ranking-query-presentation.test.mjs` 的 `challenge` 与 `{outcome:'param_error'}`）改动前（b7c71c03）/改动后真实路由输出 `bubbleSemantics`：**两组深度相等**（text 38/38 commands 9/9；text 19/19 commands 5/5）。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/ranking-challenge-before-after/comparison.png`
- 2 组：挑战排名 · 战斗结果（挑战成功！/排名提升/修为声望/总回合数胜方、文字记录 + 通天塔/首通奖励 + 战斗回忆键盘）、挑战排名 · 参数错误（请输入正确的格式提示）。左右为同一夹具改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮。

## 提交

- main：`8fb88272`（Optimize ranking challenge result bubble，已推送；本行记录为后续文档补充提交）。
