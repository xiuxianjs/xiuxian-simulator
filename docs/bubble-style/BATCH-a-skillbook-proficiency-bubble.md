# 参悟功法结果气泡（A 组）

本轮属于 A 组第七十五批：`skillBook/proficiency` 的成功参悟结果迁移到 `buildBubble`（参数错误/失败/异常分支保留原 `sendMiddlewareReply`）。

## 已改造

- `src/response/skillBook/proficiency/res.ts`（`/参悟 <功法ID|名称> <正整数|全部|所有>`）成功 `OK`：
  - 原 `Format.createMarkdown()` 手写 md 改为 `buildBubble`（`isPrivate` 原值、`bid`、`title:''`）：
    - `lines = ['✅ 参悟完成', \`【${skillBookName}】\`, \`熟练度: ${oldProficiency}% → ${newProficiency}%\`, \`成功 ${successCount} 次 / 失败 ${failCount} 次\`, ...(pityTriggered ? ['🎯 本次触发过保底成功'] : []), \`消耗熟练点: ${consumedPoints}\`, \`剩余熟练点: ${remainingPoints}\`]`；
    - `(newProficiency ?? 0) >= 100 || (remainingPoints ?? 0) === 0` 时取 `withBusinessRecovery('skill-books.proficiency', {title:'',heading:'',text: 熟练度已达圆满 / 当前熟练点不足, buttons:[], advice:[]}).advice`，每条 tip → `{lines:[tip.description], actions:[{label: tip.command.replace(/^\//,''), command: tip.command}]}`（等价原 `appendMiddlewareAdvice`）；
    - `(remainingPoints ?? 0) > 0 && (newProficiency ?? 0) < 100` 时 footer 为 `继续参悟`（`/参悟 ${identifier} 1`）、`全部参悟`（`/参悟 ${identifier} 全部`），否则 `footer: undefined`（原两分支的 `FormatGui` 发送统一为一次 `buildBubble`）。
  - 未改：`extractArgs` 与熟练点数正整数/全部/所有校验、`skill-books.proficiency` 参数 `{tokens:args}`、内联 decode 校验（outcome==='ok'、各计数非负安全整数、consumed>=1、success+fail===consumed、old<=new<=100、new-old===success）、`failure = adviceRenderer(reply => sendMiddlewareReply(e, withBusinessRecovery('skill-books.proficiency', reply), 'footer'))`、`.catch` 的 `参悟结果未获完整确认，请先核对当前熟练度、熟练点与原回执。`、外层 catch 同文案；移除未用的 `appendMiddlewareAdvice`/`FormatGui`/`Format` 导入，新增 `buildBubble`。

## 验证

- `--filter=skill-proficiency-presentation`（含 Go 夹具 224 行）：改动前 HEAD 基线 **1/2**，改后同 **1/2** 同失败集合（既有 `expected advice count` 的 `withoutExpectedAdvice` 辅助函数仍按旧 `建议：` 前缀布局检测，基线已有；非本批引入，未修无关旧辅助）。
- 同源 Go 夹具 `ready` / `pity` 两条成功回执 + 一条满足解码校验的「已圆满」成功回执（`newProficiency=100`，触发 advice）改动前（b7c71c03）/改动后真实路由输出 `bubbleSemantics`：**三组深度相等**（text 126/126、126/126、120/120；commands 6/6）。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/skillbook-proficiency-before-after/comparison.png`
- 3 组：参悟 · 普通（✅ 参悟完成/功法名/熟练度变化/成功失败/消耗与剩余 + 继续参悟/全部参悟）、参悟 · 保底（含 🎯 本次触发过保底成功）、参悟 · 已圆满（含建议恢复条）。左右为同一夹具响应改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮。

## 提交

- main：`4667e751`（Optimize skill book proficiency bubble，已推送；本行记录为后续文档补充提交）。
