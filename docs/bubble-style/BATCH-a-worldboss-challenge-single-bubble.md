# 挑战凶兽 · 单轮结果气泡（A 组）

本轮属于 A 组第六十二批：`worldBoss/challenge` 的**单轮成功**结果迁移到 `buildBubble`，并新增战斗回忆键盘的 `buildBattleBubble` 支撑（批处理多轮/失败/异常/用法分支保持原样）。

## 已改造

- `src/utils/battleMemoryMessage.ts`：新增导出 `buildBattleBubble(params: BubbleInput, battles: BattleEntry[])`：
  - 复用原 `BattleFormatGui` 的战斗回忆键盘逻辑：`entries` 过滤有效 id；>15 条时清理过期批次、1024 上限、生成 token、写入 `batches`（30 分钟生命周期、绑定 `params.bid`）；
  - `rows = params.keyboard ? normalizeFooterRows(params.keyboard) : []`，再 `rows.push(...memoryPage(entries, token))`；
  - 返回 `buildBubble({ ...params, keyboard: rows, ...(entries.length > 1 ? { bar: false } : {}) })`。`BattleFormatGui`/原 `sendBattleResult` 仍供其它旧入口使用，未改行为。
- `src/response/worldBoss/challenge/res.ts`（`/挑战凶兽`）的**单轮成功**（非 `batchMode && rounds`）：
  - `sections` 事实块：原 `lines`（`⚔️ bossTitle·bossName`、本次伤害/累计伤害/攻击次数/剩余次数、可选 stopReason/当前排名）+ `战斗结果` + `战斗类型：NAvNB[（队伍战）]` + `胜利方：你方/对方/平局` + `总回合数：N`；
  - `title: \`挑战凶兽 · ${stageName}\``、`header: 返回(/凶兽)`；`footer` 原顺序：`文字记录`（`/查看战斗过程 ${logId}`）、`remainingAttempts>0` 时 `继续挑战`（`/挑战凶兽`）+ `打完剩余`（`/挑战凶兽 全部`）、`凶兽信息`（`/凶兽`）、`凶兽排行`（`/凶兽排行`）；
  - 经 `buildBattleBubble(..., [{ id: data.logId }])` 发送，保留 `战斗回忆` 链接键盘（单条 label 为 `战斗回忆`，URL 同 `battleMemoryUrl`）。
  - 未改：`worldBossChallengeArguments`（含 `/挑战凶兽 全部`）与 `world-boss.challenge` 参数、`parseRobotWorldBossChallenge` 校验、`outcome==='usage'` 的 `用法：/挑战凶兽 或 /挑战凶兽 全部`、`sendFailure` 失败/异常文本、**多轮 `batchMode && rounds`** 仍走原 `sendBattleResult`（本次未迁移）。
  - 新增 `buildBattleBubble` 导入。

## 验证

- `--filter=world-boss-challenge-presentation`（含 Go 夹具）：改动前 HEAD 基线 **4/5**，改后同 **4/5** 同失败集合（既有失败 `partial and completed batches…`：`state.sent.length` 2 !== 1，多轮 batch 的旧 `sendBattleResult` 发送两条消息，与 harness 断言 1 条不符；非本批引入）。`single round retains summary, remaining attempts and battle links` 改后通过（`本次伤害`、`攻击次数`、`战斗类型：1v1`、`/查看战斗过程`、战斗回忆 URL、`/挑战凶兽 全部` 条件）。
- 同源 Go `TestRobotBusinessWorldBossChallengeAttemptsPartialAndReplay` 单轮成功回执，改动前（b7c71c03）/改动后真实路由输出 `bubbleSemantics` **深度相等**（text 85/85；commands 11/11，含战斗回忆 link 与文字记录）。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/worldboss-challenge-single-before-after/comparison.png`
- 1 组：挑战凶兽 · 单轮（⚔️ 标题、本次伤害/累计伤害/攻击次数/剩余次数、战斗结果（1v1、胜利方、总回合数）、文字记录 + 战斗回忆键盘 + 页脚）。左右为同一 Go 夹具响应改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮（五常驻底栏）。

## 提交

- 功能提交见本轮 main 提交（范围：`src/utils/battleMemoryMessage.ts`、`src/response/worldBoss/challenge/res.ts`、本记录）。
