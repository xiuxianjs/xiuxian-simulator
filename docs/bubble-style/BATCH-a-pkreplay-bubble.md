# 争夺回放气泡（A 组）

本轮属于 A 组第三十五批：`pkReplay` 的成功回放页迁移到 `buildBubble`（失败/异常分支保留原样）。

## 已改造

- `src/response/pkReplay/res.ts`（`/争夺回放 报告ID [原战|反击] [页]`）成功：
  - 标题 `战报 #${reportId} · ${原战|反击}回放`（原 FormatGui 标题同形）。
  - 引用块一：`结果：${resultText} · 反击状态：${counterStatusText}`；引用块二：`data.text` 逐行拆为事实行（替代原 `addCode(data.text,{language:'markdown'})` 的代码块，正文文本与换行内容不变；灰框等宽样式不再是代码块）。
  - `nav` 原样保留：`{ current: page, total: totalPages, count: totalActions, command: '/争夺回放 <id> <label> {page}' }`；页脚 `返回战报`（`/争夺战报 ${reportId}`）。
  - 未改：参数 `args` 解析（reportId/phase/page 与 `args.length>3 → page null`）、`pvp.pk-replay` 请求体、`parsePKReplay` 校验与回执不匹配报错、失败/中间件 `send(reply.text)` 旧 `FormatGui`（标题 `争夺回放`）与 catch 的 `读取回放失败，请稍后重试`。
  - 移除了迁移后未使用的 `useMessage` 之外可删项（保留 catch/send 使用的 `Format`/`FormatGui`）。

## 验证

- `--filter=pk-management-presentation`（含 Go 夹具）→ **9/9 通过**：`durable replay is paginated read-only text and goes back to the exact original report` 断言 `第21回合：…` 文本出现、`/争夺战报 71`、`/争夺回放 71 反击 3` 命令出现、且无 `不会重新战斗或结算` 文案与 `/回击` 命令，均通过；其余 targets/hiding/report 等用例继续通过。本测试原本即语义断言，**未修改测试**。
- `node node_modules/@typescript/native/bin/tsc --noEmit` 通过；改动文件 ESLint `--max-warnings=0` 与 Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/pkreplay-before-after/comparison.png`
- 1 组：争夺回放反击第 2 页（结果/反击状态引用块 + 正文逐行 + 上/下一页与返回战报页脚）。左右为同一夹具改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮（五常驻底栏）。

## 提交

- main：`eed907cb`（Optimize PK replay bubble，已推送；本行记录为后续文档补充提交）。
