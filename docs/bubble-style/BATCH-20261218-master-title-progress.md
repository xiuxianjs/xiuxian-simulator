# 师门称号进度气泡验收

服务端 `master.info` 对所有拥有师门统计的师父常驻下发 `titleReward`（累计出师达到 10 人的门槛不变，`canClaim` 仍同时校验是否持有与是否达标）。机器人 `/我的师门` 默认总览和「管理」页签都展示「师门称号 · 桃李满天下 / 累计出师 X/10 人 · 未达成｜可领取｜已获得」，达标时才出现「领取称号」按钮。任务面板「师门」页签常驻「师门称号 — 累计出师 X/10 人 · 未达成」，并提供「查看进度」跳转 `/我的师门 管理`；达标和已获得时切换为可领取/已获得状态。

`test/framework/master-categories.test.ts` 使用真实处理器验证总览的可领取与未达标两种显示，以及未达标不出现领取按钮。服务端 `TestRobotDailyMasterTitleProgressStates` 覆盖任务面板的未达成、可领取、已获得三种状态。

对照图（离线夹具，非线上玩家数据）：

- `D:\data\alemone\bubble-style-mockups\master-title-progress-20261218\comparison-qq.png`
- `D:\data\alemone\bubble-style-mockups\master-title-progress-20261218\comparison-taskpanel.png`
- `D:\data\alemone\bubble-style-mockups\master-title-progress-20261218\comparison-web.png`

网页端组件未改：服务端下发 `titleReward` 后，现有「授业统计」区块自动显示称号入口，称号弹窗继续显示累计出师进度与「当前未开放领取」。未收徒、没有师门统计的玩家仍不显示称号进度。
