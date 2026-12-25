# 旧宗门/师门群订阅命令说明气泡（A 组）

本轮属于 A 组第二十批：`flyMail/guildSubscription` 入口迁移到 `buildBubble`。

## 已改造

- `src/response/flyMail/guildSubscription/res.ts`（`/宗门群订阅`、`/取消宗门群订阅`、`/师门群订阅`、`/取消师门群订阅`）：
  - 原来无标题、裸 `Format.createMarkdown().addText(...)` 的说明改为 `buildBubble`：标题 `飞信`，引用块内保留原完整说明 `飞信正文只发私聊，无需设置宗门或师门订阅群。私聊不可达时，仅在已开启通知订阅的群里发提醒。可发送 /飞信 查看站内记录。`
  - 保留 `bar:false`（旧说明页无底栏）与 `isPrivate: e.isPrivate`、`bid: e.UserId`。
  - 未改：四条旧命令正则匹配、非匹配文本 `next()` 透传、不请求任何后端也不保存群设置。

## 验证

- `node tools/run-framework-tests.mjs --filter=flymail-routing --offline` → **15/15 通过**（含旧宗门/师门订阅循环用例：每条命令 1 条消息、无请求、文案正则「飞信正文只发私聊 / 仅在已开启通知订阅的群里发提醒 / 发送 /飞信 查看站内记录」全部通过）。
- `node node_modules/@typescript/native/bin/tsc --noEmit` 通过；改动文件 `npx eslint … --max-warnings=0` 与 Prettier 通过。
- 离线真实路由/消息节点测试，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/guild-subscription-before-after/comparison.png`
- 2 组：`/宗门群订阅`、`/取消师门群订阅`。左右为改动前（b7c71c03）/改动后真实处理器发出的消息节点；同目录有 `capture.ts`、before/after JSON 与 `render.py`。本页 `bar:false` 不挂五常驻底栏。

## 提交

- main：`f7545fa9`（Optimize legacy guild subscription notice bubble，已推送；本行记录为后续文档补充提交）。
