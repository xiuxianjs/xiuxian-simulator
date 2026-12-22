# 查看功法详情气泡（A 组）

本轮属于 A 组第七十九批：`skillBook/detail` 的成功功法详情迁移到 `buildBubble`；`formatSkillBookDetail` 从返回旧 md 改为返回 `BubbleSection`（失败/异常回调保持原 `FormatGui`）。

## 已改造

- `src/utils/skillBookHelper.ts`：`formatSkillBookDetail(skillBook, displayId, proficiencyPoints=0): BubbleSection`：
  - `lines` 按原顺序保留 `view.titleText`、`功法ID: N`、`类型: skillType`、`持有熟练点: N`、可选 `damageLine`、`statusLine`、`熟练度: proficiencyText`、`cooldownLine`、可选 `costLine`/`defenseIgnoreLine`/`triggerLine`、`【技能介绍】` + narrativeLines、`附带效果:` + effectLines 或 `effectNamesLine`、`【资源恢复固有效果】` + recoveryLines、`【属性加成】` + attributeLines 或 `暂无属性加成`；
  - `lineActions` 原位保留行内按钮：首行 `升级`（`/升级功法 displayId`）、`换词`（`/换词 displayId`）；`熟练度` 行的 `＋`（`/参悟 displayId 1`）、`全部`（`/参悟 displayId 全部`，仅 `canComprehend`）、`明悟丹`（`/服用 明悟丹 1`，仅 `canUseMingwudan`）；label 仍 `markdownButtonLabel(...)`，command 仍 `commandText(...)`。
  - 详情缺少 `detailDisplay` 时仍抛 `功法详情接口缺少展示投影`；移除未用的 `Format` 导入，加 `BubbleSection` 类型导入。
- `src/response/skillBook/detail/res.ts` 成功：
  - `sections = [formatSkillBookDetail(...)]`；`skillBook.recoveryEffects?.length` 时追加 `{ lines:['资源恢复固有效果', ...recoveryEffects.flatMap(effect => [recoveryEffectText(effect), effect.conditionText])] }`（等价原 `md.addBlockquote(recoveryEffectsMarkdown(...))` 的文本顺序，使用 `recoveryEffectText`）；
  - `footer` 原顺序/条件保留：`返回`（`/我的功法`）、`用符升级`（`/升级功法 id 节费`）、`升级`、`换词`、`visibilityAction !== 'NONE'` 时 `visibilityLabel`（`${visibilityCommands[action]} id`）、`canReset` 时 `重制`（`/重制功法 id`）；
  - `buildBubble({isPrivate, bid, title:'', sections, footer})`（`title` 原为 `''`）。
  - 未改：`args` 解析与 `skill-books.detail` 参数 `{ bookId: args[0] ?? null }`、`parseRobotSkillDetail` 校验、`response.handled`、失败回调 `adviceRenderer(async reply=>…)` 的旧 md（text/quote/blocks/advice/buttons）、`detailRecoveryTips('skill-books.detail','查询失败')` 的 catch 旧 `FormatGui`；移除未用的 `recoveryEffectsMarkdown` 导入，新增 `recoveryEffectText`/`buildBubble`。

## 验证

- `--filter=detail-recovery`（框架 58 用例，含 `skillBook/detail` 的参数错误/服务未配置/找不到/失败反馈等路径）→ **58/58 通过**。
- `--filter=skill-detail-presentation`：本次运行在 esbuild seam 生成阶段因 Windows 绝对路径拼入 JS 报 `Syntax error "i"`（未进入业务断言）；`growth-batch-selection.test.mjs` 独立运行因仓库缺少 `alchemy/autoCraft/res.ts` 入口无法加载（非本批）。均未改这些测试。
- 同源 Go 夹具（`TestRobotBusinessSkillDetail`）未使用/使用中两条成功回执（238 字文本、visibility/reset 不同按钮）改动前（b7c71c03）/改动后真实路由输出 `bubbleSemantics`：**两组深度相等**（text 238/238；commands 14/14、12/12，含升级/换词/参悟＋/全部/明悟丹行内按钮与页脚）。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/skillbook-detail-before-after/comparison.png`
- 2 组：查看功法 · 未使用（titleText + 升级/换词、功法ID/类型/熟练点/伤害行/状态、熟练度 + 参悟＋/全部/明悟丹、冷却/消耗/触发、技能介绍/附带效果/属性加成、页脚）、查看功法 · 使用中（不同状态按钮/页脚）。左右为同一 Go 夹具响应改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮。

## 提交

- 功能提交见本轮 main 提交（范围：`src/utils/skillBookHelper.ts`、`src/response/skillBook/detail/res.ts` + 本记录）。
