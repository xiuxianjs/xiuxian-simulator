# 煞气与小绿瓶存储气泡（A 组）

本轮属于 A 组第五批：`shaQi`、`greenBottle/store` 两个入口迁移到 `buildBubble`，并补充真实路由布局测试。

## 已改造

- `src/response/shaQi/res.ts`（`/煞气`）：
  - 成功：引用块事实行 `煞气：X · 已入杀神榜`（或仅 `煞气：X`）、`每日消散：N`；有煞气时第二块 `金盆×1 · 煞气-N` 并保留行内 `洗煞`（`/消耗 金盆 1`）；原页头 `悬赏榜`、`杀神榜` 与原页脚 `记录`、`悬赏`、`仇人` 保留，五个常驻底栏保留。
  - 失败/受控拒绝：`煞气 ❌` + 服务端原因，保留同一组页头页脚和恢复入口；不新增写请求。
- `src/response/greenBottle/store/res.ts`（`/小绿瓶存储 [数量]`）：
  - 引导：`小绿瓶存储` 标题 + `说明：` 行、`每 N 修为 = 1 瓶小绿瓶`、可存储时 `当前可存储：N 瓶`；页脚三档 `存 1 瓶 / 存 10 瓶 / 全部存储(N)` 及命令不变。
  - 非法数量：`小绿瓶存储 ❌` + `数量必须为正整数` + 每 N 修为可换算说明；页脚 `小绿瓶存储`。
  - 成功：`小绿瓶存储 ✅`，事实行统一为 `存储成功`、`获得小绿瓶：X 瓶`、折算受限说明、`当前小绿瓶：N 瓶`、`剩余修为：X`；页脚 `继续存储`、`我的信息`（`/我` 与底栏去重由 FormatGui 原逻辑处理）。移除原 🧪📦📊 装饰符号。
  - 服务端拒绝：`小绿瓶存储 ❌` + 服务端 message；页脚保留 `小绿瓶存储`。

未改服务端操作 `pvp.sha-qi`、`green-bottle.capacity`、`green-bottle.store`、参数解析、数量校验与结算；无新增命令、无派发新写请求。

## 验证

- 新增 `test/framework/a-shaqi-greenbottle-layout.test.ts`（真实路由 + 全局 hook + `inspectMessage` 发送节点）：
  `node tools/run-framework-tests.mjs --filter=a-shaqi --offline` → 2/2 通过。
  覆盖：煞气已上榜/零值（不再显示洗煞）、页头页脚与五底栏；小绿瓶引导三档按钮、存储部分折算、服务端拒绝、非法数量提示与时对应操作参数 `{count:2}`。
- `node node_modules/@typescript/native/bin/tsc --noEmit` 通过；两个改动文件 `npx eslint … --max-warnings=0` 与 Prettier 通过。
- 该两入口此前无测试引用（静态扫描确认），本轮补测；其余框架回归在后续全量复核中复跑。以上为离线真实路由/消息节点验证，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/shaqi-greenbottle-before-after/comparison.png`
- 4 组：煞气已上榜、小绿瓶存储引导、溢出折算成功、修为不足失败。改前列为改动前（b7c71c03）处理器、改后列为改后处理器，同一夹具经真实路由发出的消息节点；同目录有 `capture.ts`、before/after JSON 与 `render.py`。蓝字为 `MD.button`，灰框为 `BT.group` 普通按钮（五常驻底栏）。

## 提交

- main：`05376d1f`（Optimize sha qi and green bottle storage bubbles，已推送；本行记录为后续文档补充提交）。
