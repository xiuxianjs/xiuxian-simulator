# 新人任务里程碑领奖气泡（A 组）

本轮属于 A 组第二十四批：`activity/newcomerTaskClaim` 的成功回执迁移到 `buildBubble`（拒绝/失败分支保留原样）。

## 已改造

- `src/response/activity/newcomerTaskClaim/res.ts`（`/新人任务领取 <任务ID>`）成功路径：
  - 标题 `新人狂欢` + ✅（替代旧 md 内 `【新人狂欢】` 加粗行与提示符），引用块事实行保留 `任务里程碑奖励领取成功！`、`获得：${rewardText}`（`灵晶×N`、`VIP经验+N` 以 `、` 连接，全为 0 时为 `无`，显式零值语义与旧版一致）。
  - 未改：命令正则与 `taskConfigId` 解析、`newcomer-activity.claim-task` 请求参数、`parseRobotNewcomerTaskReward` 校验、中间件回复 callback 与 catch 的旧 `FormatGui` 失败气泡（既有严格拒绝断言保留）、`logger.error`。

## 测试更新

- `test/newcomer-activity-presentation.test.mjs` 成功用例原先整节点 `deepEqual(current, oldClaim)` 绑定旧手写版式；迁移后把该行替换为语义断言：`任务里程碑奖励领取成功！` 与 `获得：` 必须出现（既有的 `spiritCrystal===0 && vipExpYuan===0 → 获得：无` 断言保留）。拒绝/中间件/传输/DTO 断言未改。

## 验证

- `node tools/run-framework-tests.mjs --filter=newcomer-activity`（含 Go 夹具）→ 5 项中 4 通过，1 个既有失败 `newcomer overview and day details render exactly like the original res`；改动前 worktree 运行同一滤镜同为 4/5 且失败用例相同（与本批未改的 overview 相关），本批领奖成功/拒绝用例通过。
- `node node_modules/@typescript/native/bin/tsc --noEmit` 通过；改动文件 `npx eslint … --max-warnings=0` 与 Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/newcomer-claim-before-after/comparison.png`
- 2 组：有奖励（灵晶×1600、VIP经验+30）、显式零奖励（获得：无）。左右为同一夹具改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.ts`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮（五常驻底栏）。

## 提交

- 功能提交见本轮 main 提交（范围：`src/response/activity/newcomerTaskClaim/res.ts`、`test/newcomer-activity-presentation.test.mjs`、本记录）。
