# 仇人列表气泡（A 组）

本轮属于 A 组第三十七批：`enemy` 的成功列表页迁移到 `buildBubble`（失败/异常分支保留原样）。

## 已改造

- `src/response/enemy/res.ts`（`/仇人`）成功：
  - 空列表：标题 `仇人` + 引用块 `最近7天无人打劫你，天下太平。` + 页脚 `打劫记录`（`/打劫记录`）。
  - 非空列表：标题 `近7日共 ${enemies.length} 位仇人`；每位仇人一个引用块，对象行为 `**${enemy.name}**`（旧 `【序号】名称` 手写行取消序号），事实行保留 `${普通被打|打劫}${totalAttacks}次 最近${lastAttackTime}`、每条战报 `#id 状态文案`、满足 `counterDeadline && canCounterAttack` 时的 `截止：${time}`。
  - 行内动作保持原顺序：始终 `打劫`（`/打劫 ${uid}`），旧式无 reports 的 `回击`（`/回击 ${lastLogId}`，unshift 到最前），有 reports 时每个 `canCounterAttack` 战报追加 `免费反击 #id`（`/回击 ${id}`）；不满足条件的战报（如 #13）不出回击按钮。
  - 页脚始终 `打劫记录`（`/打劫记录`）。
  - 未改：`pvp.enemies` 参数 `{}`、`parseBackendEnemies` 校验、`sendFailure`（标题 `仇人` + 同页脚）与 catch 的 `获取仇人列表失败，请稍后再试`。
  - 移除迁移后未使用的 `createQuoteMarkdown` 导入。

## 测试更新

- `test/pvp-queries-presentation.test.mjs` 中 `enemies` 成功行原先 `deepEqual(normalizeLegacyTime(actual), old)` 的整节点快照替换为语义断言：每位仇人（有 `name` 时）名字出现、`/打劫 ${uid}` 出现；有 reports 时每条 `#id 状态` 出现且仅 `canCounterAttack` 的战报出现 `/回击 ${id}`；无 reports 时出现 `/回击 ${lastLogId}`；始终含 `/打劫记录`。旧式 `deepEqual(normalizeLegacyTime(actual), old)` 不再保留。服务端为匿名仇人填充的默认名不在原始 `row.result.data` 中，故名字断言仅在 `enemy.name` 为真时执行。

## 验证

- `--filter=pk-report-presentation`（含 Go 夹具）→ **3/3 通过**（其中两条 enemies 用例断言 `/回击 11`、`/回击 12`、无 `/回击 13`、`/打劫 2`、`#13 反击进行中，等待本场结果`、旧式保留 `/回击 11` 且无 `免费反击`，改后均通过；本测试未改）。
- `--filter=pvp-queries-presentation`（含 Go 夹具）：改动前 HEAD 上该测试已是 **1/2**、失败在 `enemies` 旧 `deepEqual` 断言（先前批次已改变其节点布局）；改后仍 1/2，但 `enemies` 语义断言全部通过，失败后移到同文件 `shaqi` 排行榜分支的既有断言（`第N名 … · 煞气…`，非本批修改范围）。
- `node node_modules/@typescript/native/bin/tsc --noEmit` 通过；`enemy/res.ts` ESLint `--max-warnings=0` 与 Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/enemy-list-before-after/comparison.png`
- 1 组：仇人列表（新式两条战报（可反击/进行中）+ 旧式无 reports 仇人；两位仇人）。左右为同一夹具改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮（五常驻底栏）。

## 提交

- 功能提交见本轮 main 提交（范围：`src/response/enemy/res.ts`、`test/pvp-queries-presentation.test.mjs`、本记录）。
