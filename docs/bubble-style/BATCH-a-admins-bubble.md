# QQ 群权限设置面板气泡（A 组）

本轮属于 A 组第十九批：`admins` 入口迁移到 `buildBubble`（保留 QQ 平台原生链接按钮）。

## 已改造

- `src/response/admins/res.ts`（QQ 平台 `/管理|权限|设置 [群号]`）：
  - 未带群号：标题 `「修仙模拟器」权限设置`（替代旧 md 内加粗行），引用块保留权限一/权限二说明、全部消息/仅@两种模式说明、`> 请输入群号,获得当前群权限设置` 与 `💡 @修仙模拟器 /设置 「群号」` 提示；`点击输入群号`（`/设置 「群号」`）改由 `keyboard` 普通按钮输出。
  - 带群号：标题相同，引用块保留 `⚠️ 仅限群主可操作` 与两项权限说明；`me.share()` 取到的分享 URL 仍拼成原 `club.vip.qq.com/transfer` 链接，作为 `keyboard` 的 `type:'link'` 原生按钮 `打开设置`（与旧 `Format.createButtonGroup()` 等价，未把链接变成指令）。
  - `bar:false` 保持旧面板不挂五常驻底栏；`isPrivate` 通过事件字段读取（兼容旧事件类型）；不再使用 `prefixCommandFormat`/手写 Markdown，命令前缀仍由 `FormatGui`/`commandText` 统一处理。
- 未改：命令匹配 `^(?:\/|#|＃)?(?:管理|权限|设置)(?:\s+(\d+))?\s*$`、仅 `event.Platform === platform` 时处理、其余情况 `next()` 透传、链接参数构造、`getAppConfigValue().botUid` 兜底。

## 验证

- `--filter=admins --offline`（`admins-event-chain.test.ts`）→ **1/1 通过**（权限入口仅拦截明确指令；其他平台/多余文本/普通文本继续事件链；发送回执）。
- `node node_modules/@typescript/native/bin/tsc --noEmit` 通过；改动文件 `npx eslint … --max-warnings=0` 与 Prettier 通过。
- 离线真实框架/适配器消息节点测试，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/admins-before-after/comparison.png`
- 1 组：未带群号的 `/设置` 权限说明面板（含 `点击输入群号` 普通键盘按钮）。左右为改动前（b7c71c03）/改动后真实处理器发出的消息节点；同目录有 `capture.ts`、before/after JSON 与 `render.py`。面板 `bar:false` 不挂五常驻底栏。

## 提交

- main：`e0e719b0`（Optimize QQ admin permission panel bubble，已推送；本行记录为后续文档补充提交）。
