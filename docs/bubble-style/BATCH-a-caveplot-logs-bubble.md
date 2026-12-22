# 我的洞府 · 灵药园记录气泡（A 组）

本轮属于 A 组第六十一批：`cavePlot/logs` 成功且当前页有记录页迁移到 `buildBubble`（空记录/失败/异常分支保留原样）。

## 已改造

- `src/response/cavePlot/render.ts` 的 `sendCavePlotLogPage`（由 `src/response/cavePlot/logs/res.ts` 调用，title `我的洞府 · 灵药园`）：
  - `logs.length === 0`：保留原 `FormatGui` + `appendCaveQueryAdvice(md,'cave.logs','当前页没有灵田记录')` + 旧 header/footer/nav，行为不变。
  - 有记录：原每条 `md.addBlockquote(Format.createMarkdown().addText(`${log}`))` 改为 `buildBubble`：
    - `title` 沿用 options.title、`isPrivate`、`bid: targetBid`（`String(bid)` 归一化原逻辑）、`header: herbalGardenTabs('records')`；
    - `sections = logs.map(log => ({ lines: [String(log)] }))`；
    - `footer` 沿用 `[[MANAGEMENT_BUTTON], [{ label:'我的灵田', command:'/灵田' }]]`；
    - `nav` 沿用 `totalPages>1 ? { current: page, total: totalPages, count: total, command: '/灵田记录 {page}' } : undefined`。
  - 未改：`getCommandArgument` 等价 page 解析、`cave.logs` 参数 `{ page }`、`parseBackendCaveLogs` 校验、`failure = adviceRenderer(...withBusinessRecovery('cave.logs',{title: reply.title || '洞府记录'}))`、catch 的 `获取洞府记录失败，请稍后重试。`、logger。新增 `buildBubble` 导入。

## 测试更新

- `test/cave-logs-presentation.test.mjs` 成功非空记录行的 `assert.deepEqual(actual, expected)` 改为 `bubbleSemantics(actual)` 与 `bubbleSemantics(expected)` 深度比较（空记录行仍原 strict 比较，失败行原语义比较不变）。

## 验证

- `--filter=cave-logs-presentation`（含 Go 夹具 37 行 / 36 old）：改动前 HEAD 基线 **1/3**，改后同 **1/3** 同失败集合；既有失败 `ready/灵田记录 p1` 是夹具旧标题 `洞府记录` 与现源 title `我的洞府 · 灵药园` 的漂移（基线已有），另一个 `cave log service failures …` 同样为基线既有。本批未修无关旧漂移。
- 另取完整通过 `parseBackendCaveLogs` 的合成回执（`logs: ['最近浇灌：仙草×1','收割：灵稻×2'], page:1,total:2,totalPages:1` 等），在真实路由上比较改动前（b7c71c03）/改动后输出：`bubbleSemantics` **深度相等**（text 28/28，commands 9/9）。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/cave-logs-before-after/comparison.png`
- 1 组：我的洞府 · 灵药园记录（两条记录、header tabs、分页/管理/我的灵田/常驻底栏）。左右为同一合成有效回执改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮。

## 提交

- 功能提交见本轮 main 提交（范围：`src/response/cavePlot/render.ts`、`test/cave-logs-presentation.test.mjs` 断言、本记录）。
