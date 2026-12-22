# 登天挑战气泡（A 组）

本轮属于 A 组第六十九批：`tianjiao/challenge` 的主结果（直接占位 / 战斗结果 / 参数错误）迁移到 `buildBubble`，复用第六十二批新增的 `buildBattleBubble` 保留战斗回忆键盘；失败/异常反馈仍走原 `BattleFormatGui`。

## 已改造

- `src/response/tianjiao/challenge/res.ts`（`/登天挑战 [排名]`）成功/参数错误主结果：
  - 原 `Format.createMarkdown()`（`md.addBold(result.data.title)`、按空行分组 `createQuoteMarkdown(quoteLines)` 成 blockquote、`战斗情况` 加粗）改为 `buildBubble` 经 `buildBattleBubble`：
    - `result.code === 'PARAM_ERROR'`：`[{lines:['请输入正确的格式：/登天挑战 [排名]', '例如：/登天挑战 1']}]`（原 md 两行文本）；
    - 其它成功：`lines` 过滤空行（原分组空行），`战斗情况` 用 `{bold:'战斗情况'}` 保留加粗，`title: result.data.title`（原 `md.addBold(title)`）；
    - `title:''`（buildBubble 顶层，原 FormatGui title ''）、`isPrivate`、`bid` 不变；
    - `footer` 原条件：`SUCCESS` 时可选 `文字记录`（`/查看战斗过程 ${logId}`）+ `登天奖励`（`/登天奖励`）+ `登天梯`（`/登天梯`）；非 SUCCESS 仅后两个；
    - `buildBattleBubble({...}, [{ id: result.code === 'SUCCESS' ? result.data.logId : undefined }])`：`SUCCESS` 且存在 logId 时生成「战斗回忆」link 键盘，其它 code 无 entries 时无回忆按钮（等价原 `BattleFormatGui(...,[{id: undefined}])`）。
  - 未改：`tianjiaoChallengeArgument(e.MessageText || '')` 与 `tianjiao.challenge` 参数 `{ rankArg }`、`parseRobotTianjiaoChallenge`、`code==='NO_MATCH'` 直接 return；`feedback` 旧 `BattleFormatGui`（`title:''`、内容文本、页脚 `登天奖励/登天梯`）用于 handled/异常/transport 错误文本；`loaded.handled`；catch 的 `error.message || '登天挑战失败'`。
  - 移除不再使用的 `createQuoteMarkdown` 导入；新增 `buildBattleBubble` 导入。

## 验证

- `--filter=tianjiao-presentation`（含 Go 夹具）**6/6 通过**（`challenge preserves direct occupancy, battle memory, usage and stopped feedback`：`占位成功`/`首次上榜：第2名`/`无需战斗`/`灵石 x11`、`挑战成功`/`第2名 → 第1名`/`总回合数：1`/`镜像`、`/查看战斗过程 tianjiao-1`、参数错误 `请输入正确的格式`、NO_MATCH 空消息均通过；其余 leaderboard/rewards 用例继续通过）。本测试未修改。
- 同源夹具（`tianjiao-presentation.test.mjs` 的占位 `receipt` 与带 `battle` 的 `fight`）改动前（b7c71c03）/改动后真实路由输出 `bubbleSemantics`：**两组深度相等**（text 46/46、88/88；commands 7/7、9/9，含战斗回忆 link 与文字记录）。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/tianjiao-challenge-before-after/comparison.png`
- 2 组：登天挑战 · 直接占位（占位成功/首次上榜/无需战斗/灵石奖励）、登天挑战 · 战斗（挑战成功、名次变化、总回合数、镜像、文字记录 + 战斗回忆键盘）。左右为同一夹具响应改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮。

## 提交

- main：`87986c9c`（Optimize tianjiao challenge bubble，已推送；本行记录为后续文档补充提交）。
