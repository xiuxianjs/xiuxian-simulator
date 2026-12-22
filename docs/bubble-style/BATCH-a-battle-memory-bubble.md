# 战斗回忆翻页气泡（A 组）

本轮属于 A 组第十四批：`battle/memoryPage` 入口与共享 `battleMemoryPage` 渲染迁移到 `buildBubble`。

## 已改造

- `src/utils/battleMemoryMessage.ts` 的 `battleMemoryPage(token, page, bid)`：
  - 标题仍为 `战斗回忆`；页码/总数行 `第X/Y页 · 共N场` 改为一个引用块（`buildBubble` section）。
  - 既有键盘行（每页 3 列战斗链接按钮 + 上一页/下一页分页行，`type:'link'`）通过 `keyboard` 原样传入，行数/每行宽度/链接地址与 `autoEnter` 等均不变；`bar:false` 保留（不挂五常驻底栏）。
  - `token` 过期/跨用户/越界返回 `undefined` 的逻辑、30 分钟批次有效期、`BattleFormatGui` 产物与 `sendBattleResult` 逻辑均未改。
- `src/response/battle/memoryPage/res.ts`：失效/越界分页回退改为 `战斗回忆 ❌` + 引用块 `此分页已失效或不可访问，请从原战报的回忆链接查看。`，仍 `bar:false`、不请求后端。
- 只迁移 `battleMemoryPage` 这一独立页面；`BattleFormatGui` 等其他战斗结算渲染未动。

## 验证

- `node tools/run-framework-tests.mjs --filter=battle-memory-pagination --offline` → **11/11 通过**（页内条目数、最多 5 行、每行 3 个链接按钮、上一页/下一页行、总数/分页、失效/过期/跨用户拒绝）。
- `node tools/run-framework-tests.mjs --filter=profile-memory-event-chain --offline` → **1/1 通过**。
- `node node_modules/@typescript/native/bin/tsc --noEmit` 通过；改动文件 `npx eslint … --max-warnings=0` 与 Prettier 通过。
- 离线真实路由/消息节点测试，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/battle-memory-before-after/comparison.png`
- 2 组：第 1/2 页（12 场 + 下一页）、第 2/2 页（8 场 + 上一页）。左右为同一批 20 条回忆在改动前（b7c71c03）/改动后的 `battleMemoryPage` 实际 Format 输出节点；同目录有 `capture.ts`、before/after JSON 与 `render.py`。灰色线框为 `BT.group` 键盘按钮（`bar:false` 无五常驻底栏）。

## 提交

- 功能提交见本轮 main 提交（范围：`src/utils/battleMemoryMessage.ts`、`src/response/battle/memoryPage/res.ts` + 本记录）。
