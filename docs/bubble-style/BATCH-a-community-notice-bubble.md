# 群通知管理气泡（A 组）

本轮属于 A 组第十五批：`notification/community` 入口迁移到 `buildBubble`。

## 已改造

- `src/response/notification/community/res.ts`（`/群通知管理`、`/配置群欢迎|加群提醒|商运公示 开启|关闭`、`/加群申请记录 [页]`）：
  - 设置页：引用块事实行保留 `结果：本群…已开启/关闭。`（配置后）、`成员欢迎：…`、`加群申请提醒：…`、`商运公示订阅：…`、`这些设置不改变个人游戏订阅。主动提醒还需应用推送能力、额度及群授权。`、失败批次提示；原四个行内按钮（开启/关闭欢迎、开启/关闭提醒、申请记录、开启/关闭商运公示）移入同一块的 `section.actions`，顺序与标签不变。
  - 申请记录页：保留摘要提示、每条的 `安全过滤后的名称 · 状态` 与 `申请时间：…`；原来的手写上一页/下一页按钮改用统一 `nav`（`hasNext` 来自服务端 `result.hasNext`，命令 `/加群申请记录 {page}`）。
  - 权限/异常分支仍走 `requireCommunityAdministrator` / `requireCommunityBotAdministrator`，异常原文保留在引用块；`mention:false`、`bar:false`、标题 `修仙 · 群通知管理` 不变。
- 未改：指令匹配与参数、`listCommunityJoinRequests`/`readCommunitySettings`/`writeCommunitySettings` 的调用与参数、角色判定、`safeSummary` 的安全过滤、`logger.warn`。

## 验证

- `node tools/run-framework-tests.mjs --filter=community-administrator --offline` → **12/12 通过**（群主/管理员/成员/查询失败各角色、群欢迎与商运公示配置写入与设置文案）。
- `node tools/run-framework-tests.mjs --filter=flymail-notification --offline` → 1/1 通过。
- `--filter=community --offline` 中 `community-welcome.test.ts` 的「重开领取模块后…」在 Windows 有 `EPERM/EBUSY` 临时目录清理失败；在改动前 worktree 运行同一滤镜结果同为 35 pass / 1 fail，属既有环境问题，与本批展示改动无关。
- `node node_modules/@typescript/native/bin/tsc --noEmit` 通过；改动文件 `npx eslint … --max-warnings=0` 与 Prettier 通过。
- 离线真实框架/axios mock 测试，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/community-notice-before-after/comparison.png`
- 1 组：群通知管理设置页（含 4 个行内按钮）。左右由改动前（b7c71c03）/改动后真实处理器在 QQ 适配器事件 + axios mock 下发出的消息节点渲染；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。`bar:false` 不挂五常驻底栏。

## 提交

- main：`c508952e`（Optimize community notification management bubble，已提交；本行记录为后续文档补充提交）。
