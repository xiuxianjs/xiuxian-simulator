# 称号列表与佩戴/卸下气泡（A 组）

本轮属于 A 组（接收方）第一批：称号 3 个入口完成 presentation 改造，theme 4 个入口完成停用核验。

## 已改造

- `src/response/title/myTitles/res.ts`（`/我的称号`）：列表改为 `buildBubble`，每项一个引用块，对象行 `**称号名** #持有记录ID`；事实行统一为 `状态：佩戴中/未佩戴`、`说明：…`、`加成：…`、`到期：…`；行内保留服务端下发的佩戴/卸下按钮。空列表给出状态与两条获取/核对指引（保留原 `titleRecoveryTips` 文案与按钮）。心情原文仍原样展示。
- `src/response/title/activateTitle/res.ts`（`/佩戴称号 <记录ID>`）：成功为 `佩戴称号 ✅` 结果页；参数错误、404 `称号不存在或已过期`、其他失败均为 `佩戴称号 ❌`，并保留原恢复建议；页脚固定 `我的称号`。记录 ID 仍来自 `我的称号` 的 `#编号`，不改为展示序号。
- `src/response/title/deactivateTitle/res.ts`（`/卸下称号`）：成功 `卸下称号 ✅`；未佩戴时展示 `当前没有佩戴称号` 与原“无需重复卸下”建议；失败展示 ❌ 与恢复建议；页脚固定 `我的称号`。

三个入口保留原有指令、参数校验、服务端准入/归属/过期规则、幂等键和 5 个常驻底栏按钮（我、战、本、动、店）；没有新增一键购买或代选。按钮指令均未改变。

## 已停用（只做状态核验，未改代码）

| 入口 | 依据 |
| --- | --- |
| `src/response/theme/myThemes/res.ts` | `src/router.ts` 第 286 行注释“主题切换下架”；`src/response/retiredFeatures.ts` 列出 `我的主题` |
| `src/response/theme/activateTheme/res.ts` | `src/router.ts` 第 287 行注释；`retiredFeatures.ts` 列出 `切换主题` |
| `src/response/theme/deactivateTheme/res.ts` | `src/router.ts` 第 288 行注释；`retiredFeatures.ts` 列出 `关闭主题` |
| `src/response/theme/switchInkMode/res.ts` | `src/router.ts` 第 289 行注释；`retiredFeatures.ts` 列出 `切换墨色模式` |

真实路由测试中上述 4 条指令不再发出气泡，与注释状态一致；未修改停用代码及指令注册。

## 验证

- 原版基线（改动前）：`node tools/run-framework-tests.mjs --filter=title --offline` → 87 项全部通过。
- 改后：同命令 → 87/87 通过（`title-recovery.test.ts` 中 2 处旧的 `【1】青云` 列表断言改为对象行 `青云 #101` 并补充 `状态：未佩戴`、`说明：`、`加成：` 断言，其余业务、权限、幂等断言未放宽）。
- `node tools/run-framework-tests.mjs --filter=custom-name --offline` → 10/10 通过（主题切换与未审核名称回显保护不受影响）。
- `node node_modules/@typescript/native/bin/tsc --noEmit` → 通过。
- `npx eslint src/response/title/myTitles/res.ts src/response/title/activateTitle/res.ts src/response/title/deactivateTitle/res.ts --max-warnings=0` → 通过；Prettier 通过。
- 说明：以上为真实路由 + 框架消息节点测试（离线夹具），不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/title-before-after/comparison.png`
- 左侧为改前处理器、右侧为改后处理器在同一组夹具下由真实路由发出的消息节点（群聊）；渲染脚本、节点 JSON 在同目录。蓝字为 `MD.button`，灰色线框为 `BT.group` 普通按钮，五个常驻底栏保留。图为模拟排版。

## 提交

- main：`b7c71c03`（Optimize title list and equip bubbles，已随该提交推送；本行记录为后续文档补充提交）。
