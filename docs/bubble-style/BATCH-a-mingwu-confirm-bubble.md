# 确认明悟丹气泡（A 组）

本轮属于 A 组第十一批：`mingwudan/confirm` 迁移到 `buildBubble`。

## 已改造

- `src/response/mingwudan/confirm/res.ts`（`/确认明悟丹 <功法模板ID> <数量>`）：
  - 成功（`result.code === 'OK'`）：标题 `明悟丹参悟`（有熟练度收益时带 ✅），引用块 `data.message`、`功法：…`、`当前熟练度：N%`、`本次消耗：明悟丹×N`、`今日剩余：N次`、服务端 `guidanceText`。去掉原 `✨/😔` 装饰前缀，正文事实与数据均保留。
  - `canContinue` 且满足原三个条件（熟练度 <60、剩余次数 ≥ 数量、实际消耗 === 数量）时，页脚保留唯一 `继续服用`（`/确认明悟丹 <ID> <数量>`）；条件变化时保留原 `本次条件已变化…` 提示与 `withBusinessRecovery` 恢复建议，且不出继续按钮（原判断顺序完全一致）。
  - 缺参/非法编号/非法数量/INVALID_USER/INVALID_PARAM/NOT_FOUND 分支改为 `明悟丹参悟` + ❌ 或普通标题的引用块，保留 `选择功法`（`/服用 明悟丹 1`）按钮与 `withBusinessRecovery` 提示文案；`FAILED` 与参数/加载失败的 `sendMiddlewareReply` 分支原样保留。
- 未改：参数解析与拦截顺序、`mingwu.confirm` 的 `mode:'usage'` 预读与真实参数、`App` 的返回码判断、所有既有命令与门槛。

## 验证

- `node tools/run-framework-tests.mjs --filter=pill-confirmation --offline` → **87/87 通过**（含明悟丹成功/条件变化/拒绝/参数错误/幂等与恢复建议断言）。
- `node tools/run-framework-tests.mjs --filter=business-recovery-loops --offline` → **30/30 通过**。
- `node node_modules/@typescript/native/bin/tsc --noEmit` 通过；改动文件 `npx eslint … --max-warnings=0` 与 Prettier 通过。
- 离线真实路由/消息节点测试，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/mingwu-confirm-before-after/comparison.png`
- 2 组：正常结算（可继续）、条件已变化（无继续按钮 + 恢复提示）。左右为同一夹具在改动前（b7c71c03）/改动后真实路由发出的消息节点；同目录有 `capture.ts`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮（五常驻底栏）。

## 提交

- main：`ded55485`（Optimize mingwu pill confirmation bubble，已推送；本行记录为后续文档补充提交）。
