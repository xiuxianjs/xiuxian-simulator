# 物品详情气泡（A 组）

本轮属于 A 组第九十九批：`itemDetail` 成功详情、缺少参数、查询失败三个结果迁移到 `buildBubble`（`loadFinalBusiness` / `App` 分包逻辑与 `parseItemDetail` 校验保持）。

## 已改造

- `src/response/itemDetail/res.ts`：
  - 新增本地 `detailViewSections(facts)`（不修改测试 seam 替换的 `builders.ts` 导出）：`text` 汇聚为 `{plain:true, lines}`；`newline` 忽略（段内换行）；`quote` → `{lines:(block.text ?? '').split('\n')}`（等价 `addBlockquote(createQuoteMarkdown(...))`）；`source` → `{lines:[block.text ?? ''], ...(block.command ? {actions:[{label:'前往',command:block.command}]} : {})}`。
  - 成功：按原 if/else 顺序选 `detailViewSections(facts.item/equipment/profession_tool/skill_book)`；无匹配时 `sections=[{plain:true,lines:[match ? \`未找到${match[1]}模板（编号 ${match[2]}）\` : '未找到匹配结果','请检查名称是否正确']}, ...tipSections(detailRecoveryTips('items.detail','未找到模板'))]`；`matches.length>1` 时追加 `{plain:true,lines:['存在跨分类同名模板，可按分类查看：']}` 与每条 `{lines:[\`${labels[category]}：${entry.name}（模板编号 ${entry.id}），此处查询模板信息，不代表本人持有该实例\`], actions:[{label: \`物品详情 ${labels[category]} ${entry.id}\`, command:\`/物品详情 ${labels[category]} ${entry.id}\`}]}`。
  - NO_INPUT：`sections=[{plain:true,lines:['请输入物品名称'], actions:[{label: markdownButtonLabel('储物袋'),command:commandText('储物袋')}]}, ...tipSections(detailRecoveryTips('items.detail','缺少参数'))]`。
  - LOAD_FAILED：`sections=[{plain:true,lines:[result.data.message]}, ...tipSections(detailRecoveryTips('items.detail','查询失败'))]`。
  - `tipSections`：`{lines:[tip.description], actions:[{label: tip.command.replace(/^\//,''), command:tip.command}]}`（等价原 `appendMiddlewareAdvice`）。
  - 三处均 `message.send(buildBubble({isPrivate,bid,title:'物品详情',sections}))`。
  - 未改：`COMMAND_PREFIX`/raw 解析、`query` 构建、`loadFinalBusiness(e,next,'items.detail',query,parseItemDetail)`、`App({load:business.load,bid,uid,rawInput:raw})`、`result` code 判断逻辑；`parseItemDetail` 对 view kind/text/command 的校验未改。移除未用 `Format`/`FormatGui`/`appendMiddlewareAdvice` 及旧 builder import，新增 `buildBubble`/`BubbleSection`/`EncyclopediaDetailFacts` 类型导入。

## 测试更新

- `test/final-entries-business.test.mjs`：`item details use the UID resolved by the combined API for bubble construction` 改名为 `item details build bubbles from the combined API response`，删除已不适用的旧 builder `state.itemUid === 1` 断言（原断言只检查测试 seam 的旧 `buildItemDetail` 被调用）；仍断言 `state.itemUid` reset、`state.calls.length===1`、`state.legacy===0`、`state.sent.length===1`。

## 验证

- `--filter=detail-recovery` → **58/58 通过**。
- `--filter=final-entries-business` 改后（含测试更新）→ **8/8 通过**（含 `item details build bubbles from the combined API response` 的请求/legacy/输出断言）。
- 真实路由 `/物品详情 灵石`：使用 `parseItemDetail` 允许的合成回执（`view` 含 text/newline/quote/source，含 `前往坊市查看 /坊市`），改动前（b7c71c03）/改动后 `bubbleSemantics` **深度相等**：text 53/53，commands 6/6。说明：未找到可用的 Go item-detail 成功投影夹具，故采用按已接受 schema 构造的 view（非伪造通过结果，仅为真实路由的输入数据）。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier、`node --check` 测试文件通过。
- 离线真实路由/消息节点测试，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/item-detail-before-after/comparison.png`
- 1 组：物品详情 · 灵石（名称/品质 text、多行 quote 描述、获取方式 source 与 `前往` 按钮、说明 quote；含底栏）。左右为同一合成回执改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮。

## 提交

- 功能提交见本轮 main 提交（范围：`src/response/itemDetail/res.ts`、`test/final-entries-business.test.mjs` + 本记录）。
