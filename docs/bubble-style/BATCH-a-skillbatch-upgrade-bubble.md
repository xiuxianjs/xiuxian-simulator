# 连续升级功法气泡（A 组）

本轮属于 A 组第九十八批：`skillBook/batchUpgrade` 的选次数（mode choose）、升级报价/成功（节费分支）、连续升级结果（OK）三个成功发送迁移到 `buildBubble`；失败反馈 `sendMiddlewareReply`/校验保持。

## 已改造

- `src/response/skillBook/batchUpgrade/res.ts`（`/升级功法 …`）：
  - **节费报价/成功**（`countStr==='节费'` 分支成功）：`buildBubble({isPrivate,bid,title: applied ? '功法升级成功' : '功法升级报价', sections:[{lines}], footer})`；lines 保留原顺序：`String(bookName)`、requote 时 `原报价已变化，本次未升级、未扣费。请确认当前报价。`、`原价 baseCost 灵石 · 实付 paidCost 灵石`、`功法经验 requiredExp`、uses>0 时 `${applied?'已用':'将用'} N 张惜灵符，各抵 … 灵石`、未 applied 时 `每次升级最多用一张，升级成功后才耗符。` 否则 `已升级次数 upgradeCount · attribute +growth`；footer 保留 applied ? `[查看功法 /查看功法 bookId]` : `[确认升级 /升级功法 bookId 节费 requested token, ...(requested>0&&uses.length?[不使用惜灵符 /升级功法 bookId 节费 0]:[]), ...(requested===0&&available>0?[使用惜灵符 /升级功法 bookId 节费 1]:[])]`。
  - **choose**：`buildBubble({title:'连续升级功法',sections:[{lines:[`选择功法【${bookId}】的连续升级次数。`, '升级消耗经验道具与灵石；材料不足或属性全满时停止。']}],footer:[升级1次/升级5次/升级10次（/升级功法 bookId N）, 返回功法 /我的功法]})`。
  - **OK**：`sections[0].lines`：successCount>0 时 `{bold:\`✅ 【${target.name}+${lastUpgradeCount}】连续升级 ${successCount} 次\`}`、`消耗经验: totalConsumedExp`、`消耗灵石: totalConsumedSpiritStone`；attributeLines>0 时 `📈 属性变化：` + 逐行 attributeLines；否则 `{bold:\`❌ 【${target.name}】无法升级\`}`；有 stopReason 时 `停止原因：...`。`stopped = successCount < actualUpgradeCount`；`withBusinessRecovery('skill-books.batch-upgrade',{title:'升级功法',heading:'',text:stopReason,buttons:[],advice:[]})`；stopped 时 advice 每条 → `{lines:[tip.description], actions:[{label: tip.command 去斜杠,command:tip.command}]}`（等价 appendMiddlewareAdvice）；footer `[...(!stopped?[继续升级 /升级功法 resultSkillBookId actualUpgradeCount]:recovery.buttons), 我的功法 /我的功法]`。
  - 未改：参数解析/错误提示、节费 token/张数校验、`skill-books.upgrade-with-discount` 与 `skill-books.batch-upgrade` 参数、`parseSkillBookBatchUpgrade` 校验、`failure` adviceRenderer/withBusinessRecovery、两个 runRobotBusiness catch 文案（`功法升级结果暂不可确认，请查看当前功法。`/`功法升级结果未获完整确认，请先核对等级、材料与原回执。`）；新增 `buildBubble`，移除未用 `Format`/`FormatGui`/`appendMiddlewareAdvice`。

## 验证

- `--filter=skill-batch-upgrade-presentation`（Go 夹具 185 行）：改动前 HEAD 基线 pass **1** / fail **1**，改后同 **1/1** 同失败 `skill batch upgrade selection, consumption and stopping keep original group/private bubbles`（既有 `expected advice count 0 !== 1` at `withoutExpectedAdvice`，未改测试）。
- `node --import tsx --import ./test/helpers/register-image-assets.ts --test --test-timeout=120000 test/skill-batch-upgrade-contract.test.ts`：基线 pass **0** / fail **1**，改后同 **0/1**（既有合同测试失败）。
- 同源 Go 夹具 `ROBOT_SKILL_BATCH_UPGRADE` 四条成功回执：mode choose（选择次数）、mode execute 连续成功、停止、无法升级；经真实路由改动前（b7c71c03）/改动后 `bubbleSemantics` **四组深度相等**（text 48/48、97/97×3；commands 9/9、6/6×3）。
- 注：该 Go 夹具没有 `节费` 成功行，节费报价/成功分支仅通过 `tsc`/ESLint/代码对照，未获得真实路由截图；此限制诚实记录。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/skill-batch-upgrade-before-after/comparison.png`
- 4 组：连续升级功法 · 选择次数（选择次数提示、升级1次/5次/10次与返回功法）、升级功法 · 连续成功 / 停止 / 无法升级（加粗成功/失败标题、经验/灵石消耗、属性变化、停止原因、恢复建议 + 继续升级/我的功法 footer）。左右为同一 Go 夹具响应改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮。

## 提交

- main：`b8f54f74`（Optimize batch skill upgrade bubbles，已推送；本行记录为后续文档补充提交）。
