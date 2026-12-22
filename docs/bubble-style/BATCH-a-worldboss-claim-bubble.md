# 领取凶兽奖励气泡（A 组）

本轮属于 A 组第五十六批：`worldBoss/claim` 的成功领取回执迁移到 `buildBubble`（失败/异常分支保留原 `FormatGui`）。

## 已改造

- `src/response/worldBoss/claim/res.ts`（`/领取凶兽奖励`）成功：
  - 原手写 md 改为 `buildBubble`：`title: '领取凶兽奖励'`，`header` 保留 `返回`（`/凶兽`），`footer` 保留 `凶兽信息`（`/凶兽`）。
  - 单一事实块 `lines`：`✅ 凶兽奖励领取成功`；每条 item 依次 `${bossDate} · ${stageName} · ${tierName}`、`→ ${灵石 ×N、灵晶 ×N}`（仅 >0 项，`formatNumber` 原逻辑）；`items.length > 1` 时追加 `【合计】` 与 `灵石 ×totalStone、灵晶 ×totalCrystal`（仅 >0 项，`formatNumber`）。
  - 未改：`world-boss.reward-claim` 参数 `{}`、`parseWorldBossClaimAll` 校验、`sendFailure` 旧 `FormatGui`（`title:''` 等）与 `loaded.handled`、catch 的 `error.message || '领取奖励失败'`。

## 验证

- `--filter=world-boss-claim-presentation`（含 Go 夹具 8 行）：改动前 HEAD 基线 **2/3**（既有失败 `active, empty and fatal partial settlement failures keep original plain messages` 的 `historical config unavailable` 辅助断言），改后同 **2/3** 同失败；成功用例 `partial and complete claims retain original item details, totals and navigation`（逐 item 详情/灵石灵晶/合计/`/凶兽` 命令）改后通过。
- 同源 Go 夹具多日合计与单条两条成功回执：改动前（b7c71c03）/改动后真实路由输出 `bubbleSemantics` **深度相等**（text 92/92、47/47；commands 6/6）。（首轮移植遗漏了 `→ ` 前缀，已按对比校验修复后再验证。）
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/worldboss-claim-before-after/comparison.png`
- 2 组：凶兽奖励多日合计（两条 item + 【合计】）、单条（伤害档）。左右为同一 Go 夹具响应改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮（五常驻底栏）。

## 提交

- main：`06f5e715`（Optimize world boss reward claim bubble，已推送；本行记录为后续文档补充提交）。
