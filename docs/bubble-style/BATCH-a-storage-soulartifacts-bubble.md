# 储物袋 · 本命物气泡（A 组）

本轮属于 A 组第七十六批：`storage/newBag/soulArtifacts` 的成功列表迁移到 `buildBubble`，`formatSoulArtifactItem` 由写入旧 md 改为返回 `BubbleSection`。

## 已改造

- `src/response/storage/newBag/soulArtifacts/formatter.ts`：`formatSoulArtifactItem(item)` 返回 `BubbleSection`：
  `{ title: item.name, id: item.userSoulArtifactId, suffix: lockMark.trim(), lines: [baseInfo, ...giftStateLines(item.giftState)], actions: [canRefine?炼化 /炼化 id; lockAction unlock?解锁 /解锁 本命 id; lock?锁定 /锁定 本命 id; 详情 /本命物详情 id] }`（等价原 `section(...)` 的内容，不再接收 md 参数，移除旧 `FormatMarkDown`/`section` 依赖）。
- `src/response/storage/newBag/soulArtifacts/res.ts` 成功：
  - `total === 0`：`sections = [{plain:true,lines:['暂无本命物']}, ...tips]`，`buildBubble({title:'储物袋 · 本命', header, sections, isPrivate, bid})` 并提前 return（无 nav，沿用原逻辑）；
  - 非空：`!items.length` 时 `{plain:true, lines:[\`本页暂无本命物，当前背包共 ${total} 件\`]}` + tips(`当前页无记录`)；逐 item `sections.push(formatSoulArtifactItem(item))`，`!item.canRefine` 时追加 `{plain:true, lines:['当前未提供炼化入口，请核对实例详情与当前本命物']}` 并标记 `hasUnavailableRefine`，末尾 tips(`未提供炼化入口`)；
  - tips 通用：`storageBagRecoveryTips(...)` 每条 → `{lines:[tip.description], actions:[{label: tip.command.replace(/^\//,''), command: tip.command}]}`（等价原 `appendMiddlewareAdvice`）；
  - `buildBubble` 字段与 FormatGui 等价：`title:'储物袋 · 本命'`、`header` 常量 `回收(/回收 本命物)`、`isPrivate:e.isPrivate ?? false`、`bid`、`nav:{current:page,total:Math.ceil(total/pageSize),command:'/储物袋 本命 {page}'}`。
  - 未改：参数正则 `args` 与 `storage.soul-artifacts` 参数 `{args}`、`parseSoulArtifactBag` 校验、`response.handled` 失败回调的 `reply.text`/`quote`/`blocks`/`advice`/`buttons` 旧 `FormatGui`、catch 的 `logger.error('本命物分类处理失败:', error)` 与 `查询本命物失败，请稍后重试` + `storageBagRecoveryTips('storage.soul-artifacts','查询失败')` 旧 `FormatGui`。

## 验证

- `--filter=storage-special-recovery`（框架 52 用例）→ **52/52 通过**（覆盖其他储物袋分类、包括本命物 storage.soul-artifacts 的 op 参数/响应/私有群聊等；未改快照）。
- `--filter=storage-soul-artifacts-presentation` 本次运行在 esbuild seam 生成阶段即失败（Windows 绝对路径被拼入 seam JS 导致 `Syntax error "i"`），未取得可比较测试结果；该加载错误与业务断言无关，也未改该测试。
- 同源夹具（`storage-special-recovery.test.ts` 的完整本命物对象 + giftState bound/purchased + canRefine true/false 两种状态）改动前（b7c71c03）/改动后真实路由输出 `bubbleSemantics`：**两组深度相等**（text 66/66 commands 9/9；text 175/175 commands 10/10）。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/storage-soulartifacts-before-after/comparison.png`
- 2 组：储物袋 · 本命物（可炼化：标题 #101 + 品级/等级/洗涤 + 礼物状态行 + 炼化/锁定/详情；不可炼化：锁定/未提供炼化入口 + 恢复提示 + 分页导航）。左右为同一夹具改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮。

## 提交

- 功能提交见本轮 main 提交（范围：`src/response/storage/newBag/soulArtifacts/formatter.ts`、`src/response/storage/newBag/soulArtifacts/res.ts` + 本记录）。
