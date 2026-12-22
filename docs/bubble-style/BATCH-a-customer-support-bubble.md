# 客服会话回执气泡（A 组）

本轮属于 A 组第六批：`customerSupport` 入口从裸 `Text` 节点迁到 `buildBubble` 的引用块回执，并同步修正旧测试的构建 seam。

## 已改造

- `src/response/customerSupport/res.ts`：
  - 呼叫/客服/接待/回复/结束客服、会话列表、`客服身份`、私聊限制与格式错误全部改为 `buildBubble`：标题 `客服`，正文一个引用块，多行按行拆为事实行。
  - `请私聊机器人使用客服功能。`、`格式：/接待 会话编号 或 /回复 会话编号 内容` 与客服请求异常使用 `客服 ❌` + 原因；正常回执保留原服务端 `notice` / 会话编号回执原文。
  - 身份回执三行（用户标识、机器人 AppID、交付管理员说明）保留；恢复默认五常驻底栏。
  - 未改：指令匹配、`customerSupportCommand` action 参数、`rememberCustomerSupportIdentity`、仅私聊与渠道模式判断。

## 测试 seam 调整（测试基础设施，不改业务断言）

- `test/customer-support-entry.test.mjs` 原先用 `@src/utils/commandPrefix` 的 stub 只导出 `hasCommandPrefix`。迁移后的 `presentation` 组件需要真实的 `commandText`/`commandCharacterLength`，因此改为打包真实 `commandPrefix`（从 seam 列表移除该模块）。原有 5 个业务/路由/越权测试断言未改。

## 验证

- `node tools/run-framework-tests.mjs --filter=customer-support --offline` → 1/1 通过（客服路由）。
- `node --test test/customer-support-entry.test.mjs` → 5/5 通过（呼叫/接待/回复、身份无需登录、群聊与无关指令不调用客服、非法接待不发请求、普通私聊只走已确认会话、继续等待）。
- `node node_modules/@typescript/native/bin/tsc --noEmit` 通过；改动文件 `npx eslint … --max-warnings=0` 与 Prettier 通过。
- 离线真实路由/消息节点测试，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/customer-support-before-after/comparison.png`
- 4 组：呼叫回执、客服列表、客服身份、格式错误。改前列为改前（b7c71c03）处理器输出的原始 `Text` 节点，改后列为新处理器输出的 `Markdown` + 按钮组节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`（渲染器新增原始 `Text` 节点绘制）。蓝字为 `MD.button`，灰框为 `BT.group` 普通按钮（五常驻底栏）。

## 提交

- 功能提交见本轮 main 提交（范围：`src/response/customerSupport/res.ts`、`test/customer-support-entry.test.mjs`、本记录）。
