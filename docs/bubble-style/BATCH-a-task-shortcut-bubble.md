# 任务快捷键提示气泡（A 组）

本轮属于 A 组第八十七批：`task/execute` 成功后的快捷键提示（共享 `task/views.ts#sendShortcut`）由旧 `Format.createButtonGroup` 发送迁移到 `buildBubble`。

## 已改造

- `src/response/task/views.ts#sendShortcut(e, command, leadText)`：`buildBubble({isPrivate: e.isPrivate ?? false, bid: e?.UserId, mention:false, title:'', sections:[{plain:true,lines:[leadText]}], keyboard:[[{label:'取消',command:commandText('任务取消')},{label:'跳过',command:commandText('/任务跳过')},{label:command,command:commandText(\`/任务 \${command}\`)}]], bar:false})`（等价旧 `Format.create()` + `md.addText(leadText)` + 一个 ButtonGroup 行；`mention:false` 显式保持旧输出不附带 mention）。
- 覆盖 `task/execute`（started → sendShortcut）；同时 `task/overview`（current 分支）与 `task/skip`（next 分支）也使用此快捷键提示，仍在 A-86 已计入口内。
- 未改：`task/execute` 的 `tasks.start` 参数 `{slot}`、decode 校验（outcome started + command）、失败反馈 `任务操作失败，请稍后再试。`、`task/continue` 纯路由。

## 验证

- `--filter=task-actions-presentation` **2/2 通过**。
- 同源 Go 夹具 `tasks.overview` current 成功回执（`/任务` → `sendShortcut`）改动前（b7c71c03）/改动后真实路由 `bubbleSemantics` 深度相等：text 15/15，commands 3/3（`/任务 我的资料`、`/任务取消`、`/任务跳过`），mentions 均为 []。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/task-shortcut-before-after/comparison.png`
- 1 组：任务快捷键 · 当前任务（`当前正在执行第1个任务，请继续` + 取消/跳过/我的资料键盘行）。左右为同源夹具响应改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。

## 提交

- main：`2f1c4a44`（Optimize task shortcut keyboard bubble，已推送；新增 task/execute；本行记录为后续文档补充提交）。
