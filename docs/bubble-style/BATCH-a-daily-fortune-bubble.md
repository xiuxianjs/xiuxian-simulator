# 每日机缘气泡（A 组）

本轮属于 A 组第八批：`dailyFortune` 入口迁移到 `buildBubble`，并修复该测试在 Windows 上既有的 seam 路径问题。

## 已改造

- `src/response/dailyFortune/view.ts`：`dailyFortuneContent`（手拼 blockquote 的 FormatMarkDown）改为 `dailyFortuneLines` 返回事实行数组，保留全部原文与口径：未领取故事、已领取「以下为当天结果，不会重复发奖」、`精力丹 ×N · 元力丹 ×N`、`灵石 ×N · 灵晶 ×N`、日期 + 明日北京时间零点可再来探寻（日期仍走 `formatGameDate`）。
- `src/response/dailyFortune/res.ts`：
  - 开启/关闭/异常提示用 `buildBubble`：标题 `每日机缘`，引用块放原文；开启时可以抽取时行内保留唯一 `抽取今日机缘` 按钮（`/每日机缘`），其余情况无按钮。
  - 抽取结果：标题 `每日机缘 · <品级>`，引用块放四行服务端事实；不再手写 blockquote。
  - 未改：`configureDailyFortune`、`dailyFortuneTarget`、`parseDailyFortune`、`daily-fortune.claim` 参数、主动抽取次数/群权限/master 限制、trackFeatureOutcome。

## 测试 seam 修复（不改业务断言）

- `test/daily-fortune-entry.test.mjs`：
  - seam 的 `messageHelper` stub 补齐 `addOptions`（`buildBubble` 的 section 动作需要）。
  - `./client|config` 的 importer 判断在 Windows 下因反斜杠永远不匹配，导致 master 开启/关闭两个用例在**改动前基线**就已失败（4 pass / 2 fail）。改为先把反斜杠归一为 `/` 再判断，既修复既有 Windows 失败，也让迁移后的回执可被真实捕获。
  - 既有 6 个业务断言未放宽：仅原生 master 可开关、按钮在引用块内且在开启时仅 1 个、关闭不发按钮、私聊不请求、抽取/重复/非法回执奖励与文案。

## 验证

- 改动前基线（b7c71c03 worktree）：`--filter=daily-fortune --offline` → 4/6（2 个 Windows seam 失败）。
- 改动后：同命令 → **6/6 通过**。
- `node node_modules/@typescript/native/bin/tsc --noEmit` 通过；`res.ts`、`view.ts` ESLint `--max-warnings=0` 与 Prettier 通过。
- 离线真实路由/消息节点测试与 stub seam，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/dailyfortune-before-after/comparison.png`
- 2 组：抽取结果、重复查看（已领取状态）。左右来自同一夹具下改动前/后的真实路由消息节点；同目录有 `capture.ts`、before/after JSON 与 `render.py`；蓝字为 `MD.button`，灰框为 `BT.group` 普通按钮（五常驻底栏）。

## 提交

- 功能提交见本轮 main 提交（范围：`src/response/dailyFortune/res.ts`、`src/response/dailyFortune/view.ts`、`test/daily-fortune-entry.test.mjs`、本记录）。
