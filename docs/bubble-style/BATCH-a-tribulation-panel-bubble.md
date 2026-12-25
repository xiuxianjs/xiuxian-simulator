# 我的渡劫面板气泡（A 组）

本轮属于 A 组第六十三批：`tribulation` 的通用面板渲染器 `renderTribulationPanel` 迁移到 `buildBubble`，覆盖 `/我的渡劫`、`/渡劫开劫`、`/心魔回答` 等入口的成功/确认/状态面板。

## 已改造

- `src/response/tribulation/render.ts`（19 行）：
  - 原 `Format.createMarkdown()` + 每个 `section` 的 `md.addBlockquote(createQuoteMarkdown(section.lines, section.buttons))` + `FormatGui({...params,title,header,nav,footer})` 改为 `buildBubble`：
    - `sections = panel.sections.map(section => ({ lines: section.lines, actions: section.buttons }))`（`lines` 仍事实行，`buttons` 作为对象级行内按钮放在同一引用块末尾，和 `createQuoteMarkdown` 的 `addOptions` 文本顺序一致）；
    - 无 sections 且 `panel.emptyText` 时 `[{ plain: true, lines: [panel.emptyText ?? ''] }]`（原 `content.addText(panel.emptyText)` 的普通段落）；
    - `title/header/nav/footer` 原样透传，`isPrivate/bid` 参数不变。
  - 移除未用的 `Format`、`createQuoteMarkdown`、`FormatGui` 导入，改为 `buildBubble` + `BubbleSection` 类型导入。
- `src/response/tribulation/res.ts` 未改：`loadFinalBusiness`、`runTribulationCommand` 的 overview/open/confirm/receipt/start/answerHeartDemon/evade/participate/disrupt 数据解码与确认凭据处理、`referenceCommand` 正职/重试原确认逻辑、`confirmationReference` 注入、错误/异常兜底面板全部原样。

## 验证

- `--filter=tribulation`（74 用例，框架 + 各布局/recovery）改动前 HEAD 基线 **73/74**，改后同 **73/74**、同失败集合（既有 `公开详情按本人身份展示操作与因果提示：false`：正则 `/实际到账受资格与存储上限限制/` 未匹配输入，与本批无关）。
- 同源夹具（`tribulation-panel-layout.test.ts` 的 `tribulationPreparation` 准备面板：5 个引用块 + 评级按钮 + 页眉/页脚）改动前（b7c71c03）/改动后真实路由输出 `bubbleSemantics` **深度相等**（text 190/190，commands 11/11）。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/tribulation-panel-before-after/comparison.png`
- 1 组：我的渡劫 · 渡劫准备（5 个卡片：状态/累计成功、开劫材料、3 个渡劫评级行内按钮；页眉筛选/页脚导航/常驻底栏）。左右为同一夹具改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮。

## 提交

- main：`3e70cc95`（Optimize tribulation panel bubbles，已推送；本行记录为后续文档补充提交）。
