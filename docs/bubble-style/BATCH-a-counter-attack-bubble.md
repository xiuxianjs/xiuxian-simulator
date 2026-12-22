# 反击气泡（A 组）

本轮属于 A 组第九十一批：`counterAttack` 成功反击战报成功发送迁移到 `buildBattleBubble`（失败回调/catch 保留原 `FormatGui`）。

## 已改造

- `src/response/counterAttack/res.ts` 成功 `d = response.data`：
  - `sections[0].lines` 原文案引用块：`${targetName} · ${isWin ? '反击成功':'反击失败'}`、`${sideA.length}v${sideB.length} · ${totalRounds}回合`、`d.pk ? '免费反击 · 本次机会已使用' : \`元力 -${counterHpCost} · 不扣次数 · 煞气不变\``；
  - 原 rewards 条件完整保留：`pk && pkOwnershipText(pk)`；`isWin && !pk` 时掉落货币/额外 bonus/物品掉落；非 `(isWin&&!pk)` 时 koi 注记；`normalExperienceGained !== undefined || experience>0` 时修为；`rewards.length` 时 push section `{lines:rewards}`；
  - `treasureEffects` 每条 → `{lines:[description, ...benefits.map(b=>({bold:b}))]}`（等价 `appendTreasureEffects`）；
  - `message.send(buildBattleBubble({isPrivate,bid,title:'反击',sections,footer:[文字记录 … ,（pk && reportId 时）原战报 …, 打劫记录 /打劫记录]}, [{id:d.logId}]))`；footer 中 文字记录 command 原条件 `d.pk && reportId ? /争夺回放 reportId 反击 1 : /查看战斗过程 d.logId`；`isPrivate=isPrivateEvent(e)` 原值。
  - 未改：`pvp.counter-attack` 参数 `{logId: idMatch ? String(Number(idMatch[1])) : null}`、`parseBackendCounterAttack`、`sendFailure`（旧 FormatGui，title=`reply.title`, footer=`reply.buttons` 或 undefined）、catch 的 `receivedResult` 分支/log 文案与兜底按钮、`response.handled`；移除未用 `appendTreasureEffects`/`BattleFormatGui`/`createQuoteMarkdown`，新增 `buildBattleBubble`。

## 验证

- `node --import tsx --import ./test/helpers/register-image-assets.ts --test --test-timeout=120000 test/counter-attack-reward.test.ts` → **1/1 通过**（免费反击接受服务器参与经验、不臆造消耗/货币的解析用例；未改测试）。
- 同源夹具 `counter-attack-reward.test.ts` 的 receipt（`parseBackendCounterAttack` 输出，反击成功/免费反击/经验 42/日志 counter-71）经真实路由 `/回击 71` 改动前（b7c71c03）/改动后 `bubbleSemantics`：深度相等，text 27/27，commands 8/8（原战报/文字记录/打劫记录 + 战斗记录按钮）。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试与夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/counter-attack-before-after/comparison.png`
- 1 组：反击 · 反击成功（目标/结果、人数与回合、免费反击/消耗行、经验、footer 原战报/文字记录/打劫记录 + 战斗回忆键盘）。左右为同一夹具响应改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮。

## 提交

- main：`c02f5f3b`（Optimize counter attack bubble，已推送；本行记录为后续文档补充提交）。
