# 好友设置与随机推荐气泡（A 组）

本轮属于 A 组第四批：好友查询线的 2 个入口迁到 `buildBubble`，保留原指令、服务端偏好写入与恢复建议。

## 已改造

- `src/response/friend/friendSettings/res.ts`（`/好友设置 [开启|关闭]`）：
  - 正常回执：标题 `好友设置`，引用块事实行 `状态：接受好友申请 ✓` 或 `状态：已关闭好友申请` 与说明「此设置仅控制本人是否接收结交申请，不会改变对方设置、清除已有好友或拉黑记录」；页脚保留原有 `关闭申请` / `开启申请` 按钮及 `/好友设置 关闭|开启` 命令。
  - 异常：`好友设置 ❌` + 服务端错误原文（含「好友设置状态不一致」）与 `friendRecoveryTips` 恢复块/按钮，保留原核对入口，不重试写请求。
  - 未达第五层时仍调用原 `sendFifthLayerLockedPage`，不动门槛。
- `src/response/friend/randomFriend/res.ts`（`/随机好友`）：
  - 有候选：对象行 `**道号** #UID`，事实行 `MID：…`（若有）、`称号：…`、`境界：…`、`说明：茫茫人海…`；行内保留原有三个动作「结交 / 查看 / 比试」与原命令。
  - 无候选：原因行 `当前没有可以推荐的道友，请稍后再试` + `friendRecoveryTips('friends.random', …)` 的恢复说明与 `好友申请` 按钮；资格未达第五层仍走原锁定页。
  - 异常：`随机推荐道友 ❌` + 错误原文（无原文时用固定兜底），保留日志。

未改服务端偏好字段、门槛、指令、按钮载荷、五个常驻底栏。

## 验证

- 原版/改后 `node tools/run-framework-tests.mjs --filter=friend --offline` 均为 175/175 通过（覆盖好友设置开启/关闭、状态不一致核对入口、随机好友空态与恢复建议、原权限与命令断言）。
- `node node_modules/@typescript/native/bin/tsc --noEmit` 通过；两个改动文件 `npx eslint … --max-warnings=0` 与 Prettier 通过。
- 说明：离线真实路由/消息节点测试，不是 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/friend-query-before-after/comparison.png`
- 3 组：好友设置开启、随机好友有候选、随机好友无候选。改前列来自改动前（b7c71c03）处理器、改后列来自改后处理器，均为同一组夹具经真实路由发出的消息节点；同目录保留 `capture.ts`、before/after JSON 与 `render.py`。蓝字为 `MD.button`，灰框为 `BT.group` 普通按钮（五常驻底栏）。

## 提交

- main：`1a94f4c9`（Optimize friend settings and random friend bubbles，已推送；本行记录为后续文档补充提交）。
