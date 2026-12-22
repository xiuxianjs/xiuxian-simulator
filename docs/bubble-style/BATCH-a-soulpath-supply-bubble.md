# 神魂补给气泡（A 组）

本轮属于 A 组第四十七批：`soulPath/supply` 的成功结果与方向选择提示迁移到 `buildBubble`（参数错误/失败/异常分支保留 `sendMiddlewareReply`）。

## 已改造

- `src/response/soulPath/supply/res.ts`（`/神魂补给 [方向]`）：
  - 成功设置方向：`title` 仍为 `神魂补给`，引用块保留服务端 `result.data.message` 原文，页脚 `神魂面板`（`/元婴神魂`）不变；`isPrivate` 取值保持 `e.isPrivate ?? e.name?.startsWith('private.') ?? false`。
  - 无参数的提示页：`title='神魂补给'` + 引用块 `选择后续补给方向` + 原 6 个方向按钮（自动/定魂/养魄/悟道/出窍 → `/神魂补给 <方向>`，加 `神魂面板` → `/元婴神魂`）。
  - 未改：指令正则判断（`神魂补给` 无参数分支）、`getCommandArgument`、`soul-path.supply` 参数 `{ input }` 与方向数据校验、`adviceRenderer`/`withBusinessRecovery('soul-path.supply', …)`/`sendMiddlewareReply(…,'footer')` 失败分支、catch 的 `神魂补给设置结果未获完整确认，请先核对面板与原回执。`、logger；移除不再使用的 `sendSoulGui` 与 `Format` 导入。

## 测试更新

- `test/soul-supply-presentation.test.mjs` 成功数据行原本在 `replaceExpectedText(actual, data.message, '')` 后与旧输出做整节点 `deepEqual`；改为 `bubbleSemantics(comparable)` 与 `bubbleSemantics(expected)` 深度比较（仍先移除 message 文本，再比较其余事实/命令）。非成功行原 `bubbleSemantics` 比较与其它断言不变。

## 验证

- `--filter=soul-supply-presentation`（含 Go 夹具 81 行）：改动前 HEAD 基线 **0/2**，既有失败 `soul supply preserves original success, refusal and usage bubbles` 与 `soul supply middleware calls parent next…`（非本批引入）；改后同为 **0/2**、同一组失败。
- 因旧测试有既有漂移，另取同源 Go `TestRobotBusinessSoulSupply` 成功回执两条 + 本地 `/神魂补给` 方向选择页，在改动前（b7c71c03）/改动后真实路由输出上计算 `bubbleSemantics`：**三组全部深度相等**（text 47/47、47/47、13/13；commands 一致）。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/soul-supply-before-after/comparison.png`
- 3 组：神魂补给成功（两条不同 message）、`/神魂补给` 方向选择页（6 个按钮）。左右为同一夹具改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮（五常驻底栏）。

## 提交

- 功能提交见本轮 main 提交（范围：`src/response/soulPath/supply/res.ts`、`test/soul-supply-presentation.test.mjs`、本记录）。
