# 悟道选择与结果气泡（A 组）

本轮属于 A 组第七十七批：`skillBook/wudao` 的未选属性提示与悟道成功结果迁移到 `buildBubble`（参数错误/失败/异常分支保持原 `sendMiddlewareReply`）。

## 已改造

- `src/response/skillBook/wudao/res.ts`（`/悟道 <bookId> [属性名]`）成功：
  - 未选择属性提示：`buildBubble({isPrivate,bid,title:'',sections:[{title:'悟道', lines:['目标功法：【skillBookName】', '将消耗：悟道石 x1（当前拥有：N）', '选择属性后消耗悟道石×1', '可选"上限属性"：', ...available.map(cfg => \`• ${label}：${currentMaxText}${suffix} / ${templateMaxText}${suffix}\`)]}], footer: buildAttrButtons(userSkillBookId, labels)})`；
  - 已选择属性结果：`buildBubble({isPrivate,bid,title:'',sections,footer:successFooter})`，首块 `title:'悟道成功'`，`lines = ['功法：【…】', '属性：label', '上限提升：+growthText suffix', '当前上限：newMaxText suffix / templateMaxText suffix', '剩余悟道石：remaining']`；
    - `remaining === 0` 时 `skillInventoryRecoveryTips('skill-books.wudao','悟道石不足')`，否则 `newMax === templateMax` 时 `skillInventoryRecoveryTips('skill-books.wudao','该属性已达到模板约定上限')`，每条 tip → `{lines:[tip.description], actions:[{label: tip.command.replace(/^\//,''), command: tip.command}]}`（等价原 `appendMiddlewareAdvice`）；
    - `successFooter` 原条件：`data.remaining===0 ? 核对悟道条件 : 继续悟道`（`/悟道 ${userSkillBookId}`）、`查看功法`（`/查看功法 ${userSkillBookId}`）。
  - 未改：`extractArgs`/参数段数/正整数 `validBookId` 校验（`parts.length > 2 || (skillBookIdStr && !validBookId)` 的参数错误文案）、`skill-books.wudao` 参数 `{ bookId: skillBookIdStr || null, label: chosenLabel }`、全部内联 decode 校验（bookId、options、result 数值/边界/模板上限）、`feedback`（`withBusinessRecovery('skill-books.wudao', safeReply)` + 刷新提示 `/悟道 ${skillBookIdStr}` 条件追加）、catch 的 `悟道结果未获完整确认，请先核对当前上限、悟道石与原回执。`；移除未用的 `appendMiddlewareAdvice`/`FormatGui`/`Format` 导入，新增 `buildBubble`。

## 验证

- `--filter=skill-wudao-recovery`（框架 83 用例）→ **83/83 通过**（覆盖悟道 100% 上限/不足/部分/失败/恢复/参数/结构化反馈等；未改测试）。
- `--filter=skill-wudao-presentation` 本次在 `goTestFixture` 的 Go 夹具阶段返回非零（输出包含 Go 请求日志，尚未进入业务断言），未取得测试数字；未改该测试。
- 同源夹具（`skill-wudao-recovery.test.ts` 的 `options` / `resultData`）未选属性提示与悟道成功两条回执改动前（b7c71c03）/改动后真实路由输出 `bubbleSemantics`：**两组深度相等**（text 71/71 commands 6/6；text 113/113 commands 8/8，含属性按钮与上限圆满建议）。
- `tsc --noEmit`、改动文件 ESLint `--max-warnings=0`、Prettier 通过。
- 离线真实路由/消息节点测试，不代表 QQ 实机投递。

## 对比图

- `D:/data/alemone/bubble-style-mockups/skillbook-wudao-before-after/comparison.png`
- 2 组：悟道 · 选择属性（目标功法、消耗悟道石、当前拥有、可选上限属性列表及各属性按钮）、悟道 · 成功（功法、属性、上限提升、当前/模板上限、剩余悟道石 + 已圆满建议条 + 继续/查看功法页脚）。左右为同一夹具改动前（b7c71c03）/改动后真实路由消息节点；同目录有 `capture.mjs`、before/after JSON 与 `render.py`。蓝字 `MD.button`、灰框 `BT.group` 普通按钮。

## 提交

- main：`0129cccc`（Optimize skill book wudao bubbles，已推送；本行记录为后续文档补充提交）。
