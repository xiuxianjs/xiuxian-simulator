# 切换天工气泡（A 组）

本轮属于 A 组第七十三批：`profession/replaceEquip` 的 LIST 与 OK 成功结果迁移到 `buildBubble`（失败/异常回调保持原 `FormatGui`）。

## 已改造

- `src/response/profession/replaceEquip/res.ts`（`/替换 [列表 page type|工具id]`、`/切换 …`）：
  - `LIST`：
    - `tools.length === 0`：`[{lines:['当前没有可切换的天工工具']}, {lines:['核对已装备、锁定状态、工具分类和装备条件，再选择当前可用工具'], actions:[{label:'储物袋 天工', command:'/储物袋 天工'}]}]`（等价原文本 + `appendMiddlewareAdvice` 的 label=command 去斜杠）；
    - 否则：`[{lines:[tools.some(!canReplace) ? '持有天工' : '可切换天工']}, ...groups]`：每组 `{lines:[\`【${typeName}】\`]}`，每个 tool `{lines:[\`【${id}】${name}-${grade}\`, ...(forgeRequirement ? [realm && level !== null ? \`装备条件：${realm}、锻造 ${level} 级\` : '装备条件：暂不可用'] : [])], actions:[...(canReplace ? [{label:'切换', command:\`/替换 ${id}\`}] : []), {label:'详情', command:\`/物品详情 ${name}\`}]}`（等价原 `addOptions` 顺序）；
    - `title:'切换天工'`、`header` 原 `types.map(typeName => ({label:typeName, selected:typeName===activeType, command:\`/替换 列表 1 ${typeName}\`, autoEnter:false}))`、`nav` 原分页条件/命令（`autoEnter:false`）、`footer: switchFooter(activeType)` 不变。
  - `OK`：`buildBubble({title:'切换天工', sections:[{lines:[\`✅ ${result.data.message}\`, ...(equipment ? [\`装备名称：${name}\`, \`品级：${gradeName}\`, \`类型：${typeName}\`] : [])]}], footer: switchFooter(result.data.equipment?.typeName)})`。
  - 未改：`profession.replace-tool` 参数 `professionToolSwitchInput(e.MessageText)`、`parseProfessionRobotTools` 校验、`response.handled` 失败回调 `FormatGui({isPrivate,bid,title:reply.title,content:…addText(reply.text)})`、`else` 与 catch 的 `替换职业工具失败，请稍后重试` 旧 `FormatGui`（title `''`）；移除未用的 `appendMiddlewareAdvice`/`addOptions` 导入，新增 `buildBubble` 导入。

## 验证

- `--filter=profession-recovery`（框架 113 用例）：改动前 HEAD 基线 **111/113**，改后同 **111/113** 同失败集合（既有两条 `锻造总览简化…` / `炼器师职业页显示天工…` 断言，与本批 `replaceEquip` 无关）；其余覆盖 `/替换`/`/切换` LIST（空/持有/装备中/锁定/境界限制、分类切换分页、`autoEnter:false`、`show` 不存在）、失败与恢复建议均通过。
- `--filter=forge-routing` → **2/2 通过**。
- 同源夹具（`profession-recovery.test.ts` 的 `锻造台` 第 1 页 LIST 数据 + `parseProfessionToolReplace` 的直接 OK 回执）改动前（b7c71c03）/改动后真实路由输出 `bubbleSemantics`：**两组深度相等**（text 52/52 commands 10/10；text 40/40 commands 6/6）。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/profession-replace-equip-before-after/comparison.png`
- 2 组：切换天工 · 列表（可切换天工提示、分类头选中态、寒星炼器台+装备条件、详情按钮/翻页/返回/我的天工）、切换天工 · 成功替换（✅ 已切换消息 + 装备名称/品级/类型 + 返回页脚）。左右为同一夹具改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮。

## 提交

- main：`4d19ac57`（Optimize profession replace tool bubble，已推送；本行记录为后续文档补充提交）。
