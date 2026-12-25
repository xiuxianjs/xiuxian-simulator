# 打劫气泡（A 组）

本轮属于 A 组第九十五批：`robbery` 主行（`pvp.robbery` 成功 PK/普通打劫回执）迁移到 `buildBattleBubble`；保留群播报旧 MD 路径（纯广播不含按钮）。

## 已改造

- `src/response/robbery/res.ts` 成功 `result = response.data.result`：
  - 首段 lines：`${targetName} · ${won ? '打劫成功' : '打劫失败'}`、`${sideACount}v${sideBCount} · ${br.totalRounds}回合`、`元力 -${qiCost} · 今日剩余${remaining}/${dailyMax}次`。
  - rewards 原条件：won 时灵石/灵晶货币或 `未获得货币`、`煞气 +…（当前…）`、bonusText；`droppedItem` 进 possessions（pk ? `暂存：…（尚未到手）` : `掉落：…（category）`）；`!won && koiNote` `其中：…`；`normalExperienceGained !== undefined || experience>0` 修为。`rewards.length` 时 section。
  - `parsePKStatusTransfer(result.statusTransfer)`：有则 possessions push `夺得 1 张…效果，…（到期/剩余次数）`；`pk?.counterDeadline` → `对方反击截止：formatGameTime(...)`；possessions section；`losingStreakText` 独立 section；`treasureEffects` 每条 `{lines:[description, ...benefits.map(b=>({bold:b}))]}`。
  - `message.send(buildBattleBubble({isPrivate,bid,title:'打劫',sections,footer:[文字记录 command 原条件（pk&&有效logId→ /争夺回放 logId 原战 1，否则 /查看战斗过程 battleLogId）, ...(pk有效logId?原战报 /争夺战报 logId:[]), ...(statusTransfer?我的状态 /我的状态:[]), 打劫记录 /打劫记录]}, [{id: result.battleLogId}]))`。
  - 未改：`resolveRobotTarget`、`pvp.robbery` `{target,suggestTargets:true}`、`parseTargetSuggestions`/`parseBackendRobbery`/`parsePKReceipt`、suggestions 分支 `targetSuggestionsBubble`、sendFailure/catch 文案与按钮、won 群播报（旧 Format format，纯MD 不@用户不带按钮；`lootParts`/`lootText` 等未改）、catch 的 `打劫结果暂未确认，请查看打劫记录。`；移除未用 `appendTreasureEffects`/`BattleFormatGui`/`createQuoteMarkdown`，新增 `buildBattleBubble`。

## 验证

- `--filter=robbery-ux` → **25/25 通过**。
- `--filter=robbery-presentation`（Go 夹具）：改动前 HEAD 基线 pass **1** / fail **2**（`robbery/counter actual Go win/loss/refusals…`、`admission runs even for missing/invalid input…`）；改后重跑同为 pass **1** / fail **2** 且同两个失败名（既有夹具 args `suggestTargets`/admission 差异，未改测试）；首次改后运行曾短暂出现第三个 PK 用例失败，重跑未复现，第三用例回绿。未把该测试当全绿证据。
- 同源 Go 夹具 `pvp.robbery` 普通胜利与失败两条成功回执，经真实路由 `/打劫 2`（group，won 群发 2 条；capture 取第一条主结果）改动前（b7c71c03）/改动后 `bubbleSemantics` 深度相等：text 76/76、52/52；commands 9/9。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/robbery-before-after/comparison.png`
- 2 组：打劫 · 打劫成功、打劫 · 打劫失败（目标/胜败、人数/回合、元力与剩余次数、奖励/煞气/修为等、footer 文字记录/原战报 /我的状态 /打劫记录 + 战斗回忆 link）。左右为同一 Go 夹具响应改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮。

## 提交

- main：`07a68961`（Optimize robbery main result bubble，已推送；本行记录为后续文档补充提交）。
