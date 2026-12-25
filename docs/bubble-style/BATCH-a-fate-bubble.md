# 改命气泡（A 组）

本轮属于 A 组第十七批：`fate` 入口从 `sendMiddlewareReply` 改为 `buildBubble`。

## 已改造

- `src/response/fate/res.ts`（`/改命 …`）：
  - 无参数/无效参数：`改命` 标题 + 引用块 `请从灵根或天赋面板查看当前结果。`，页脚保留 `返回灵根`、`返回天赋`。
  - 成功：`buildBubble` 标题取服务端 `reply.title`（缺省 `改命`），本地 `replySections` 把 `heading`、`quote`、`text`、`blocks`（含 `quoted` 引用块、`rows` 行及其 `inlineButtons`）与 `advice` 转换为事实行/行内按钮；`nav` 透传，`reply.buttons` 放页脚，默认五常驻底栏保持。
  - 异常：`改命结果待核对 ❌` + 原提示 + 两个返回按钮。
- 未改：指令匹配、`parseFateCommand`、`fate.command` 请求参数（`preview/confirm/accept/指定…`）、`parseFateReply` 对确认引用的校验（80 字符边界）、不提交截断/超长消息。

## 验证

- `node tools/run-framework-tests.mjs --filter=fate --offline` → **6/6 通过**（改命预览→接受原引用链路、80 字符边界/截断拒绝、天赋主页与候选按钮、渲染文本与命令断言）。
- `node node_modules/@typescript/native/bin/tsc --noEmit` 通过；改动文件 `npx eslint … --max-warnings=0` 与 Prettier 通过。
- 离线真实路由/消息节点测试，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/fate-before-after/comparison.png`
- 2 组：改命预览确认（消耗文案 + 继续按钮）、天赋候选（引用块内行内选择按钮）。左右为同一夹具改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.ts`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮（五常驻底栏）。

## 提交

- main：`221643e3`（Optimize fate reply bubbles，已推送；本行记录为后续文档补充提交）。
