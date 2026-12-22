# 本服回归活动 / 回归签到气泡（A 组）

本轮属于 A 组第三十二批：`comeback/native` 与 `comeback/nativeClaim` 的结果页迁移到 `buildBubble`（失败/异常原 `FormatGui` 保留）。

## 已改造

- `src/response/comeback/native/res.ts`（`/回归奖励`）：
  - 标题 `回归活动`，`bar:false` 保留；引用块：未开启 `本服回归活动暂未开启。`；未触发 `当前未触发本服回归活动。` + `小回归：沉默N天及以上` + `大回归：沉默N天及以上`；有 current 时保留 `${comebackTypeText} · 离开 ${silentDays} 天`、商业赠礼逐行、`活动剩余 ${remainingText} · 修为 +${expBonusPercent}%`、`回归签到 · 今日第 N 天` 与每天 `第N天【状态】奖励预览`。
  - 群聊且有商业赠礼时保留 `私聊发送 /我的优惠券 查看可用券。` 行；页脚原顺序/条件：`领取签到奖励`（`canClaimToday`）、私聊 `我的优惠券`、始终 `我的信息`。
  - 未改：`native-comeback.overview` 参数 `{}`、`parseNativeComebackOverview` 校验、失败/异常 `renderFailure` 旧 `FormatGui`（标题 `回归活动`、footer `我的信息`）。
- `src/response/comeback/nativeClaim/res.ts`（`/领取回归奖励`）成功：
  - 标题 `回归签到` ✅；引用块保留 `data.message` 与全部 `rewardSummary`；页脚 `回归活动`（`/回归活动`）、`我的信息`（`/我的信息`）。
  - 未改：`native-comeback.claim` 参数 `{}`、`parseNativeComebackClaim` 校验、失败/异常 `renderFailure` 旧 `FormatGui`（标题 `回归签到` + 页脚）。

## 验证

- `--filter=native-comeback`（含 Go 夹具）改动前基线 **5/6**，既有失败 `active small and large cycles preserve bonus, expiry, ordered days and claim shortcut`（测试期望新文案 `回归类型：…` 而当前实现文案为 `… · 离开 N 天`，属既有断言漂移）；改后同为 5/6 同用例失败。
- 未开启、未触发、领取成功、拒绝、传输、DTO 用例改后仍通过；活动进行中文案经对比图真实渲染核对保留全部原字段/天数/奖励预览与领取按钮。
- `node node_modules/@typescript/native/bin/tsc --noEmit` 通过；两个改动文件 ESLint `--max-warnings=0` 与 Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/native-comeback-before-after/comparison.png`
- 4 组：回归活动未开启 / 未触发 / 小回归进行中 / 回归签到领取奖励。左右为同一 Go 夹具响应改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。活动页 `bar:false` 不挂五常驻底栏；领取页默认五常驻底栏。

## 提交

- 功能提交见本轮 main 提交（范围：`src/response/comeback/native/res.ts`、`src/response/comeback/nativeClaim/res.ts`、本记录）。
