# 任务取消 / 任务清空气泡（A 组）

本轮属于 A 组第八十五批：`task/cancel`、`task/clear` 的反馈气泡经新增 `sendTextBubble` 迁移到 `buildBubble`（共 2 个入口）。

## 已改造

- `src/response/task/views.ts`：新增导出 `sendTextBubble(e, title, text)`：`useMessage()` 后 `message.send(buildBubble({isPrivate: e.isPrivate ?? false, bid: e?.UserId, title, sections:[{plain:true, lines:[text]}]}))`（等价原 `sendPage` 的 `FormatGui({isPrivate,bid,title,content: Format.createMarkdown().addText(text)})` 纯文本气泡）。原 `sendPage`/`renderOverview`/`renderSlot`/等未改。
- `src/response/task/cancel/res.ts`、`src/response/task/clear/res.ts`：`feedback` 由 `sendPage(e, '任务取消'|'任务清空', Format.createMarkdown().addText(text))` 改为 `sendTextBubble(e, '任务取消'|'任务清空', text)`；移除未用 `Format` 导入，改导入 `sendTextBubble`。
- 未改：`tasks.cancel` 参数 `{}` 与 `parseBackendTaskRuntimeCancel` 校验、成功文案 `当前连锁任务已取消`；`tasks.clear` 参数 `{slot: taskRouteNumberText(e.__route?.params?.slot)}`、内联 slot 1..10 安全整数校验、成功文案 `第${slot}个任务已清空`；`runRobotBusiness(... parentNext, reply => feedback(reply.text))` 失败回传、`response.handled`、两 handler catch 的 `任务操作失败，请稍后再试。`。

## 验证

- `--filter=task-actions-presentation` → **2/2 通过**（任务动作 presentation 用例）。
- 同源真实路由（`/任务取消` 返回 `{cleared:true}`；`/任务清空 1` 返回 `{slot:1}`）改动前（b7c71c03）/改动后输出 `bubbleSemantics`：**两组深度相等**（text 14/14 commands 5/5；text 13/13 commands 5/5，含五常驻底栏）。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/task-cancel-clear-before-after/comparison.png`
- 2 组：任务取消 · 成功（标题 任务取消 + `当前连锁任务已取消` 文本）、任务清空 · 成功（标题 任务清空 + `第1个任务已清空`）。左右为同一真实路由响应改动前（b7c71c03）/改动后消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮。

## 提交

- 功能提交见本轮 main 提交（范围：`src/response/task/views.ts`、`src/response/task/cancel/res.ts`、`src/response/task/clear/res.ts` + 本记录；覆盖 cancel/clear 两个入口）。
