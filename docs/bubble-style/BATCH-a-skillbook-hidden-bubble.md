# 我的隐藏功法气泡（A 组）

本轮属于 A 组第六十五批：`skillBook/hidden` 的列表/空列表/页码超范围成功页全部迁移到 `buildBubble`（失败/异常分支保持原样）。

## 已改造

- `src/response/skillBook/hidden/res.ts`（`/我的隐藏功法 [页]`）成功：
  - 原 `FormatGui` 手写 md + `appendMiddlewareAdvice(md, skillInventoryRecoveryTips('skill-books.hidden', …))` 改为 `buildBubble`（`title:'我的隐藏功法'`、`header: 我的功法(/我的功法)`、`isPrivate` 原值、`bid`、`nav` 原条件）：
    - `total === 0`：`[{lines:['暂无隐藏功法']}, ...tips]`；
    - `items.length === 0`（页码越界）：`[{lines:['❌ 页码超出范围', \`共 ${total} 本隐藏功法 · ${totalPages} 页\`]}, ...tips]`；
    - 有数据：每项 `section.lines = formatSkillBookListItem(item, item.id).split('\n')`，`actions = [{label:'显示', command:\`/显示功法 ${item.id}\`}, {label:'查看', command:\`/查看功法 ${item.id}\`}]`；
    - `skillInventoryRecoveryTips` 每条转 `{ lines:[tip.description], actions:[{label: tip.command.replace(/^\//,''), command: tip.command}] }`（等价原 `appendMiddlewareAdvice` + `createQuoteMarkdown([description],[{label:去斜杠command,command}])`）；
    - `nav` 原逻辑：`total>0 ? { current: items.length===0 ? MIN_PAGE : currentPage, total: totalPages, count: total, command:'/我的隐藏功法 {page}' } : undefined`。
  - 未改：`messageText`/`args` 解析与 `page: args[FIRST_ARG_INDEX] ?? null`、`skill-books.hidden` 参数 `{ page }`、`parseRobotLearnedBooks` 校验、`failed = adviceRenderer(reply => sendMiddlewareReply(e, withBusinessRecovery('skill-books.hidden',{...reply,title: reply.title || '我的隐藏功法'}),'footer'))`、`response.handled`、catch 的 `隐藏列表未获完整确认，请先核对当前显示状态与原反馈。`；移除不再使用的 `appendMiddlewareAdvice`/`addOptions`/`FormatGui`/`Format` 导入，及修 `implicit-arrow-linebreak`（`failed` 与 `tipSections` 改块体）。

## 验证

- `--filter=skill-list-recovery`（框架，`/我的功法` 与 `/我的隐藏功法` 的 http/feedback/structured/malformed/internal + empty/empty-later/bounds/list 各状态，48 用例）→ **48/48 通过**（隐藏列表的 `页码超出范围`、`暂无隐藏功法`、`/查看功法 2`/`/显示功法 2`、`原功法文本 物攻-3`、`/我的隐藏功法 1`、`/隐藏功法` 等断言均通过）。
- `--filter=learned-books-presentation`（含 Go 夹具 254 行）：改动前 HEAD 基线 **1/2**，改后同 **1/2** 同失败（既有 `ready /我的功法`，属未改动的 `mySkillBooks` 学习列表视图，与本批无关）。
- 同源 Go 夹具 `skill-books.hidden` 列表（1 条 item）与空列表两条成功回执改动前（b7c71c03）/改动后真实路由 `bubbleSemantics`：**两组深度相等**（text 38/38、60/60；commands 8/8、6/6）。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/skillbook-hidden-before-after/comparison.png`
- 2 组：隐藏功法列表（item 文本 + 显示/查看按钮、页眉 我的功法、底部导航/常驻栏）、空列表（暂无隐藏功法 + 核对可见已学列表建议 + 返回入口）。左右为同一 Go 夹具响应改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮。

## 提交

- main：`405f0c94`（Optimize skill book hidden list bubble，已推送；本行记录为后续文档补充提交）。
