# 三连打劫气泡（A 组）

本轮属于 A 组第八十九批：`robbery/triple` 的成功三连打劫汇总迁移到 `buildBubble`/`buildBattleBubble`（逐次战斗结果按引用块呈现，失败/停止提示文案原样保留）。

## 已改造

- `src/response/robbery/triple/res.ts`：
  - 首块 plain `已确认完成 N/3 次`；每次 receipt `{lines:[`第i次 · targetName · 打劫成功/失败`, `元力 -qiCost · 今日剩余remaining/dailyMax次`, ...胜利时奖惩/煞气/extra bonus/掉落行, ...经验/反击截止/连败文本], actions: pk且有效logId ? [战报 /争夺战报 logId, 文字记录 /争夺回放 logId 原战 1] : [文字记录 /查看战斗过程 battleLogId]}`（逐行条件与原代码一致）；
  - `treasureEffects` 每条 → `{lines:[description, ...benefits.map(b=>({bold:b}))]}`（等价原 `appendTreasureEffects`）；
  - 汇总 plain `已确认消耗元力 ΣqiCost · 今日剩余last.remaining/last.dailyMax次`（receipts.length 时）、`stopped` 文本；
  - `buildBattleBubble` 等价 `sendBattleResult`：`entries = receipts.map((r,i)=>({id:r.battleLogId,label:'战斗'+(i+1)}))`；`entries.length<=1` 单条 `buildBattleBubble(main, entries)`；`>1` 先 `message.send(buildBubble(main))`，再独立 `buildBattleBubble({isPrivate,bid:e.UserId,title:'战斗回忆',bar:false,sections:[]}, entries)`；
  - `main = {isPrivate, bid:e.UserId, title:'三连打劫', sections, footer:[...stopButtons,{label:'打劫记录',command:'/打劫记录'},{label:'可打劫道友',command:'/可打劫道友'}]}`。
  - 未改：三连循环/幂等 request/回调停止/`suggestions` 委托 `targetSuggestionsBubble`、`parseBackendRobbery`/`parseTargetSuggestions`/`parsePKReceipt`、`resolveRobotTarget` 与所有 line 内容条件；移除未用的 `appendTreasureEffects`/`sendBattleResult`/`Format`/`createQuoteMarkdown`，新增 `buildBubble`/`buildBattleBubble`。

## 验证

- `--filter=robbery-triple`（框架 14 用例）→ **14/14 通过**（覆盖三连打劫成功、失败、停止、回执丢失、目标建议、幂等键、战斗记录等）。
- 同源夹具 `robbery-triple.test.ts` receipt(1) 单次胜利并 `remaining:0` 的回执改动前（b7c71c03）/改动后真实路由 `bubbleSemantics` 深度相等：text 153/153，commands 10/10。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/robbery-triple-before-after/comparison.png`
- 1 组：三连打劫 · 打劫成功（已确认完成 1/3 次、第1次/道友/打劫成功、元力消耗/剩余次数、奖励/经验、文字记录/战报/打劫记录/可打劫道友 + 战斗回忆键盘）。左右为同一夹具改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮。

## 提交

- main：`2ab1dcc9`（Optimize robbery triple result bubble，已推送；本行记录为后续文档补充提交）。
