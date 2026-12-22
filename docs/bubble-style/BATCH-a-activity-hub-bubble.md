# 我的活动 / 修仙界风云气泡（A 组）

本轮属于 A 组第七十四批：`activity` 玩耍大厅的入口列表迁移到 `buildBubble`（失败回调保持原 `FormatGui`）。

## 已改造

- `src/response/activity/res.ts`（`/我的活动`、`/个人活动`、`/宗门活动`）成功：
  - 原 `Format.createMarkdown()` 逐条 `Format.createMarkdown().addButton(...).addText(\` — ${introduction}\`)` + `md.addBlockquote(row)` 改为 `buildBubble` sections（`title:'修仙界风云'`、`isPrivate`/`bid` 原值）：
    - 每条 entry `{ lines:[\`— ${introduction}\`, ...(灵脉攻防战 && 合法起止时间 ? [\`开放：${formatGameTime(start)} ~ ${formatGameTime(end)}\`] : [])], actions:[{ label: markdownButtonLabel(label), command: commandText(command), autoEnter:false }] }`（保留原 `parseGameTime`/`year()>1`/`isAfter` 校验与原按钮 data/autoEnter）；
    - 无入口时 `{plain:true, lines:['当前暂无已开放入口，可查阅天书了解解锁条件。']}`；
    - `header` 原条件与文案：个人 `selected: !isGuild` / `宗门`（当 GUILD_ROWS 存在 allowed 入口）`selected: isGuild`，命令分别 `/个人活动` `/宗门活动`（保留 `selected` 原始字段）。
  - 未改：`PERSONAL_ROWS`/`GUILD_ROWS` 常量表、`isGuild` 正则、`presentationCommandFilter(e)`、`canSeeWanhuafang`、`fishingBossNoticeCommand`、`planeActivityVisible`、`pursuitAvailable` 过滤逻辑；`activity.hub` 参数 `{}`、`parseRobotActivityHub` 校验、`loaded.handled`、失败回调旧 `FormatGui`、`checkEncounterAfterPanel(e,'activity',message, message.send(...))` 调用。

## 验证

- `--filter=activity-hub-presentation`（含 Go 夹具）：改动前 HEAD 基线 **4/7**，改后同 **4/7** 同失败集合（既有三条：`expectedCommands` 仍为旧版 13 条列表、header 旧版/入口数断言与当前产品入口表不一致，非本批引入）。
- `--filter=activity`（56 用例）改动前 HEAD 基线 **46/56**，改后同 **46/56** 同失败集合（既有 3 条 hub 断言 + daily/weekly/overview/shop 等 7 条，与本批无关）。
- 同源 Go 夹具两条不同成功场景（low-realm / no-banner）改动前（b7c71c03）/改动后真实路由 `bubbleSemantics`：**两组深度相等**（text 260/260；commands 28/28，含动作/头部分组 tab 顺序与文案）。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/activity-hub-before-after/comparison.png`
- 2 组：我的活动 · low-realm / no-banner（个人活动 tab 选中、按过滤规则列出的全部玩法入口、每项介绍与行内按钮；长图包含完整入口）。左右为同一 Go 夹具响应改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮。

## 提交

- main：`99b407ae`（Optimize activity hub entrances bubble，已推送；本行记录为后续文档补充提交）。
