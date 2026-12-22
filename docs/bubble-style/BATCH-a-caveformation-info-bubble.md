# 我的洞府 · 阵法气泡（A 组）

本轮属于 A 组第六十批：`caveFormation/info` 的成功（有生效阵法）页迁移到 `buildBubble`（空列表/失败/异常分支保持原样）。

## 已改造

- `src/response/caveFormation/info/res.ts`（`/洞府阵法`）成功：
  - 空列表仍走原 `FormatGui` + `appendMiddlewareAdvice(withBusinessRecovery('cave-formations.list',{title:'',heading:'',text:'暂无生效中的洞府阵法',…}).advice)`。
  - 有生效阵法：原每条 `md.addBlockquote(quote)`（`【categoryLabel】formationName` + `替换`/`移除` 行内按钮 + newline + `剩余 remainingText` + 每行 `effectText`）改为 `buildBubble`（`title: '我的洞府 · 阵法'`、`isPrivate: e.isPrivate ?? e.name.startsWith('private.')`、`bid`）：
    - 每项 `section.lines = [\`【${categoryLabel}】${formationName}\`, \`剩余 ${remainingText}\`, ...item.effectText.split('\n')]`；
    - `section.actions = [{ label: markdownButtonLabel('替换'), command: commandText('/储物袋 道具 其它 洞府阵法'), autoEnter: false }, { label: markdownButtonLabel('移除'), command: commandText(\`移除阵法 ${formationName}\`), autoEnter: false }]`（命令与原 button data 相同，仍在引用块内，顺序改到事实行之后）。
  - 页脚保留：`返回洞府`（`/我的洞府`，`autoEnter:false`）、`我的阵法`（`/储物袋 道具 其它 洞府阵法`，`autoEnter:false`）。
  - 未改：`cave-formations.list` 参数 `{}`、`parseBackendCaveFormations` 校验、`renderFailure`/`withBusinessRecovery` 失败路径与 catch 的 `获取洞府阵法失败，请稍后重试。`、logger；`renderFailure` 改块体满足 `implicit-arrow-linebreak`。

## 测试更新

- `test/framework/cave-formation-recovery.test.ts` 中唯一顺序相关断言：原 `/【隐匿阵】隐息阵 ‹替换›\s*‹移除›\n> 剩余 1小时59分\n> 原实际效果/` 改为新气泡顺序 `/【隐匿阵】隐息阵\s*\n>\s*剩余 1小时59分\s*\n>\s*原实际效果\s*\n>\s*‹替换›\s*‹移除›/`。其余断言（按钮 `MD.button` 的 `data`/`autoEnter:false` 顺序、`/我的洞府`、`bag` 命令等）未改并通过。

## 验证

- `--filter=cave-formation-recovery`（框架，63 用例）改动前 HEAD 基线 **62/63**，改后同 **62/63**；唯一失败是既有 `洞府阵法按层展示，替换和我的阵法同去可用阵法` 的后段 `数量：×1 · 品级：未知 · 境界：未知` 断言（基线同样失败，非本批引入）；前段新布局断言与其后的按钮/命令断言均通过。
- 同源夹具（`cave-formation-recovery.test.ts` 的 `formation` + `categoryLabel:'隐匿阵'` + `remainingText:'1小时59分'`）改动前（b7c71c03）/改动后真实路由输出 `bubbleSemantics` **深度相等**（text 34/34，commands 8/8）。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试与 Go 夹具，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/caveformation-info-before-after/comparison.png`
- 1 组：我的洞府 · 阵法（隐匿阵 · 隐息阵：替换/移除、剩余 1小时59分、原实际效果；页脚 返回洞府/我的阵法）。左右为同一夹具改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮（五常驻底栏）。

## 提交

- 功能提交见本轮 main 提交（范围：`src/response/caveFormation/info/res.ts`、`test/framework/cave-formation-recovery.test.ts` 布局断言、本记录）。
