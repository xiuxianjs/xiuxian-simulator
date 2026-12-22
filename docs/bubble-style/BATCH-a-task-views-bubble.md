# 任务设置 / 别名 / 槽位共享视图气泡（A 组）

本轮属于 A 组第八十六批：`task/views.ts` 的 `renderOverview`、`renderAliasOverview`、`renderSlot` 迁移到 `buildBubble`，覆盖成功渲染入口 `task/overview`、`task/alias`、`task/settings`、`task/skip`（not_running → renderOverview 分支）。

## 已改造

- `renderOverview`：`buildBubble({title:'任务设置', isPrivate, bid, sections:[{lines, lineActions, actions}]})`：intro 行（你可以选择设置N个连锁任务，/每个任务最多N个行为。/可选月卡权益已生效。/例：/任务设置 1 1 签到）；每个 slot `lines` `${slot}、${title}`；`lineActions`：未设置时 `设置`（`任务设置 slot`）、有步骤时 `执行`（`任务执行 slot`）；末尾 `actions`：`任务设置`（`任务设置`）、`任务别名`（`任务别名`），label 仍 `markdownButtonLabel`、command 仍 `commandText`。
- `renderAliasOverview`：`lines = ['请发送：/任务别名 <位置> <名称>','例：/任务别名 1 种田','清空：/任务别名 1 清空', ...slots.map(i=>`${i+1}、${alias||未设置别名}`)]`，`buildBubble({title:'任务别名',sections:[{lines}]})`。
- `renderSlot`：`lines` 依次为别名提示（alias 时 `当前别名：…`/`修改别名：…`）、`请@机器人 并输入任务指令`、示例、`当前建议输入：/任务设置 slot nextStep 指令内容`、`当前任务：` + 步骤或 `当前未设置任何步骤`；`steps.length < maxSteps` 时 `actions` 为 `填写第${nextStep}步`（`任务设置 slot nextStep `）；`title:\`任务设置 ${slot}\``。
- 未改：`normalizeTaskAlias`、`sendPage`（失败/反馈仍旧 md）、`sendShortcut`（快捷键 ButtonGroup 原样）、`task/views.ts` 其它导出；`task/overview|alias|settings|skip` 的请求参数/解析/校验/失败反馈句保持原样。

## 验证

- `--filter=task-actions-presentation` **2/2 通过**；`--filter=tasks-overview-presentation` **2/2 通过**；`--filter=task-settings-presentation` **2/2 通过**。`tasks-continue-presentation` 本次运行未通过（该文件/`task/continue` 纯路由，未改其代码）。未改任何测试。
- 同源 Go 夹具 `tasks.overview` 的 configured / monthcard 两条成功页面回执（`/任务`）改动前（b7c71c03）/改动后真实路由 `bubbleSemantics` **两组深度相等**（text 75/75 commands 12/12；text 118/118 commands 17/17，含每槽位设置/执行按钮、任务设置/任务别名按钮）。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/task-views-before-after/comparison.png`
- 2 组：任务设置 · 已配置（含每日任务/步骤执行按钮）、任务设置 · 月卡（月卡权益 + 设置/执行按钮）。左右为同一 Go 夹具响应改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮。

## 提交

- main：`465d9d6c`（Optimize task overview, alias and slot views，已推送；覆盖 task/overview、task/alias、task/settings、task/skip；本行记录为后续文档补充提交）。
