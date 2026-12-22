# 人气点赞成功气泡（A 组）

本轮属于 A 组第六十四批：`leaderboard/popularity/like` 的**成功点赞**结果迁移到 `buildBubble`（参数不完整/失败/异常/ignored 分支保持原样）。

## 已改造

- `src/response/leaderboard/popularity/like/res.ts`（`/点赞人气 <目标> <boardType>`）成功：
  - 原 `FormatGui` 手写 md（`md.addText(displayMsg)`、`当前人气：${currentPopularity ?? 0}`、`今日剩余点赞：${remainingLikes ?? 0}次` + `appendMiddlewareAdvice(md, popularitySuccessTips(remainingLikes))`）改为 `buildBubble`（`title:'人气点赞'`，`isPrivate: e.isPrivate ?? false`，`bid`）：
    - 主事实块 `lines = [result.data.message, 当前人气：…, 今日剩余点赞：…次]`；
    - `popularitySuccessTips(remainingLikes)` 每条 → `{ lines:[tip.description], actions:[{ label: tip.command.replace(/^\//,''), command: tip.command }] }`（与原 `appendMiddlewareAdvice` 的 `createQuoteMarkdown([description],[{label:去斜杠command,command}])` 语义一致，显式保留原文）；
    - `header` 沿用 `[{label:'人气榜',command:'/人气排行榜'}]`，`boardLabel` 存在时追加 `{label:\`${boardLabel} \`,command:\`/${boardLabel}\`}`。
  - 未改：指令正则 `^(?:!|！|\/|#|＃)?点赞人气\s+(\S+)\s+([A-Za-z]+)$`、`resolveRobotTargetFromArg`、`popularity.like` 参数 `{target, boardType}`、`parseRobotPopularityLike`、参数不完整提示 `请从榜单选择要点赞的道友。` + `popularityRecoveryTips`、失败回调 `FormatGui` + `rankingFeedbackMarkdown(reply)` + `reply.buttons`、catch 的 `点赞结果未获完整确认，请先核对当前状态。`、`outcome==='ignored'` 的 `未能定位可点赞的道友，请从当前榜单选择目标。`。

## 测试更新

- `test/other-leaderboards-presentation.test.mjs`：成功点赞行的整节点 `deepEqual(actual, old)` 改为 `bubbleSemantics(actual)` vs `bubbleSemantics(old)` 比较；其它榜单的 presentation 断言、非成功/ignored 的 strict 比较均保留；顶部新增 `bubbleSemantics` 导入。该测试文件（改动前 HEAD 同样）在 esbuild 构建旧视图时因 `leaderboard/view.ts` 不再导出 `rankingFooter` 而无法加载（非本批原因），因此只做了 `node --check` 语法检查与逻辑审查，未把它当通过证据。

## 验证

- `--filter=popularity-like-recovery`（框架，含 HTTP/feedback/malformed/ignored 等 98 用例）→ **98/98 通过**；`--filter=expose-popularity-like` → **2/2 通过**。两条命令都在迁移后运行并通过。
- 同源解析器可直接接受的合成成功回执（`outcome:'liked', message:'已为道友点赞成功', remainingLikes:3, currentPopularity:15, boardType:'battle', boardLabel:'战力榜'`）在改动前（b7c71c03）/改动后真实路由输出 `bubbleSemantics` **深度相等**（text 96/96，commands 8/8，含建议条「返回排行榜」按钮）。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过；测试文件 `node --check` 通过。
- 离线真实路由/消息节点测试，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/popularity-like-before-after/comparison.png`
- 1 组：人气点赞成功（message、当前人气、今日剩余点赞、成功建议条 + 返回排行榜按钮、header 人气榜/战力榜）。左右为同一合成回执改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮。

## 提交

- 功能提交见本轮 main 提交（范围：`src/response/leaderboard/popularity/like/res.ts`、`test/other-leaderboards-presentation.test.mjs` 断言、本记录）。
