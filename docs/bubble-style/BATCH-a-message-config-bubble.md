# 个人设置快捷指令回执气泡（A 组）

本轮属于 A 组第三批：8 个 `message/config` 快捷配置入口改为 `buildBubble` 回执（标题 + 四态符号 + 引用块事实），保留全部原指令、原服务端写入操作与原来的结果文案。

## 已改造

| 入口 | 结果页 |
| --- | --- |
| `src/response/message/config/mode/res.ts` | `秘境战法`：成功/失败不再是无标题裸文本；`秘境战斗模式已设置为：自动/手动` 原样保留，失败 `设置配置失败`。 |
| `src/response/message/config/energy/res.ts` | `组队精力`：保留 `组队精力已设置为：消耗/不消耗`。 |
| `src/response/message/config/hideProfile/res.ts` | `个人信息隐藏`：保留开关回执与两条隐私说明，成功/失败符号由实际服务端返回值决定。 |
| `src/response/message/config/friendAutoApprove/res.ts` | `好友自动审批进队`：保留开关回执与自动/手动审批说明。 |
| `src/response/message/config/teamInviteEnabled/res.ts` | `接受队伍邀请`：保留可被邀请/不可被邀请的说明。 |
| `src/response/message/config/autoAcceptInvite/res.ts` | `自动同意队伍邀请`：保留四档规则标签与说明。 |
| `src/response/message/config/meditationAutoBoost/res.ts` | `闭关自动加速`：无效参数提示改为 ❌ + 原因；成功回执保留两段说明与“本轮闭关不受影响”；页脚仍为唯一 `返回洞府`（测试要求的平铺 footer 形状不变）。 |
| `src/response/message/config/confirmThreshold/res.ts` | `我的设置`阈值：直接设置仍走 `settings.spirit-crystal-confirmation` / `settings.dao-crystal-confirmation`，成功/失败入标题状态；无参数引导页保留当前阈值、提示语与 `关闭/10000/100000` 三个预设按钮及命令。 |

未改：服务端入参、`settings.*` 业务操作、参数默认值（沿用既有解析）、原指令与文案。5 个常驻底栏保留；未新增一键购买或长期方向代选。

## 验证

- `node tools/run-framework-tests.mjs --filter=meditation --offline` → 24/24 通过（含 `meditation-auto-boost-entry.test.mjs` 的 toggle 回执、footer 精确形状、无效参数不写库，以及 `meditation-acceleration-entry` / `meditation-error-feedback`）。
- `node tools/run-framework-tests.mjs --filter=player-settings --offline` → 1/1 通过；`--filter=custom-name --offline` → 10/10 通过（设置页名称审核不受影响）。
- `--filter=navigation --offline` 为本批外既有失败（5 failed，与改动前 worktree 同结果 40 pass/5 fail，基线一致）。
- `node node_modules/@typescript/native/bin/tsc --noEmit` 通过；8 个文件 `npx eslint … --max-warnings=0` 与 Prettier 通过。
- 以上为离线真实路由/消息节点验证，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/msgconfig-before-after/comparison.png`
- 8 组改前/改后：秘境模式、组队精力、信息隐藏、好友自动审批、接受队伍邀请、自动同意队伍邀请、闭关自动加速、灵晶确认阈值。两侧均由同一份夹具经改动前（b7c71c03）/改动后真实路由发出消息节点渲染；节点 JSON、`render.py` 在同目录。蓝字为 `MD.button`，灰框为 `BT.group` 普通按钮（五常驻底栏）。

## 提交

- main：`002b0b9a`（Optimize personal settings config bubbles，已推送；本行记录为后续文档补充提交）。
