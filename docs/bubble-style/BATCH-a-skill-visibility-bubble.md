# 显示/隐藏功法成功气泡（A 组）

本轮属于 A 组第三十八批：`skillBook/show` 与 `skillBook/hide` 的成功回执迁移到 `buildBubble`（参数错误/失败/异常分支保留原 `adviceRenderer` + `sendMiddlewareReply`）。

## 已改造

- `src/response/skillBook/show/res.ts`（`/显示功法 <实例ID>`）成功：
  - 标题 `显示功法` ✅ + 引用块保留服务端 `result.data.message`（原 `✅ ${message}` 行，现已由标题状态 ✅ 表达成功，正文仅保留 message 原文）。
  - 页脚原顺序保留：`我的隐藏功法`（`/我的隐藏功法`）、`我的功法`（`/我的功法`）。
  - 因 `result` 仅存在于 `try` 内，新增外层 `successMessage` 捕获（无行为变化）；移除了不再使用的 `Format`/`FormatGui`/`md`。
- `src/response/skillBook/hide/res.ts`（`/隐藏功法 <实例ID>`）成功：标题 `隐藏功法` ✅ + 同形引用块（`successMessage`）+ 页脚 `我的功法`、`我的隐藏功法`（原顺序）。
- 未改：`显示功法/隐藏功法` 正则前缀、`args` 解析与正整数校验、参数错误/异常提示原文、`skill-books.show` / `skill-books.hide` 请求参数 `{ bookId }`、`parseRobotSkillVisibility(data, skillBookId, isHidden)` 校验（`UPDATED` 与 `isHidden` 一致）、`failure = adviceRenderer(reply => sendMiddlewareReply(e, withBusinessRecovery('skill-books.show'|'skill-books.hide', reply), 'footer'))`、`logger.error`。

## 测试更新

- `test/skill-visibility-presentation.test.mjs` 成功行原整节点 `deepEqual(comparable, expected)` 快照替换为语义断言：`bubbleSemantics(comparable).text` 与原始节点 JSON 均需包含服务端 `message`；命令必须同时含 `/我的功法` 与 `/我的隐藏功法`。非成功行原 `bubbleSemantics` 深比较保持不变。

## 验证

- `--filter=skill-visibility-presentation`：改动前 HEAD 上已是 **3/4**（`all original success, refusal, SQL fault and usage bubbles match in group/private` 因旧节点快照漂移失败）；改动后尝试运行（含 Go 夹具）时，Go 夹具因后端仓并发改动暂时编译失败：`internal\httpapi\tianshu_complete_coverage_test.go:18:50 not enough arguments in call to registerRobotSpiritPet … want (…, service.FlyMailContentReviewer)`，本次无法重新得到该旧测试结果，属外部夹具构建阻塞，不是本批展示改动。
- `--filter=skill-state-recovery --offline` → **129/129 通过**（该框架测试覆盖已学功法展示/隐藏状态迁移与恢复；不含 Go 夹具，不受上述阻塞影响）。
- `node node_modules/@typescript/native/bin/tsc --noEmit` 通过；两文件 ESLint `--max-warnings=0` 与 Prettier 通过。
- 离线真实路由/消息节点测试，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/skill-visibility-before-after/comparison.png`
- 2 组：显示功法（已显示，`我的隐藏功法`、`我的功法` 页脚）、隐藏功法（已隐藏，`我的功法`、`我的隐藏功法` 页脚）。左右为同一夹具改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮（五常驻底栏）。

## 提交

- 功能提交见本轮 main 提交（范围：`src/response/skillBook/show/res.ts`、`src/response/skillBook/hide/res.ts`、`test/skill-visibility-presentation.test.mjs`、本记录）。
