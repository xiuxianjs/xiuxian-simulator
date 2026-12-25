# 换下功法成功气泡（A 组）

本轮属于 A 组第四十批：`skillBook/unequip` 的成功回执迁移到 `buildBubble`（参数错误/失败/异常分支保留原因 `adviceRenderer` + `sendMiddlewareReply`）。

## 已改造

- `src/response/skillBook/unequip/res.ts`（`/换下战技`、`/换下被动技`、`/换下神通` 三个处理器共用 `createUnequipHandler`）成功：
  - 原 `FormatGui` 的 `md.addText(successMessage)` + `appendRecoveryChanges(md, recoveryChanges)` 改为 `buildBubble`：`title: ''`（与原空标题一致）、`section.lines = successMessage.split('\n')` 保留 `✅ 换下成功` / 空行 / `【${name}】` / `类型: ${skillType}` 原文；`recoveryChanges` 非空时追加第二 `section`（原即 `section({ lines })` 的 blockquote），文本逐行一致；`footer` 仍为 `查看我的功法`（`/我的功法`）。
  - 未改：三个 skillType 工厂与指令前缀解析、`extra` 参数错误提示、`skill-books.unequip` 参数 `{ skillType }`、`parseBackendSkillBookUnequip` 校验（`outcome==='unequipped'` 与技能类型一致）、`failure = adviceRenderer(reply => sendMiddlewareReply(e, withBusinessRecovery('skill-books.unequip', reply), 'footer'))`、catch 提示；移除迁移后未使用的 `appendRecoveryChanges`/`FormatGui`/`Format` 导入。

## 验证

- `--filter=skill-unequip-presentation`（含 Go 夹具 147 行）：改动前 HEAD 基线 **1/2**，既有失败 `skill unequip preserves original success, usage, refusal and repeat bubbles in group/private` 在非成功行的 `withoutExpectedAdvice` 报 `expected advice count 1`；改后同为 1/2 同失败。
- 为验证成功语义：临时把该用例循环过滤为 `branch==='business' && result.success` 运行 → **2/2 通过**（成功行对 `bubbleSemantics(actual)` 与旧输出做深度相等，全部匹配），随后恢复原过滤条件。
- 对比图同源夹具（Go `TestRobotBusinessSkillUnequip` 的两条不同成功回执）：改动前/后真实路由输出的 `bubbleSemantics` **深度相等**（text 长度 19/19、16/16）。
- `--filter=skill-state-recovery --offline` → **129/129 通过**；`tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/skill-unequip-before-after/comparison.png`
- 2 组：换下功法成功（含 `【…】` 名称/类型文本与可选 recoveryChanges 事实行，`查看我的功法` 页脚）。左右为同一 Go 夹具响应改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮（五常驻底栏）。

## 提交

- main：`bdb09ed3`（Optimize skill book unequip success bubble，已推送；本行记录为后续文档补充提交）。
