# 查看灵田 / 灵田互动结果气泡（A 组）

本轮属于 A 组第一百零二批：`cavePlot/render.ts` 的共享 `sendVisitedCavePlotPage` 迁移到 `buildBubble`，同时覆盖调用该渲染器的 `cavePlot/social`（协作/偷药后返回他人灵田页）与 `cavePlot/visit`（查看灵田）成功路径。

## 已改造

- `src/response/cavePlot/render.ts` 的 `sendVisitedCavePlotPage(options)`：
  - `leadText`：含 `\n` 时作为引用块 lines（等价 `md.addBlockquote(section({lines:split}))`），否则 plain 文本；`treasureEffects` 每条 → `{lines:[notice.description, ...notice.benefits.map(b=>({bold:b}))]}`（等价 `appendTreasureEffects`）。
  - 主体 plain lines：`${overview.ownerName} · ${overview.relationLabel}`、`洞府灵气：${overview.auraText}`、`overview.stolenStatusText`。
  - `!canViewPlots`：`overview.summary` + `caveRecoveryTips('cave.visit','当前只显示访问概览')` 每条 `{lines:[\`${tip.label}：${tip.description}\`], actions:[{label: tip.command.replace(/^\//,''), command:tip.command}]}`（等价原 `appendCaveQueryAdvice`→`appendMiddlewareAdvice`）。
  - `canViewPlots`：按 `paginateCaveItems` 的可见地块逐块引用 `{lines:[\`【${plot.plotIndex}】${plot.title}\`, ...(plot.detail?[\`  ${plot.detail}\`]:[])], lineActions:[[...plot.actions → markdownButtonLabel/commandText]]}`（等价 `appendPlotBlock`：标题行后同行按钮、detail 前两个空格）；`overview.recentLogs[0]` 引用块 `  ${log}`；不可见为空时 plain `当前没有返回可查看的已开垦地块。` + `caveRecoveryTips('cave.visit','可见地块列表为空')` tips。
  - 保持 `pagination= paginateCaveItems(visiblePlots, options.page, \`/查看灵田 ${ownerUid} 页 {page}\`)`、`footerButtons = footer?.slice(0,3) ?? []`、`targetBid` 原转换；最终 `message.send(buildBubble({isPrivate,bid:targetBid,title,sections,nav:pagination.nav,footer:footerButtons}))`。
  - 移除只被旧 visited 使用的 `appendPlotBlock`（已改用 section lineActions）；其它 render 函数未改（`sendSelfCavePlotPage`/`sendPlantSeedPromptPage` 仍为旧实现，属于剩余 3 个入口）。
- **覆盖**：`cavePlot/social`、`cavePlot/visit` 成功路径共用此函数，因此本轮记为这两个入口已改造；失败 fallback/adviceRenderer 旧 `FormatGui` 等未改。
- 未改：`social` 与 `visit` 的 handler 请求/参数/`runRobotBusiness`/`sendCaveCommandFallback`/`targetSuggestionsBubble` 及 `FormatGui` 错误路径；`paginateCaveItems`、`cavePageForPlot`、排序/页参数、页脚切片等逻辑。

## 验证

- `--filter=cave-social-presentation`：改动前基线 **3/3 通过**，改后 **3/3 通过**（含 group/private pagination、access/guide、service failures、middleware delegate 等用例；未改该测试）。
- `--filter=cave-visit-presentation`：改动前基线 **0/1**、改后同 **0/1**，同一既有失败 `rows.length 97!==91`（Go 夹具输出与测试期望不一致，发生在业务断言前；未改/未新增失败，未把它当通过证据）。
- 同源 Go 夹具 `ROBOT_ALCHEMY_QUERY_RESPONSE` 两条成功回执：`/协作灵田 2 浇灌`（leadText+treasureEffects+visited overview）与 `/偷药 2`（visited overview），经真实路由改动前（b7c71c03）/改动后 `bubbleSemantics` **两组深度相等**：text 174/174、140/140；commands 11/11、8/8（`visit` 使用同一 `sendVisitedCavePlotPage`）。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/cave-visited-plot-before-after/comparison.png`
- 2 组：协作灵田 · 浇灌后的灵田页（lead/tresure notes、owner/relation/aura/stolen、visible 地块引用+同行操作按钮+详情、recentLog、footer），偷药 · 灵田页（对应灵田页文本与按钮）。左右为同一 Go 夹具响应改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮。

## 提交

- main：`f7b16105`（Optimize visited cave plot bubbles，已推送；覆盖 cavePlot/social、cavePlot/visit；本行记录为后续文档补充提交）。
