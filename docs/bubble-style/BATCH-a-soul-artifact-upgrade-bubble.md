# 本命物升级成功气泡（A 组）

本轮属于 A 组第三十三批：`soulArtifact/upgrade` 的成功回执迁移到 `buildBubble`（失败/格式错误/异常分支保留原样）。

## 已改造

- `src/response/soulArtifact/upgrade/res.ts`（`/本命物升级 [次数]`）成功 `render(...)`：
  - 标题 `本命物升级` ✅；事实块保留 `response.data.message`，`compareLines.length>0` 时追加 `升级前后` 与全部 compareLines 原文（旧 `createQuoteMarkdown(compareLines.map(l => ' '+l))` 的首空格去掉，文本不变）。
  - 完成（`actualLevels >= 请求等级`）：动作块 `再升×1`（`/本命物升级`）、`再升×5`（`/本命物升级 5`）、`再升×36`（`/本命物升级 36`）、`我的本命物`（`/本命物信息`）。
  - 未完成：事实行 `本次未完成全部请求等级，请先核对本命物等级与筑灵石。` + 动作 `查看材料`（`/储物袋 材料 本命物材料`）、`我的本命物`（`/本命物信息`）。
  - 未改：`soul-artifacts.upgrade` 参数 `{ levels }`、`parseRobotSoulArtifactUpgrade` 校验、`renderFailure`（`adviceRenderer` + `withBusinessRecovery` + `sendMiddlewareReply(..., true)`，含 `/本命物信息` 补充按钮）、catch 的"结果未获完整确认"路径、格式错误提示。
  - 移除了迁移后不再使用的 `commandText`、`markdownButtonLabel`、`createQuoteMarkdown`、`FormatGui`、`Format` 导入。

## 验证

- `--filter=soul-upgrade-presentation`（含 Go 夹具）→ **2/2 通过**（235 行夹具覆盖 15 组状态×私有/群）：成功行 `bubbleSemantics` 校验 `message` 与全部 `compareLines` 出现在文本；完成时三条升级命令全集出现、未完成时三条升级命令均不出现且出现 `查看材料`、`本次未完成全部请求等级`；失败/中间件/参数错误/异常恢复分支继续通过。本测试原本即语义断言，**未修改测试**。
- `node node_modules/@typescript/native/bin/tsc --noEmit` 通过；改动文件 ESLint `--max-warnings=0` 与 Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/soul-upgrade-before-after/comparison.png`
- 2 组：本命物升级完成（升级前后对比 + 继续升级三档 + 我的本命物）、未达请求等级（提示 + 查看材料 + 我的本命物）。左右为同一 Go 夹具响应改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮（五常驻底栏）。

## 提交

- main：`973ec77e`（Optimize soul artifact upgrade bubble，已推送；本行记录为后续文档补充提交）。
