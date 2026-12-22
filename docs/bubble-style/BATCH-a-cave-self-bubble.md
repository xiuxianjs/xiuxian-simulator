# 洞府灵田 / 开垦灵田 / 播种灵种气泡（A 组）

本轮属于 A 组第一百零三批：`cavePlot/render.ts` 的共享 `sendSelfCavePlotPage` 与 `sendPlantSeedPromptPage` 迁移到 `buildBubble`，覆盖 `cavePlot/info`、`cavePlot/cultivate`、`cavePlot/plant`。A 组 147 个入口至此全部有最终归类。

## 已改造

- `src/response/cavePlot/render.ts`：
  - `buildSelfCavePlotContent` 由旧 md 构建改为 `SelfCavePlotContent`：返回 `{sections,nav,tendButtons,accelerateButtons,qqOperationButtons}`。
    - `stasisFormation` → plain lines `[{bold:name}, '生效中，remainingText']`；`leadText` 含 `\n` → 引用块 lines，否则 plain；`treasureEffects` → `{lines:[description,...benefits bold]}`；`advice` → `{lines:[tip.description], actions:[{label:tip.command去斜杠,command}]}`。
    - 统计行（可收获/待照料/空闲，若有）、`已开垦N块 · 当前可开垦N块（需备齐材料）`、宠物照看行；`constructionActions` → `{lines:[],actions:constructionActions}`（一键开垦/一键升级，条件原样）。
    - 地块：`detail` 仍去除 `\n升级至N阶需消耗…`；`{lines:['【index】title', detail], lineActions:[[], [...dailyActions（排除升级） + 详情]]}`（按原 `appendPlotBlock` 位置：按钮跟随 detail 行，详情命令 `我的灵田 地块 ${index}`）；空列表且无 leadText 时 `暂无灵田信息。`。
  - `sendSelfCavePlotPage` 三分支改 `buildBubble`：
    - 管理/选中：`showManagement || selectedPlotIndex!==undefined`。选中存在 → `{lines:['【index】title', detail], lineActions:[[], actions]}`；选中不存在 → `未找到这块灵田。` + `caveRecoveryTips('cave.view','未找到这块灵田')` 的 `{label：description}` tips；管理页 → `【药圃经营】阵法、访友与经营记录` + `阵法 /洞府阵法`、`访友 /附近灵田`、`RECORD_BUTTON /灵田记录`、`全部操作 /我的灵田 操作`。title `第N块灵田`/`药圃经营`，footer `返回灵田`（`cavePageForPlot` 命令条件原样）。
    - 操作页：`当前可开垦N块（需备齐材料）` + 可选 `cultivationCostText`；逐 plot `{lines:['【index】title', detail], lineActions:[[actions]]}`；空 → `暂无可用操作`。`nav` 仍 `paginateCaveItems(..., '/我的灵田 操作 页 {page}')`；footer 原 `[开垦所有?, 播种空田?, 返回灵田]` 与 tend/accelerate 行。
    - 默认灵田页：`buildBubble({title, header: herbalGardenTabs('plots'), sections, nav, footer:[[...tendButtons,...qqOperationButtons], accelerateButtons, [CAVE_HOME_BUTTON,CAVE_FORMATION_BUTTON,CAVE_VISIT_BUTTON]]})`。
  - `sendPlantSeedPromptPage` 改 `buildBubble`：`leadText` plain；`目标：${targetLabel}`（remainingPlots>1 追加 `' （剩余N块）'`，注意保留原节点语义空格）；有种子时逐项 `{lines:['seedName · 库存N颗 · H小时成熟'], lineActions:[[{label: markdownButtonLabel('播种'), command: commandText(`${commandPrefix} ${seedName}`)}]]}`，无种子 `暂无可播种的灵种`；`nav` 原 `paginateCaveItems(seedOptions, page, `${commandPrefix} 页 {page}`)`，footer 原空种子时 `[万宝楼 /商店 万宝楼, 储物袋 /储物袋]` + `返回灵田 /我的灵田 页 cavePageForPlot(...)`。
  - 未改：`cavePlot/info`/`cultivate`/`plant` 的 handler 请求/参数/校验/catch/失败 fallback、`sendCavePlotLogPage` 及 `sendLingzhiGuidePromptPage`/`sendProfessionAndCaveLockedPage` 旧函数、`paginateCaveItems`/`cavePageForPlot`、head tabs/按钮命令；仅移除旧 md 构建已不再使用的 `section`/`appendTreasureEffects`/`addOptions` import 与 `appendPlotBlock`。

## 验证

- `--filter=cave-view-presentation`（Go 夹具）：基线 pass **1** / fail **3**，改后同 **1/3**；
- `--filter=cave-cultivate-presentation`：基线 **2/3**，改后同 **2/3**；
- `--filter=cave-plant-presentation`：基线 **2/3**，改后同 **2/3**；
- `--filter=cave-panel-ux`：基线/改后 **0/1**（同一加载/旧断言失败）；
- `--filter=cave-social-presentation`：**3/3 通过**；`--filter=cave-visit-presentation`：**0/1** 基线/改后同失败。
- 上述既有失败名/集合与改动前 HEAD 基线一致；未改这些测试，未把失败当通过证据。
- 真实路由前后 `bubbleSemantics` 对比：
  - info `/灵田`（默认页）、`/灵田 操作`（操作页）、`/洞府 经营`（管理页）、`/我的灵田 地块 2`（选中页），4 组深度相等：text 151/151、153/153、14/14、34/34；commands 20/20、12/12、5/5、7/7；
  - cultivate `/开垦`、`/开垦 2`，2 组深度相等：text 170/170；commands 21/21；
  - plant `/播种`（种子选择）、`/播种 聚灵草种`（结果页），2 组深度相等：text 63/63、210/210；commands 8/8、23/23（**播种选择页首次比较发现目标行少一个空格，修复后相等**）。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/cave-self-main-before-after/comparison.png`：洞府灵田 默认页/操作页/经营页/选中地块 4 组；
- `D:/data/alemone/bubble-style-mockups/cave-cultivate-before-after/comparison.png`：开垦结果 2 组；
- `D:/data/alemone/bubble-style-mockups/cave-plant-before-after/comparison.png`：播种灵种选择页/结果页 2 组。
- 各图左右为同一 Go 夹具响应改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮。

## 提交

- main：`5b4821d8`（Optimize self cave plot pages and seed prompts，已推送；覆盖 cavePlot/info、cavePlot/cultivate、cavePlot/plant；本行记录为后续文档补充提交）。
