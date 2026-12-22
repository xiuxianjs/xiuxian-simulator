# 一键学习功法气泡（A 组）

本轮属于 A 组第九十七批：`skillBook/batchLearn` 的 PREVIEW 与 OK（成功/部分失败/跳过）结果迁移到 `buildBubble`；失败反馈 `sendMiddlewareReply` 与 `runRobotBusiness` 校验保持。

## 已改造

- `src/response/skillBook/batchLearn/res.ts`（`/一键学习功法`）：保留原 `mode`/candidate/results 校验、`learnList/successList/failList/skippedConflicts` 构建与 `result` 分发语义。
  - PREVIEW：`sections=[{lines:[{bold:'⚠️ 一键学习确认'}, `预计学习 N 本功法：`, ...learnList.map(•...), ...(skipped?[`⏭ 将跳过 N 本同技能功法`]:[]), '确认后学习所选范围内的功法', '确认时重新筛选 · 跳过已有同技能功法 · 取消不撤销已学结果']}]`；footer `[确认学习 /一键学习功法 确认, 取消 /取消一键学习功法, 核对已学功法 /我的功法]`。
  - OK：`lines` 按原条件：成功时 `{bold:\`✅ 成功学习 N 本功法\`}` + 逐条 `• 【name】skillType`；无成功时 `{bold: failList.length?'本次未成功学习功法':'没有新功法可学习'}`；`skippedConflicts.length>0` 时 `⏭ 跳过 N 本（已有同技能功法）：` + 按原 `skippedMap` 合并同名同类型并追加 ` ×N`；`failList.length>0` 时 `❌ 失败 N 本：` + 每条 `• 【name】reason`；`failList.length || skippedConflicts.length` 时 `skillInventoryRecoveryTips('skill-books.batch-learn', skippedConflicts.length ? '已有同技能功法，批量学习部分完成' : '批量学习存在失败结果')` 每条 → `{lines:[tip.description], actions:[{label: tip.command.replace(/^\//,''), command: tip.command}]}`（等价原 `appendMiddlewareAdvice`）。
  - 发送 `buildBubble({isPrivate,bid,title:'一键学习功法',sections,footer:[{label:'查看我的功法',command:'/我的功法'},{label:'储物袋',command:'/我的储物袋 功法'}]})`。
  - 未改：`rawText`/`isCancel`/`isConfirm`/`args` 参数解析与错误提示、`skill-books.batch-learn` `{mode: cancel|execute|preview}`、`parseRobotSkillBookBatchLearn` 校验、`feedback` adviceRenderer/withBusinessRecovery、catch 的 `一键学习功法结果未获完整确认，请先核对已学列表、秘籍背包与原回执。`；新增 `buildBubble`，移除未用 `Format`/`FormatGui`/`appendMiddlewareAdvice` 导入。

## 验证

- `--filter=batch-learn`（3 个框架测试文件，共 79 用例，含 Go 夹具）：改动前 HEAD 基线 pass **78** / fail **1**；改后同 pass **78** / fail **1**（同一既有 `batch learning preview, current selection, cancel and failures preserve original group/private bubbles` 的 preview 文案断言，测试未改，未把该失败当新回归或全绿证据）。
- 同源 Go 夹具 `ROBOT_SKILL_BATCH_LEARN` 三条成功回执（`first preview`、`first execute`、`mixed execute` 部分完成）经真实路由改动前（b7c71c03）/改动后 `bubbleSemantics` **深度相等**：text 84/84、29/29、191/191；commands 8/8、7/7、8/8。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/skill-batch-learn-before-after/comparison.png`
- 3 组：一键学习功法 · 预览（确认标题、预计学习列表、确认学习/取消/核对按钮）、一键学习功法 · 确认成功（成功学习 N 本、功法列表、查看我的功法/储物袋）、一键学习功法 · 部分完成（成功列表、跳过同名合并 ×N、失败列表、恢复建议 + 底栏）。左右为同一 Go 夹具响应改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮。

## 提交

- main：`85d145ab`（Optimize batch skill learning bubbles，已推送；本行记录为后续文档补充提交）。
