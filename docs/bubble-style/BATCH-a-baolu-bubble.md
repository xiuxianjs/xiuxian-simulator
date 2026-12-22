# 天师宝录气泡（A 组）

本轮属于 A 组第十八批：`tianshiBaolu` 的成功展示页迁移到 `buildBubble`（失败路径保留原样以满足既有快照断言）。

## 已改造

- `src/response/tianshiBaolu/res.ts`（`/天师宝录 [装备|功法|本命|全部] [p页码]`）：
  - 成功：标题仍为 `天师宝录` / `天师宝录 - 分类`；摘要块保留 `总进度：X/Y，当前分类：…（N项）`、`本次点亮或恢复 N 项`（有则拼在同一行）、`已点亮的收藏加成永久保留。`、`全宝录累计加成（所有已点亮条目）：` 与按 4 个一组换行的加成、空加成 `暂无加成`。
  - 条目列表：每条一个引用块，对象行 `**条目名** · 类型`，已点亮条目带 ✅；事实行 `条件：…`、`已点亮加成：…` / `点亮后增加：…`（替代旧 `✅/⬜【类型】名称` 手写行）。
  - 空列表：`当前分类暂无可收录的宝录条目。`；页脚保留 `全部 / 装备 / 功法 / 本命` 四个分类按钮及原 `selected` 标记；分页 `nav`、`navCommand` 与 `page/total/filteredCount` 未变。
- 未改：`tianshi-baolu.panel` 请求参数、解析器、`logger.error`；失败/中间件回复的 `sendFailure` 仍走原 `FormatGui` 文本结构（既有 `books-presentation` 对拒绝气泡做严格节点比较，保留原样避免无谓放宽断言）。

## 验证

- `node tools/run-framework-tests.mjs --filter=books-presentation`（含 Go 夹具）：改动前（b7c71c03 worktree）与改后均为 **4/7 通过，3 个既有失败**（`books retain active stages…`、`learned and hidden list pages…`、`storage-skill-books-presentation.test.mjs`），失败集合一致，均在本批未改的 `tianshu`/`learned-books`/`storage-skill-books` 范围。
- 为确认宝录自身断言，临时把同一测试副本跳过 `tianshu` 行后运行 → **4/4 通过**（宝录成功展示、业务拒绝气泡原样、传输/畸形 DTO 失败原文、后端中间件不回发业务气泡），随后删除临时副本。
- `node node_modules/@typescript/native/bin/tsc --noEmit` 通过；改动文件 `npx eslint … --max-warnings=0` 与 Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/baolu-before-after/comparison.png`
- 1 组：天师宝录全部条目（已点亮/未点亮各一条，含摘要、加成分组、分类页脚）。左右为同一夹具改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.ts`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮（五常驻底栏）。

## 提交

- main：`62d6d101`（Optimize tianshi baolu bubbles，已推送；本行记录为后续文档补充提交）。
