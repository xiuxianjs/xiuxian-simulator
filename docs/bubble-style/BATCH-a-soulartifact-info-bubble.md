# 本命物信息气泡（A 组）

本轮属于 A 组第八十二批：`soulArtifact/info` 的已装备概览、未装备、空状态全部迁移到 `buildBubble`，复用 A-81 新增的 `soulArtifactOverviewSections`。

## 已改造

- `src/response/soulArtifact/info/res.ts`（`/本命物信息`、`/我的本命物` 等）成功：
  - `EMPTY`：`buildBubble({isPrivate, bid, title:'本命物信息', sections:[{lines:[result.data.message], actions:[{label: markdownButtonLabel('积分商店'), command: commandText('商店 积分')}, {label: markdownButtonLabel('珍宝楼'), command: commandText('珍宝楼')}]}]})`（等价原 md 文本 + 两个行内按钮；无 footer）。
  - `EQUIPPED`：`sections = soulArtifactOverviewSections(artifact)`（与 A-81 详情相同：状态/定位/等级/洗涤、基础属性/词条属性、资源恢复效果、能力按钮）；
  - 其它（not_equipped 等）：`sections = [{lines:[result.data.message ?? '']}, {lines:['可在储物袋中选择本命物进行炼化 '], actions:[{label: markdownButtonLabel('储物袋 · 本命'), command: commandText('储物袋 本命')}]}]`；
  - 追加 `soulArtifactBlockedAdvice([...(artifact?.capabilities ?? []), ...result.capabilities])` 每条 → `{lines:[tip.description], actions:[{label: tip.command.replace(/^\//,''), command: tip.command}]}`（等价原 `appendMiddlewareAdvice`）；
  - `buildBubble`：`title: artifact ? \`${artifact.name}（${artifact.gradeName}）\` : '本命物信息'`、`header: artifact ? [] : [{label:'储物袋 · 本命',command:'/储物袋 本命'}]`、`bar: artifact ? false : undefined`、`footer: [...soulArtifactPageActions(result.capabilities), ...(artifact ? [] : [{label:'我的主页',command:'/我'}])]`；`isPrivate: e.isPrivate ?? e.name.startsWith('private.')`、`bid` 原值。
  - 未改：decode 校验（EQUIPPED 时 artifact.capabilities instanceId 一致、`soulArtifactActions` 调用）、`soul-artifacts.info` 参数 `{}`、`renderFailure = adviceRenderer(... withBusinessRecovery('soul-artifacts.info',{...reply,title: reply.title || '本命物信息'}) ...)`、`response.handled`、catch 的 `[本命物信息] 查询失败` logger 与 `本命物查询未获完整确认，请先核对本人状态与原回执。`；移除未用的 `Format`/`FormatGui`/`appendMiddlewareAdvice`/`appendSoulArtifactOverview` 导入，新增 `buildBubble`/`soulArtifactOverviewSections`。

## 验证

- `--filter=soul-overview-recovery`（框架 90 用例）→ **90/90 通过**（含 `/本命物信息` 的 EQUIPPED/not_equipped/EMPTY 与 `/本命物详情`，结构化 feedback/failure 等；未改测试）。
- 同源 Go 夹具 `soul-artifacts.info` 三条不同状态成功回执（ready 已装备 / unrefined 未装备 / empty 空）改动前（b7c71c03）/改动后真实路由输出 `bubbleSemantics`：**三组深度相等**（text 200/200 commands 8/8；text 85/85 commands 6/6；text 30/30 commands 7/7）。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/soulartifact-info-before-after/comparison.png`
- 3 组：本命物信息 · 已装备（状态/定位/等级升级/洗涤/基础属性/词条属性/能力建议 + 页脚）、未装备（提示选择本命物炼化 + 储物袋按钮 + 页脚）、空（本条信息 + 积分商店/珍宝楼按钮）。左右为同一 Go 夹具响应改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮。

## 提交

- main：`b3139159`（Optimize soul artifact info bubble，已推送；本行记录为后续文档补充提交）。
