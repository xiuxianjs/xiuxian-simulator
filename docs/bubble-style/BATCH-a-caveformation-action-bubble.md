# 洞府阵法激活/移除结果气泡（A 组）

本轮属于 A 组第二十八批：`caveFormation/activate` 与 `caveFormation/remove` 的成功回执迁移到 `buildBubble`（失败/用法分支保留原样）。

## 已改造

- `src/response/caveFormation/activate/res.ts`（`/激活阵盘 …`）成功：标题 `激活成功` ✅ + 引用块保留完全相同的三态文案（`created` `you successfully…`、`refreshed` 续期、`replaced` 替换）+ 页脚 `洞府阵法`（`/洞府阵法`）、`万宝楼`（`/商店 万宝楼`）。
- `src/response/caveFormation/remove/res.ts`（`/移除阵法 …`）成功：标题 `移除成功` ✅ + 引用块原句 `你已移除【${result.name}】。` + 同一页脚（两按钮顺序不变）。
- 未改：`caveFormationKeyword` 解析、`cave-formations.activate/remove` 参数 `{ keyword }`、三态/移除结果解析校验、`adviceRenderer + sendMiddlewareReply` 的失败/用法回执（`withBusinessRecovery`、标题兜底 `激活阵盘/移除阵法`、`'footer'` 模式）与 catch 提示、`logger.error`。

## 测试更新

- `test/cave-formation-presentation.test.mjs` 对 `activate`/`remove` 成功行原先整节点 `deepEqual(comparable, before)` 快照；改为语义断言：`bubbleSemantics(comparable)` 文本必须出现移除提示（包含 `你已移除`）或激活阵法名，且 `commands` 必含 `/洞府阵法` 与 `/商店 万宝楼`；其它情况（`info` 的旧分支/失败分支）仍走原深比较，未放宽。

## 验证

- `--filter=cave-formation-presentation`（含 Go 夹具）→ 4 项中 2 通过、2 既有失败（`withoutExpectedAdvice` 对 `info` 成功空列表 / 列表故障行期望 advice 数 1 实际 0）；改动前 worktree 同滤镜同为 2/4 且失败用例一致。
- 临时把上述用例循环过滤为仅 `activate`/`remove` 成功行（跳过 `info`、跳过非成功）验证 → 该用例通过（余 1 个独立的既有 `formation list faults` 失败），随后恢复原过滤条件。
- `--filter=cave-formation-recovery --offline` → 62/63，1 个既有失败（`洞府阵法按层展示…` 的储物袋文案 `上架中：×2` 快照漂移），与改动前 worktree 62/63 同用例一致。
- `node node_modules/@typescript/native/bin/tsc --noEmit` 通过；两个改动文件 ESLint `--max-warnings=0` 与 Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/caveformation-action-before-after/comparison.png`
- 2 组：移除阵法（隐息）、激活阵盘续期（隐息）。左右为同一 Go 夹具响应经改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮（五常驻底栏）。

## 提交

- 功能提交见本轮 main 提交（范围：`src/response/caveFormation/activate/res.ts`、`src/response/caveFormation/remove/res.ts`、`test/cave-formation-presentation.test.mjs`、本记录）。
