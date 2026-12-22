# 副本 · 一键领取宝箱气泡（A 组）

本轮属于 A 组第六十六批：`storyline/claimAllChests` 的成功/失败结果页迁移到 `buildBubble`（handled 回调/异常分支保留原样）。

## 已改造

- `src/response/storyline/claimAllChests/res.ts`（`/一键领取宝箱`）：
  - 成功（`result.data.success`）：原 `resultMd` 手写 md 改为 `buildBubble`（`title:'副本 - 一键领取宝箱'`、`isPrivate:e.isPrivate ?? false`、`bid`）：
    - `sections[0].lines = [\`🎁 ${message}\`, ...details.map(detail => \`第${chapterNumber}章 ${chapterName}：宝箱×${claimed.length}，灵晶×${reward}\`)]`；
    - `header` 原顺序：`返回`（`/查看主线`）、`秘境`（`/查看秘境`）。
  - 失败（`!result.data.success`）：`[{lines:[message]}, ...advice sections]`，advice 取 `withBusinessRecovery('storyline.chests-claim-all', {title:'',heading:'',text:result.data.message,buttons:[],advice:[]}).advice`，每条 `{ lines:[tip.description], actions:[{ label: tip.command.replace(/^\//,''), command: tip.command }] }`（等价原 `appendMiddlewareAdvice` 的推荐行）。
  - 未改：`storyline.chests-claim-all` 参数 `{}`、`parseStorylineAllChestClaim` 校验、`response.handled` 回调旧 `FormatGui`（`reply.buttons` header + `reply.text`）、catch 的 `logger.error('一键领取宝箱失败:', _error)` 与 `❌ 领取失败，请稍后重试` 旧 `FormatGui`；移除未用的 `appendMiddlewareAdvice` 导入。

## 测试更新

- `test/storyline-all-chests-presentation.test.mjs` 中 `assert.deepEqual(actual, old)` 改为 `bubbleSemantics(actual)` 与 `bubbleSemantics(old)` 深度比较（成功/失败/用法/反馈行统一语义比较），顶部新增 `bubbleSemantics` 导入。

## 验证

- `--filter=storyline-all-chests-presentation`（含 Go 夹具 60 行，fixture 的 ready/partial/claimed/no-stars/no-chapters/query-fault/late-rollback/currency-rollback/no-service/muted 全量循环、群聊+私聊）→ **2/2 通过**（测试文件中的断言：成功 `🎁 领取…` 文案/明细、失败 message + `storyline.chests-claim-all` 建议命令/标题、参数 `{}`、原调用计数等全部通过）。
- 同源 Go 夹具成功多章与部分两条回执改动前（b7c71c03）/改动后真实路由输出 `bubbleSemantics`：**两组深度相等**（text 70/70、68/68；commands 6/6）。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/storyline-all-chests-before-after/comparison.png`
- 2 组：一键领取宝箱成功（多章：领取 8 个宝箱 + 两章明细/灵晶奖励；部分：2 章节明细）左右为同一 Go 夹具响应改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮。

## 提交

- 功能提交见本轮 main 提交（范围：`src/response/storyline/claimAllChests/res.ts`、`test/storyline-all-chests-presentation.test.mjs`、本记录）。
