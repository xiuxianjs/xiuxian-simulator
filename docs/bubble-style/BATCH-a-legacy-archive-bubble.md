# 前世旧版存档气泡（A 组）

本轮属于 A 组第九十批：`legacyArchive` 成功存档页面迁移到 `buildBubble`（`sendError`/catch 保留旧 `FormatGui`）。

## 已改造

- `src/response/legacyArchive/res.ts` 成功：
  - 维护有序 `sections` + 缓冲 `lines`；`line()` 收集为 `plain:true` 事实块、`quote()` 先 flush 再放引用块。等价原 `md.addText+addNewline`、`md.addBlockquote` 的文本顺序。
  - `itemBlock(row, extra)`：引用块 lines `[archiveText(row.name), ...extra]`；`Object.hasOwn(row,'goods') && row.goods===null` 时追加 `物品定义未留存`（不插空行）。
  - 资料：`旧UID：uid` + `legacyProfileLines(data, levels)` 各行 + 可选签名引用块 + `当前生命：未留存（旧版临时血量不在存档中）`（调用 `getLegacyArchive(uid,'境界')` 取 levels 未改）。
  - 境界：每项 `itemBlock({name: definition.name ?? \`境界编号…\`}, [类别：…, 积累：… · 职业：…])`；空列表 `没有留存境界记录。`
  - 其它：装备取 `data.equipment`；财富按原币种映射逐行；非财富 `itemBlock(row, section==='本命'?[强化等级：…]:['储物袋','纳戒'].includes(section)?[数量：…]:[])`；空列表 `该分类没有留存记录。`；装备/功法/储物袋/纳戒 `nav=archivePage(list)`；储物袋追加 `容量等级：… 或 未留存`。
  - 末尾引用块 `停服时的旧版资料，仅供回顾；不重算属性，不转移物品或发放奖励。`；`footer:[buttons.slice(0,4),buttons.slice(4)]`，buttons `Object.keys(legacySections).map(label=>({label,command:\`/前世 ${uid} ${label}\`}))`。
  - `buildBubble({isPrivate:e.isPrivate ?? false,bid:e.UserId,title:\`前世 · ${section}\`,sections,footer,nav: nav ? {...nav,command:\`/前世 ${uid} ${section} {page}\`} : undefined,bar:false})`。
  - 未改：`parseLegacyCommand`、`getLegacyArchive` 的 HTTP/令牌/超时/错误码处理、`archiveItems/archiveRow/legacyProfileLines/archivePage` 校验逻辑、`trackFeatureWithIdentity`、`sendError`（旧 `FormatGui`，title 前世 · 旧版存档，bar:false）与 catch 文案 `error.message || '旧版资料加载失败，请稍后再试。'`；保留 `Format` 给 sendError，新增 `buildBubble`/`BubbleSection` 导入。

## 验证

- `--filter=legacy-archive` → **3/3 通过**（命令 alias/无效参数、旧存档 HTTP contract 安全错误、旧版页面渲染）。
- 同源真实路由 `/前世 old`（资料 + 境界 + 签名）与 `/前世 old 储物袋`（物品块 + 物品定义未留存 + 容量 + 分页 nav）改动前（b7c71c03）/改动后输出 `bubbleSemantics`：**两组深度相等**（text 208/208 commands 8/8；text 106/106 commands 9/9）。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/legacy-archive-before-after/comparison.png`
- 2 组：前世 · 资料（旧 UID、资料行、签名引用、生命未留存、免责声明 + 8 个分区按钮）、前世 · 储物袋（旧 UID、物品块与物品定义未留存占位、容量等级、免责声明、分区按钮 + 下一页 nav）。左右为同一旧版存档响应改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮。

## 提交

- main：`896cf3e6`（Optimize legacy archive bubble，已推送；本行记录为后续文档补充提交）。
