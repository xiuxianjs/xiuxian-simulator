# 仙途晋级气泡（A 组）

本轮属于 A 组第十三批：`promotion/perform` 迁移到 `buildBubble`。

## 已改造

- `src/response/promotion/perform/res.ts`（`/晋级`）：
  - `CAP_REACHED`：`无法晋级` 标题 + `当前最高开放境界为「…」`、`更高境界尚未开放，请等待后续更新。`。
  - `SUCCESS`：标题 `晋级结果 ✅`；引用块保留 `晋级成功！`、服务端 `message`、渡劫名称与通过层数、`=== 新境界属性 ===` 与全部 8 项属性、`丹方领悟：…`（去 🎉）；`unlockedFeatures` 独立块 `本次解锁：`（每条 `· 名称`，有 `command` 的在同一块内渲染行内按钮）；`masterStageMessages` 独立块 `师门反馈：`。页脚保留 `我的境界`。
  - `FAILED`：`晋级结果 ❌`，保留 `晋级失败`、服务端失败原因、`requirementLines`、渡劫摘要与 `withBusinessRecovery('realm.promotion', …)` 的 advice 文案/按钮；页脚保留 `我的境界`。
  - `TRIBULATION` 仍直接 `renderTribulationPanel(...)`（未改）。
  - 未知/异常：`晋级结果 ❌` + 原 `晋级过程中发生未知错误，请稍后再试或联系运营。`
- 未改：`realm.promotion` 参数 `{}`、`loadFinalBusiness`/`App` 返回码、`trackPromotion` 埋点、`parsePromotionCommand` 校验与全部指令/门槛。

## 测试 helper 修正（不放宽业务断言）

- `test/framework/realm-unlocked-features.test.ts` 本地 `markdownButtons` 只递归 `Markdown` 节点，不递归 `MD.blockquote` 内的按钮；迁移后 `section.actions` 按钮位于引用块内（与其他 presentation 页面一致），因此把遍历条件改为「有数组 value 的节点均递归」。既有断言未改：解锁按钮 data 必须为 `/任务面板`，标签 `‹任务链›`，页脚 `/我的境界`；旧服务端无 command 时只显示名字、不产生按钮、不打印 Web 路由。

## 验证

- `--filter=realm-unlocked-features --offline` → **12/12 通过**；`--filter=business-recovery-loops --offline` → 30/30；`--filter=realm-recovery --offline` → 10/10；`--filter=body-training --offline` → 4/4。
- `node node_modules/@typescript/native/bin/tsc --noEmit` 通过；改动文件 `npx eslint … --max-warnings=0` 与 Prettier 通过。
- 离线真实路由/消息节点测试，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/promotion-perform-before-after/comparison.png`
- 2 组：晋级成功（含渡劫层数、新境界属性、丹方领悟、解锁入口、师门反馈）、条件不足失败。左右为同一夹具改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.ts`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮（五常驻底栏）。

## 提交

- 功能提交见本轮 main 提交（范围：`src/response/promotion/perform/res.ts`、`test/framework/realm-unlocked-features.test.ts`、本记录）。
