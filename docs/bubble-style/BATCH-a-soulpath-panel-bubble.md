# 元婴·神魂面板气泡（A 组）

本轮属于 A 组第九十三批：`soulPath/panel` 成功面板迁移到 `buildBubble`（failure/catch 原 `sendMiddlewareReply` 路径保留）。

## 已改造

- `src/response/soulPath/panel/res.ts` 成功 `state = result.data`：
  - `summaryLines`（首块，等价旧 bold+quote/text）：`{bold: state.pathName ? \`${pathName} · ${pathStage}\` : '尚未立道'}`、`稳定 stability/100 · 感悟 insight · 熟练 pathProficiency`、`panel.dailyNurtureText`；条件追加 `连续低收益 N 次`、`维护中：道途战斗加成暂停。`
  - 已有材料块：`{bold:'已有材料'}`、`materials.map(name×quantity).join('  ')`、`秘境日奖励：${dailyDungeonClaimed ? '今日已领' : '立道后，今日首次成功结算元婴秘境可领一份温养材料'}`。
  - 补给方向块：line `补给方向：${dailyMaterialDirectionName} `，actions `{label: markdownButtonLabel('调整补给'),command:commandText('神魂补给')}`、`{label: markdownButtonLabel('材料来源与温养规则'),command:commandText('神魂材料来源')}`。
  - 未立道：`首次立道免费，选定后即可温养。`；已立道：若有 `nextNode` → `{bold:\`下一步 · ${name}\`}`（`canAdvance` 时 `lineActions` 放 `道途突破`）+ requirementText 段；`canReroll` → `本次温养可免费重选。`
  - `actionUnavailable` → `panel.nurtureUnavailable ? panel.actionUnavailable : '温养神魂，稳固道途。'`；`pathKey && !nurtureUnavailable` → `请选择：` + 每个 option `{lines:[costText+' ', ...(reserveWarning?[reserveWarning]:[]), baseText], lineActions:[[{label: markdownButtonLabel(option.name),command:commandText(\`神魂温养 ${option.name}\`)}]]}`。
  - `panel.nurtureUnavailable || panel.actionUnavailable` 时 `withBusinessRecovery('soul-path.nurture',{title:'',heading:'',text: panel.nurtureUnavailable ?? panel.actionUnavailable ?? '',buttons:[],advice:[]}).advice` 每条 → `{lines:[tip.description], actions:[{label: tip.command 去斜杠, command: tip.command}]}`。
  - `footer` 原文条件：`panel.actionUnavailable ? [道途 /元婴道途] : state.pathKey ? [[元婴道途 /元婴道途, 道途印证 /道途印证]] : [玄法 /选择道途 玄法, 炼体 /选择道途 炼体, 御器 /选择道途 御器]`。
  - `buildBubble({isPrivate: e.isPrivate ?? e.name?.startsWith('private.') ?? false, bid:e.UserId, title:'元婴·神魂', sections, footer})`（等价原 `sendSoulGui(e,'元婴·神魂',md,footer)`）。
  - 未改：`soul-path.state` 参数 `{}`、`parseSoulPathState`、`sendFailure` 的 adviceRenderer/withBusinessRecovery/withoutSoulConfirmationActions 链、runRobotBusiness catch 日志/兜底文案、`response.handled`；移除未用 `Format`/`sendSoulGui`/`addSoulQuote`/`appendMiddlewareAdvice` 导入，新增 `buildBubble`。

## 测试更新

- `test/soul-path-state-presentation.test.mjs`：对 `target(row)==='panel'` 的 `row.result.success` 行，改用 `bubbleSemantics(comparable)` vs `bubbleSemantics(old)` 比较（`comparable` 仍按原 `withoutExpectedAdvice` 处理）；其它成功（path 等）与失败行保留原 strict/semantic 比较。

## 验证

- `--filter=soul-query-recovery`（框架 80 用例，含 soulPath state 的失败/恢复语义）→ **80/80 通过**。
- `--filter=soul-path-state-presentation`（Go 夹具 110 行）：改动前 HEAD 基线 **1/2**，改后同 **1/2**，同一测试 `soul state preserves original panel, paths and material-source bubbles` 同一失败位置 `initial /元婴神魂`（既有旧 bundle 快照文本差异，未由本批新增；本批未修该既有差异）。未把测试变动当通过证据。
- 同源 Go 夹具 `ROBOT_SOUL_STATE` 的 `initial` /`/元婴神魂` 成功回执，经真实路由改动前（b7c71c03）/改动后 `bubbleSemantics` 深度相等：text 142/142，commands 10/10（补给/材料来源按钮、三个选择道途按钮、底栏）。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier、`node --check` 测试文件通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/soulpath-panel-before-after/comparison.png`
- 1 组：元婴·神魂 · 尚未立道（尚未立道、稳定/感悟/熟练、今日温养进度、已有材料、秘境日奖励、补给方向 + 调整补给/材料来源与温养规则按钮、首次立道免费提示、玄法/炼体/御器选择按钮）。左右为同一 Go 夹具响应改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮。

## 提交

- 功能提交见本轮 main 提交（范围：`src/response/soulPath/panel/res.ts`、`test/soul-path-state-presentation.test.mjs` + 本记录）。
