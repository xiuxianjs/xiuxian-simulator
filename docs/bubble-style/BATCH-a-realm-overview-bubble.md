# 我的境界气泡（A 组）

本轮属于 A 组第二十六批：`realms/myRealm` 成功页迁移到 `buildBubble`（失败/中间件分支保留原样）。

## 已改造

- `src/response/realms/myRealm/res.ts`（`/我的境界`）成功路径：
  - 新标题 `我的境界`；服务端 `sections` 每段一个引用块：有 `title` 时作对象行（`**标题**`），`lines` 作事实行（`createQuoteMarkdown` 旧手写块被替代）。
  - 原页脚按钮按条件原顺序保留：`突破`、`晋级`、`我的劫云`、`劫云榜`、`道途`（`canUseSoulPath`）、`我的主页`；`checkEncounterAfterPanel(e, 'realm', message, message.send(...))` 调用形状不变。
  - 失败回调、catch 的旧 `FormatGui` 文本气泡与 `logger.error` 保持原样；`realm.overview` 参数 `{}`、`parseRobotRealmOverview` 校验未改。
- 为兼容旧快照测试的 esbuild seam（`./client` 仅导出 `requestBackend/writeContext`），`buildBubble` 从 `@src/response/presentation/bubble` 直接导入、`BubbleSection` 类型从 `sections` 导入，避免拉入聚合出口的额外依赖。

## 测试更新与既有问题

- `test/realm-overview-presentation.test.mjs`（Go 夹具）：成功行原为整节点 `deepEqual(actual, old)`，改为：旧/新 `bubbleSemantics` 的 `commands` 必须一致；每个 `section.title` 与每条 `section.lines` 归一化空白后必须出现在新文本中。概率行原来 `deepEqual(sent.nodes, old)` 改为保留既有的逐条 line 包含断言并新增 `筑基概率` 标题出现断言。
- 该旧测试在改动前 worktree 运行同样 **构建失败**（`src/api/bot/identity.ts / middleware-entry.ts / robot-business.ts ERROR: No matching export in "seam:client" for import "BackendAPIError" / "writeContext"`），属既有 seam 漂移，无法作为验证依据。
- 可运行的框架测试：`--filter=realm-recovery --offline` → **10/10 通过**；`--filter=realm-unlocked --offline` → **12/12 通过**。
- `node node_modules/@typescript/native/bin/tsc --noEmit` 通过；`myRealm/res.ts` ESLint `--max-warnings=0` 与 Prettier 通过。

## 对比图

- `D:/data/alemone/bubble-style-mockups/realm-overview-before-after/comparison.png`
- 1 组：我的境界（当前境界/下一境界两段，含突破、道途等页脚按钮）。左右为同一夹具改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.ts`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮（五常驻底栏）。

## 提交

- 功能提交见本轮 main 提交（范围：`src/response/realms/myRealm/res.ts`、`test/realm-overview-presentation.test.mjs`、本记录）。
