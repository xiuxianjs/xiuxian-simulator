# 开启礼盒气泡（A 组）

本轮属于 A 组第十二批：`lootbox/open` 迁移到 `buildBubble`。

## 已改造

- `src/response/lootbox/open/res.ts`（`/开启礼盒 <礼盒> [数量] [自选宝物ID]`）：
  - 数量无法解析：`开启礼盒 ❌` + `开启数量无法解析，请核对数量后再操作` + `lootboxRecoveryTips` 恢复建议，保留 `我的礼盒`（`/储物袋 礼盒`，`autoEnter:false`）。
  - 自选参数错误：`开启礼盒 ❌` + 错误原因 + `我的礼盒`。
  - 宝盒自选（`SELECT_TREASURE`）：标题 `宝盒自选`，首块对象行用礼盒名，说明行按 `pill`/`treasure` 分支保留原文；每个候选一个引用块（`名称 ×数量`），行内唯一 `选择`（`/开启礼盒 <lootboxId> 1 <treasureId>`，`autoEnter:false`）；页脚 `返回礼盒`（`/储物袋 礼盒`，`autoEnter:false`）与五常驻底栏。
  - `NO_INPUT` / `NOT_FOUND` / `NOT_OWNED`：`开启礼盒`（未拥有等为 ❌）+ 原文原因 + `我的礼盒` 按钮；`LOAD_FAILED`：`开启失败 ❌` + 服务端原文 + 恢复建议。
  - 成功/失败结果：标题 `开启礼盒` / `开启失败`，按 `result.data.success` 给 ✅/❌，引用块保留 App 生成的全部到账/失败文案原文，行内 `我的礼盒` 不变。
  - 未改：参数切分、`lootboxTreasureArgument` 校验、`lootboxes.open` 请求参数（`lootboxName/openCount/treasureId`）、`App` 的 `parseLootboxOpen`/`lootboxExpectedFailure` 与所有返回码分支、`autoEnter:false` 手动预填语义。

## 验证

- `node tools/run-framework-tests.mjs --filter=lootbox --offline` → **89/89 通过**（`lootbox-recovery.test.ts`、`lootbox-treasure-selection.test.ts` 的打开成功/失败、未拥有、自选预览与选择命令、数量解析与幂等断言全部保留）。
- `node node_modules/@typescript/native/bin/tsc --noEmit` 通过；改动文件 `npx eslint … --max-warnings=0` 与 Prettier 通过。
- 离线真实路由/消息节点测试，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/lootbox-open-before-after/comparison.png`
- 2 组：开启礼盒获得奖励（服务端到账文案保留原样）、宝盒自选预览（两个候选块与选择按钮）。左右为同一夹具改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.ts`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮（五常驻底栏）。

## 提交

- main：`82759237`（Optimize lootbox open bubbles，已推送；本行记录为后续文档补充提交）。
