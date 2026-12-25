# 神魂温养气泡（A 组）

本轮属于 A 组第五十批：`soulPath/nurture` 的成功回执迁移到 `buildBubble`（失败/异常分支保留 `sendMiddlewareReply`）。

## 已改造

- `src/response/soulPath/nurture/res.ts`（`/神魂温养 <方向>`）成功：
  - 原 `sendSoulGui(e,'神魂温养',md,footer)` 的 hand-built md 改为 `buildBubble`（`title:'神魂温养'`，`isPrivate: e.isPrivate ?? e.name?.startsWith('private.') ?? false`，`bid:e.UserId`）：
    - 主事实块：`${directionName} · ${tierName}`、`稳定 before → after`、`感悟 +N · 熟练 +N`，可选 `额外收获：name×n、…`；
    - 进度块：`data.dailyNurtureProgressText`；`rerollable` 时追加 `可免费重选；请保留本次额外材料。`；
    - `reachedBaseLimit`（`dailyNurtureCount >= dailyNurtureLimit`）时 `soulPathRecoveryTips('soul-path.nurture','基础次数已用尽')` 的每条 `description` 转事实块 + 行内按钮（label 仍为 command 去前导 `/`，command 原样），与原 `appendMiddlewareAdvice`/`createQuoteMarkdown` 语义一致。
  - 页脚保持原条件/顺序：`神魂面板`（`/元婴神魂`）、`rerollable` 时 `重选`（`/神魂重选`）、`reachedBaseLimit` 时 `材料与次数规则`（`/神魂材料来源`）否则 `navigation.slice(1)`（`/神魂温养 定魂|养魄|悟道|出窍`）。
  - 未改：`getCommandArgument` 与 `/神魂温养 方向` 参数 `{ input }`、`parseSoulNurture` 与 daily 次数正整数校验、`adviceRenderer` + `withBusinessRecovery('soul-path.nurture', …)` + `sendMiddlewareReply(...,'footer')` 失败/异常路径、catch 的 `神魂温养结果未获完整确认，请先核对当前次数、材料与原回执。`、logger；移除不再使用的 `appendMiddlewareAdvice`/`sendSoulGui`/`Format` 导入并修掉 arrow-linebreak lint。

## 验证

- `--filter=soul-nurture-presentation`（含 Go 夹具 104 行）：改动前 HEAD 基线 **1/3**（既有失败：`expected advice count` 辅助断言 + `real domain random-tier receipts…`），改后同 **1/3**、同失败集合。
- 对比图同源 Go `TestRobotBusinessSoulNurture` 的两条成功回执（含一条达到基础次数上限带 advice/材料规则按钮）：改动前（b7c71c03）/改动后真实路由输出 `bubbleSemantics` **深度相等**（text 162/162、163/163；commands 7/7 均一致）。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/soul-nurture-before-after/comparison.png`
- 2 组：神魂温养成功（普通 / 基础次数用尽 + 建议）。左右为同一 Go 夹具响应改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮（五常驻底栏）。

## 提交

- main：`9d72890c`（Optimize soul path nurture bubble，已推送；本行记录为后续文档补充提交）。
