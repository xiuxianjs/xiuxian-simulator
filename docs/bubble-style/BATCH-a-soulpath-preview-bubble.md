# 神魂预览确认气泡（A 组）

本轮属于 A 组第四十九批：`soulPath/preview.ts` 的共用预览成功页迁移到 `buildBubble`，覆盖四个入口 `soulPath/advance`（`/道途突破`）、`soulPath/choose`（`/选择道途`）、`soulPath/reroll`（`/神魂重选`）、`soulPath/switch`（`/切换道途`）。失败/参数错误/异常分支保留原 `adviceRenderer` + `sendMiddlewareReply`。

## 已改造

- `src/response/soulPath/preview.ts` 的 `sendPreview(result)`（四个 createSoulPreviewHandler 共用）：
  - 原 `FormatGui` 的 `md` 拼装（首行 `md.addBold(line)`+newline，其余行每条 `addSoulQuote`，末尾 `尚未执行 · 确认后生效`）改为 `buildBubble`：`title: \`${command}·确认\``（同原 `sendSoulGui` 标题）、`isPrivate` 同原 `sendSoulGui` 取值、`bid: e.UserId`；`section 1.title = result.message 第一行`，`section 1.lines = 其余行`；`section 2.lines = ['尚未执行 · 确认后生效']`。
  - 页脚双层保持原样：第一行 `确认执行`（`/确认神魂 choose:${token}` 或结果 token）、第二行 `材料来源`（`/神魂材料来源`）+ `返回道途`（`/元婴道途`）。
  - 未改：`getCommandArgument` 输入、`soul-path.${action}-preview` 请求 `{ input }`、`choose` 用 `parseSoulChoosePreview` / 其余用 `parseSoulActionPreview`、confirmation token 格式与 message 非空校验、advance/reroll 参数错误 `参数错误：/${command} 不附道途名…`、`failure = adviceRenderer(reply => sendMiddlewareReply(e, withBusinessRecovery('soul-path.${action}-preview', withoutSoulConfirmationActions({ ...reply, title: reply.title || '${command}·确认' })), 'footer'))`、catch 的 `神魂操作预览未获完整确认，请先核对当前状态与原反馈。`、logger。
  - 原 `Format`/`addSoulQuote`/`sendSoulGui` 导入移除；`createSoulPreviewHandler` 改为块体保持返回 `onResponse(selects, …)`，`adviceRenderer` 回调改为块体（满足 ESLint `implicit-arrow-linebreak`）。

## 验证

- `--filter=soul-preview-presentation`（含 Go 夹具 216 行）：改动前 HEAD 基线 **1/2**（既有失败 `one explicit receipt note`，辅助函数 `withoutSoulReceiptNote` 期望 1 得 0），改后同 1/2 同失败。
- 因测试既有漂移，取同源 Go `TestRobotBusinessSoulPreview` 的三条不同成功预览（choose/advance 等）在改动前（b7c71c03）/改动后真实路由输出上计算 `bubbleSemantics`：**三组全部深度相等**（text 86/86、89/89、76/76）。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/soul-preview-before-after/comparison.png`
- 3 组：神魂预览（三种不同 `result.message`，含首行主题、后续事实行、`尚未执行 · 确认后生效` 提醒、确认执行与返回入口页脚）。左右为同一 Go 夹具响应改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮（五常驻底栏）。

## 提交

- main：`f2811888`（Optimize soul path preview confirmation bubbles，已推送；覆盖 advance/choose/reroll/switch 四个入口；本行记录为后续文档补充提交）。
