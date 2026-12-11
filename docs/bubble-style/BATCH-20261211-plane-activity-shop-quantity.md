# 时空商店批量兑换

- 时空商店支持按份数批量兑换：`/时空活动 兑换 <商品id>` 为 1 份，`/时空活动 兑换 <商品id> <份数>` 为 N 份。份数非正整数（0、负数、小数、文字）统一给固定提示「说明：份数需为正整数」，不回显玩家原始输入，并保留「时空商店」「返回时空活动」入口。
- 商店行按剩余份数给入口：`remaining >= 1` 显示「兑换」（1 份）；`remaining > 1` 额外显示「兑换 N 份」（N = remaining），指令形如 `/时空活动 兑换 <id> <N>`。`remaining = 1` 时不出现批量按钮。灵晶、道晶商品同样只走「预览 → 确认」两步，不新增免确认一键购买。
- 预览气泡（confirmBubble）改为按份数展示：目标区 `物品：<名称> ×<item.quantity × 份数>`、`份数：<份数> 份，兑换后剩 <remaining - 份数> 份`；代价区 `⚠️ 单价：<unitPrice> <币种>`、`⚠️ 合计：<total> <币种>`、`⚠️ 余额：<balance> → <balance - total>`；按钮「确认兑换」，返回「时空商店」。
- 成功气泡（resultBubble）费用显示服务端 `paid`（批量时为合计），奖励行按服务端 `items` 展示（服务端已按 item.quantity × 份数发放）。
- 旧服务端兼容：1 份请求沿用原请求体 `{period, product}`，不带 `quantity`，避免旧服务端严格请求体拒绝；N 份才携带 `quantity`。预览响应缺 `quantity`/`unitPrice`/`total` 时按 1 份回退、`unitPrice = product.price`、`total = unitPrice × 份数`，不崩溃、不出现 NaN/undefined。
- 按钮指令均 ≤ 80 Unicode 字符，沿用 `src/response/presentation` 现有组件与排版，未新增装饰 emoji、依赖或免确认入口。

对照图保存在仓库外的 `bubble-style-mockups/plane-activity-shop-quantity-20261211/comparison.png`。改前、改后两栏的文案均取自 AlemonJS 离线用例真实消息节点（改前为 HEAD 处理器、改后为本次处理器），覆盖商店列表、1 份预览与 3 份预览。仓库只提交代码与本记录，图片不进入仓库。
