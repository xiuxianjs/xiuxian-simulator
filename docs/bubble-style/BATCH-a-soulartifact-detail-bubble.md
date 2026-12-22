# 本命物详情气泡（A 组）

本轮属于 A 组第八十一批：`soulArtifact/detail` 的成功详情迁移到 `buildBubble`；新增 `soulArtifactOverviewSections`（旧 `appendSoulArtifactOverview` 仍供 `soulArtifact/info` 等使用）。

## 已改造

- `src/response/soulArtifact/attributes.ts`：新增导出 `soulArtifactOverviewSections(artifact): BubbleSection[]`：
  - 首块 `lines`：非装备时 `状态：${statusText}`、`定位：${category} · ${positioning}`、`等级：${level}`（该行 `lineActions` 在存在 upgrade 时放 `{...upgrade, label:'升级'}`）、`洗涤：${washCount} 次（${washQuality}）`；`lineActions` 逐行保持空/对应按钮；
  - 属性块（等价旧 blockquote）：`{bold:'基础属性'}`、各 basePanel `${name}：${value>0?'+':''}${value}` 或 `暂无基础属性`、`{bold:'词条属性'}`（该行有 wash 时 `lineActions` 放 `{...wash,label:'洗涤'}`）、panels 有值时 `已洗值 / 上限` + 各行 `${name}（${affixTypeName}）：${washBonus}${unit} / ${washCap}${unit}`，否则 `暂无已显现词条`；
  - `recoveryEffects?.length` 时追加 `{lines:['资源恢复固有效果', ...effects.flatMap(effect => [recoveryEffectText(effect), effect.conditionText])]}`；
  - 末尾把 `[...actions.filter(a => a!==upgrade && a!==wash), {label:'储物袋',command:'/储物袋 本命'}]` 放在最后一个 section 的 `actions`（等价原 `addOptions`）；新增 `BubbleSection` 类型与 `recoveryEffectText` 导入（旧 `appendSoulArtifactOverview` 未改）。
- `src/response/soulArtifact/detail/res.ts` 成功：
  - `sections = soulArtifactOverviewSections(artifact)`，再对 `soulArtifactBlockedAdvice(artifact.capabilities)` 每条追加 `{lines:[tip.description], actions:[{label: tip.command.replace(/^\//,''), command: tip.command}]}`（等价原 `appendMiddlewareAdvice`）；
  - `buildBubble({isPrivate, bid, title:\`${artifact.name}（${artifact.gradeName}）\`, ...(artifact.canRecycle ? {header:[{label:'回收',command:\`/回收 本命物 ${artifact.instanceId}\`}]} : {}), bar:false, sections})`（原 `bar:false`、header 条件保留）。
  - 未改：`COMMAND_REGEX`、`soul-artifacts.detail` 参数 `{instanceId: match?.[2] ?? null}`、内联 decode 校验（instanceId 匹配、capabilities instance 一致）、`renderFailure` 旧 `FormatGui`（heading/plainBlocks/quote/blocks/advice/buttons）、catch 的 `logger.error('[本命物详情] 查询失败', error)` 与 `本命物详情查询未获完整确认，请从本人当前列表重新核对实例编号。` + `detailRecoveryTips('soul-artifacts.detail','查询失败')`。

## 验证

- `--filter=soul-overview-recovery`（框架 90 用例）→ **90/90 通过**（覆盖本命物信息/详情、查看/装备/炼化/升品/洗涤等；含结构化 feedback 与恢复建议）。
- `--filter=detail-recovery`（框架 58 用例，含本命物详情的参数错误/找不到/服务未配置等失败反馈）→ **58/58 通过**。
- 同源 Go 夹具 `soul-artifacts.detail` 基础/良品两条成功回执（不同 washQuality/等级/attributes/按钮）改动前（b7c71c03）/改动后真实路由输出 `bubbleSemantics`：**两组深度相等**（text 145/145、146/146；commands 7/7）。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/soulartifact-detail-before-after/comparison.png`
- 2 组：本命物详情 · 基础 / 良品（状态、定位、等级/升级、洗涤/洗涤按钮、基础属性、词条属性、已洗值/上限、资源恢复固有效果、其他操作 + 储物袋）。左右为同一 Go 夹具响应改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮。

## 提交

- 功能提交见本轮 main 提交（范围：`src/response/soulArtifact/attributes.ts`、`src/response/soulArtifact/detail/res.ts` + 本记录）。
