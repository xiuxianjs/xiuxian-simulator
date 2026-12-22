# 章节宝箱气泡（A 组）

本轮属于 A 组第六十七批：`storyline/claimChest` 的成功/失败结果页迁移到 `buildBubble`（handled 回调/异常分支保留原样）。

## 已改造

- `src/response/storyline/claimChest/res.ts`（`/领取宝箱 <章节> [宝箱序号]`）：
  - 成功（`result.data.success`）：`sections` 首页 `lines = [\`🎁 ${message}\`, ...claimedIndexes.map(idx => \`✅ 宝箱${idx} 已领取\`)]`；
  - 失败（`!success`）：`[{lines:[message]}, ...advice sections]`，advice 取 `withBusinessRecovery('storyline.chests-claim', {title:'',heading:'',text:result.data.message,buttons:[],advice:[]}).advice`，每条转 `{lines:[tip.description], actions:[{label: tip.command.replace(/^\//,''), command: tip.command}]}`（等价原 `appendMiddlewareAdvice`）；
  - `chests.length>0`：先 `{lines:[\`第${chapterNumber}章宝箱状态\`]}`，再逐宝箱：
    - claimed → `{lines:[\`🎁(${requiredStars}⭐)：灵晶×${reward} ✅\`]}`；
    - unlocked → 同文案 `🔓` + `actions:[{label:'领取', command:\`/领取宝箱 ${chapterNumber} ${chest.index}\`}]`（等价原 `addOptions` 行内按钮）；
    - locked → 同文案 `🔒`。
  - `buildBubble`：`title:\`第${chapterNumber}章宝箱\``、`isPrivate:e.isPrivate ?? false`、`bid`；`header` 原顺序 `返回`（`/查看主线 ${chapterNumber}`）、`副本`（`/副本列表`）。
  - 未改：`storyline.chests-claim` 参数 `{ input: e.MessageText }`、`parseStorylineChapterChestClaim` 校验与 ignored 处理、`response.handled` 的旧 `FormatGui` 回调（`reply.blocks`/`inlineButtons`/`reply.text`、`reply.buttons` header）、catch 的 `logger.error('领取宝箱失败:', _error)` 与 `❌ 领取宝箱失败，请稍后重试` / `返回`（`/副本列表`）旧 `FormatGui`；移除未使用的 `appendMiddlewareAdvice` 导入。

## 测试更新

- `test/storyline-chapter-chests-presentation.test.mjs` 的 `assert.deepEqual(actual, old)` 改为 `bubbleSemantics(actual)` vs `bubbleSemantics(old)` 深度比较（全量成功/失败/用法/异常行统一口径），顶部新增 `bubbleSemantics` 导入。

## 验证

- `--filter=storyline-chapter-chests-presentation`（含 Go 夹具 420 行：ready/partial/claimed/no-stars/no-chapters/query-fault/late-rollback/currency-rollback/no-service/muted，群聊+私聊）→ **2/2 通过**。
- 同源 Go 夹具两条不同 ready 成功回执改动前（b7c71c03）/改动后真实路由输出 `bubbleSemantics`：**两组深度相等**（text 102/102、135/135；commands 10/10、7/7，含解锁宝箱的 `/领取宝箱 N M` 行内按钮）。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/storyline-chapter-chests-before-after/comparison.png`
- 2 组：章节宝箱 ready 两种不同章节/宝箱状态（领取成功 + claimed/unlocked/locked 宝箱状态与行内领取按钮）。左右为同一 Go 夹具响应改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮。

## 提交

- 功能提交见本轮 main 提交（范围：`src/response/storyline/claimChest/res.ts`、`test/storyline-chapter-chests-presentation.test.mjs`、本记录）。
