# 争夺战报气泡（A 组）

本轮属于 A 组第三十六批：`pkReport` 的成功战报页迁移到 `buildBubble`（失败/异常分支保留原样）。

## 已改造

- `src/response/pkReport/res.ts`（`/争夺战报 [报告ID]`）成功：
  - 标题 `战报 #${reportId}`；原 `createQuoteMarkdown(lines, actions)` 引用块改为 `buildBubble` 单一事实块：`lines` 顺序与文字完全不变（角色/对方名、`resultText`、`moneyText`、`originalAssetText`、`counterStatusText`、可选 `反击截止：…`、状态转移、委托状态、追击结果、反击说明）。
  - 行内动作改 `section.actions`，原条件/顺序不变：`我的状态`（有状态转移）、`亲自反击` 或 `免费反击`（`canCounterAttack`；label 取决于委托追回/追捕状态）、`委托追回`、`原战回放`、`反击回放`（后三者按各自布尔）。
  - 页脚 `刷新战报`（`/争夺战报 ${reportId}`）、`争夺历史`（`/争夺历史`）不变。
  - 未改：`/争夺战报 [id]` 参数解析（`args.length===1` 才取 id，否则 null）、`pvp.pk-report` 请求、`parsePKReport` 校验与回执编号不匹配报错、失败回调与 catch 的旧 `FormatGui`（标题 `争夺战报`、文案 `读取争夺战报失败，请刷新该战报确认最新状态。`）。
  - 移除未使用的 `createQuoteMarkdown` 导入；`Format`/`FormatGui` 仍为失败分支使用。

## 验证

- `--filter=pk-report-presentation`（含 Go 夹具）→ **3/3 通过**（敌人/战报语义文本与命令断言：`/回击 11`、`/打劫 2`、`#13 反击进行中…`、`反击截止：…`、`免费反击` 等）。
- `--filter=pk-management-presentation`（含 Go 夹具）→ **9/9 通过**（含 `report counter belongs to the original victim…`：`/争夺回放 71 原战 1`、`/争夺回放 71 反击 1` 出现、无 `/查看战斗过程`、attacker 分支不显示错误回放等；回放分页用例仍通过）。
- 两测试原本即语义断言，**未修改测试**。`node node_modules/@typescript/native/bin/tsc --noEmit` 通过；改动文件 ESLint `--max-warnings=0` 与 Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/pkreport-before-after/comparison.png`
- 1 组：争夺战报 #71（结果/金额/原物/反击状态/反击截止引用块，行内 原战回放、反击回放、回击等按钮，页脚 刷新战报、争夺历史）。左右为同一夹具改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮（五常驻底栏）。

## 提交

- main：`f37f926f`（Optimize PK report bubble，已推送；本行记录为后续文档补充提交）。
