# 元婴道途页气泡（A 组）

本轮属于 A 组第九十四批：`soulPath/path` 成功道途页迁移到 `buildBubble`（failure/catch 原 `sendMiddlewareReply` 路径保留）。

## 已改造

- `src/response/soulPath/path/res.ts` 成功 `state=result.data`：
  - 顶行 `plain:true, lines:[], actions: pathTabs.map(tab => ({label: markdownButtonLabel(tab.label, tab.selected), command: commandText(tab.command ?? '')}))`（原 `md.addButton(...label,selected)` 逐 tab 保留；命令条件 `state.pathKey ? /元婴道途 … : /选择道途 …` 原样）。
  - `allComplete` → plain `{bold:'三道圆融'}`；`effectsMaintenance` → 引用 `维护中：战斗加成暂停，养成进度保留。`。
  - 未选择：`首次立道免费 · 切换冷却7天`；每条道 `{lines:[{bold:path.name}, nodes[0].description, \`圆融：${nodes[2].description}\`]}`。
  - 已选择：`{lines:[{bold:\`${path.name} · ${path.stage}${path.active?'（当前）':''}\`}], ...(!path.active?{lineActions:[[{label: markdownButtonLabel('转修'),command: commandText(\`切换道途 ${path.name.replace('道','')}\`) }]]}:{})}`；`熟练 ${path.proficiency}`；每个 node `{lines:[{bold:\`${unlocked?'✓':'○'} ${node.name}\`}, node.description, ...(!unlocked?[requirementText]:[])], ...(canAdvance&&key===next?.key?{lineActions:[[{label: markdownButtonLabel('道途突破'),command: commandText('道途突破')}]]}:{})}`；
  - 结束：`switchCooldownActive && pathSwitchAvailableAt` → 引用 `转修冷却至 ${formatGameTime(...)}`；始终追加 `感悟、熟练不扣除；仅当前道途生效。`。
  - `buildBubble({isPrivate: e.isPrivate ?? e.name?.startsWith('private.') ?? false,bid:e.UserId,title:'元婴道途',sections,footer:[元婴神魂 /元婴神魂, 道途印证 /道途印证]})`（等价原 `sendSoulGui(e,'元婴道途',md,footer)`）。
  - 未改：`getCommandArgument` 取 `元婴道途`/`道途详情`、`parseSoulPathInput`、无效名称提示、`soul-path.state` `{}`、`parseSoulPathState`、不完整响应校验（3 paths × 3 nodes/selectedPath）。`sendFailure` adviceRenderer/withBusinessRecovery/withoutSoulConfirmationActions 链、runRobotBusiness catch 日志与兜底文案。新增 `buildBubble`，移除未用 `Format`/`sendSoulGui`/`addSoulQuote` 导入（`getCommandArgument` 保留）。

## 测试更新

- `test/soul-path-state-presentation.test.mjs`：将成功行（`row.result.success`）全部统一为 `bubbleSemantics(comparable)` vs `bubbleSemantics(old)`（panel 与 path 均已迁移；`withoutExpectedAdvice` 逻辑保持原样）。失败行原 semantic 比较不变。

## 验证

- `--filter=soul-query-recovery`（框架 80 用例）→ **80/80 通过**。
- `--filter=soul-path-state-presentation`（Go 夹具 110 行）：改动前基线 **1/2**，改后同 **1/2**，同一测试同一 `initial /元婴神魂` 既有旧 bundle 快照差异（未修既有问题；未把测试改动当通过证据）。
- 同源 Go 夹具 `ROBOT_SOUL_STATE` `/元婴道途` 的 `initial`（未立道三选）与 `active`（当前道途/转修/突破/冷却）两条成功回执，改动前（b7c71c03）/改动后真实路由 `bubbleSemantics` **两组深度相等**：text 176/176 commands 10/10；text 215/215 commands 11/11。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier、`node --check` 测试文件通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/soulpath-path-before-after/comparison.png`
- 2 组：元婴道途 · initial（三路径 tab、首次立道免费、三道介绍与圆融、底栏）、元婴道途 · active（路径 tab、当前道途/阶段、熟练、节点解锁状态/描述/未解锁要求、转修/道途突破与冷却提示、底栏）。左右为同一 Go 夹具响应改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮。

## 提交

- 功能提交见本轮 main 提交（范围：`src/response/soulPath/path/res.ts`、`test/soul-path-state-presentation.test.mjs` + 本记录）。
