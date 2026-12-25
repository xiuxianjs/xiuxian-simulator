# 功法换词气泡（A 组）

本轮属于 A 组第七十八批：`skillBook/reroll` 的列表、换词预览、确认、取消四个成功分支迁移到 `buildBubble`（失败/异常分支保留原 `FormatGui` 与 `appendMiddlewareAdvice`）。

## 已改造

- `src/response/skillBook/reroll/res.ts`（`/换词 …`、`/确认换词 …`、`/取消换词`）成功：
  - **cancel**：`sections:[{lines:[result.success ? result.message : \`❌ ${result.message}\`]}]`，`title:'功法换词'`；
  - **confirm**：首行同一 success/`❌` 文案；`result.success && result.pending` 时追加 `功法：【skillBookName】【gradeName】【realmName】`、`已替换：sourceLabel -> targetLabel`；`footer: result.success ? [{label:'查看功法',command:\`/查看功法 ${skillBookId}\`}] : undefined`；
  - **list**：首块 `title:'换词'`，`lines = [\`功法：【name】【grade】【realm】\`, \`当前持有：换词符 ${ownedCount} 张\`, '选择词条消耗换词符×1 · 取消不返还', '可替换词条']`；每个 attr `{lines:[\`${label}：${currentText} / 上限 ${maxText}\`], actions:[{label: attr.label, command:\`/换词 ${skillBookId} ${attr.label}\`}]}`；无 attrs 时 `{plain:true,lines:['当前没有可选择的词条，请核对当前已学功法与激活词条。']}` + `skillRerollRecoveryTips('当前没有可替换的目标词条')`，否则 `ownedCount===0` 时 tips(`换词符不足`)；末尾 `{lines:['优先从未激活词条池抽取；没有可用未激活词条时才使用已激活词条池。']}`；
  - **preview**：`section.title='换词预览'`，`lines = [\`功法：【…】【…】【…】\`, '消耗：换词符×1（取消不返还）', '预览有效期60秒', \`替换词条：source -> target\`, \`目标池：${targetPool==='zero' ? '未激活词条池' : '已激活词条池'}\`, ...targetWasActive ? ['注意：目标词条当前已存在，确认后已激活词条数量会减少1条'] : [], \`替换前：…\`, \`替换后：…\`]`；`footer` 原顺序 `确认`（`/确认换词 ${skillBookId}`）、`取消`（`/取消换词`）。
  - tips 通用：`skillRerollRecoveryTips(...)` 每条 → `{lines:[tip.description], actions:[{label: tip.command.replace(/^\//,''), command: tip.command}]}`（等价原 `appendMiddlewareAdvice`）。
  - 未改：`mode` 分类与 `args`/`confirmMatch` 参数构造、`skill-books.reroll` 参数 `{mode,bookId,attrLabel}`、所有内联 decode 校验（row.mode/bookId、cancel/confirm/preview 解析）、失败回调的 `reply.quote`/`blocks`/行内按钮/换词符 tips 旧 md 排版、`failure = adviceRenderer(...)` 与 catch 的 `功法换词结果未获完整确认，请先核对功法、原预览和换词符。`；移除未用的 `FormatGui` 导入，保留 `Format`（失败回调仍用），新增 `buildBubble`。

## 验证

- `--filter=skill-reroll-recovery`（框架 101 用例）→ **101/101 通过**（覆盖 cancel/confirm/preview/list、零/激活目标、确认、取消、参数校验、恢复建议、结构化反馈等）。
- `--filter=skill-reroll-presentation`（Go 夹具 228 行）：改动前 HEAD 基线 **1/2**，改后同 **1/2** 同失败集合（既有 `expected advice count` 的 `withoutExpectedAdvice` 旧 `建议：` 前缀辅助断言，非本批引入）。
- 同源 Go 夹具列表 / 预览 / 确认 / 取消四条成功回执改动前（b7c71c03）/改动后真实路由 `bubbleSemantics`：**四组全部深度相等**（text 109/109、109/109、51/51、28/28；commands 6/6、7/7、6/6、5/5）。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/skillbook-reroll-before-after/comparison.png`
- 4 组：换词 · 列表（可替换词条按钮、持有换词符提示）、换词 · 预览（目标池/替换前后对比、确认/取消）、换词 · 确认（成功消息 + 功法/已替换 + 查看功法）、换词 · 取消（成功消息）。左右为同一 Go 夹具响应改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮。

## 提交

- main：`49b93f37`（Optimize skill book reroll bubbles，已推送；本行记录为后续文档补充提交）。
