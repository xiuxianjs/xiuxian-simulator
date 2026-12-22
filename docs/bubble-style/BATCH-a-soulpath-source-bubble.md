# 神魂材料来源气泡（A 组）

本轮属于 A 组第四十八批：`soulPath/source` 的成功展示页迁移到 `buildBubble`（失败/异常分支保留 `sendMiddlewareReply`）。

## 已改造

- `src/response/soulPath/source/res.ts`（`/神魂材料来源`）成功：
  - 原 `FormatGui` 的 `md.addBold('持有材料')…` 手写复用块改为 `buildBubble`（`title: '神魂材料来源'`，`isPrivate` 沿用 `e.isPrivate ?? e.name?.startsWith('private.') ?? false`，`bid: e.UserId`）：
    - `持有材料` 对象块：`section.title` + `lines: [materials.map(name×quantity).join(' · ')]`；
    - `获取途径` 块：`lines: panel.materialSourceLines`（原每条 `addSoulQuote`）；
    - `温养规则` 块：`lines: panel.nurtureRuleLines`（原 slice(0,-1) + `addSoulQuote` 末尾的空行与引用块；文本顺序不变）。
  - 页脚原顺序保留：`元婴神魂`（`/元婴神魂`）、`元婴道途`（`/元婴道途`）、`万宝楼`（`/商店 万宝楼`）、`神奇商店`（`/商店 神奇`）、`材料背包`（`/储物袋 材料 道途材料`）。
  - 未改：`soul-path.state` 参数 `{}`、`parseSoulPathState` 校验、`adviceRenderer` + `withBusinessRecovery('soul-path.state', withoutSoulConfirmationActions({...reply,title:…}))` + `sendMiddlewareReply(...,'footer')` 失败路径、catch 的 `神魂查询结果未获完整确认，请核对当前状态，稍后重新查看；不据此判断道途或材料已消失。`、logger；移除不再使用的 `addSoulQuote`/`sendSoulGui`/`Format` 导入。

## 验证

- `--filter=soul-query --offline`（框架，无 Go 夹具）→ **80/80 通过**（含 `/神魂材料来源` 在私聊/群聊的 HTTP/feedback/structured/malformed/internal 各线、境界拒绝、`/我的信息` 等命令断言）；改动后通过。
- 对比图同源 fixture（`soul-query-recovery.test.ts` 的完整 `state.panel` 数据）在改动前（b7c71c03）/改动后真实路由输出上计算 `bubbleSemantics`：**深度相等**（text 45/45，commands 10/10）。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/soul-source-before-after/comparison.png`
- 1 组：神魂材料来源（持有材料/获取途径/温养规则三块 + 5 个页脚入口）。左右为同一 fixture 改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮（五常驻底栏）。

## 提交

- main：`a8a80cdd`（Optimize soul path source bubble，已推送；本行记录为后续文档补充提交）。
