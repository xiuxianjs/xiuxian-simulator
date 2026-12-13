# 劫云榜「可观望 / 可捣乱」筛选

`/劫云榜 [页码] [全部|可观望|可捣乱] [UID n|道号 x]` 三段参数均可省略；`/搜索劫云 UID n`、`/搜索劫云 道号 x` 仍等价于 `/劫云榜 1 …`。非法组合（如 `/劫云榜 可观望 可捣乱`、`/劫云榜 UID 123 可观望`）与非法页码继续返回原固定错误气泡「劫云查询无效。」。

筛选词映射：可观望 → `watch`，可捣乱 → `disrupt`，全部或缺省 → 不带筛选。机器人只把筛选值透传给 `tribulation.public` 业务入参与 HTTP `GET /tribulation-events?filter=`，可观望 / 可捣乱资格仍只由服务端 `participationOpen` / `interactionOpen` 决定，机器人不推断。

气泡顶部固定三个筛选入口「全部劫云 / 可观望 / 可捣乱」，切换筛选回到第 1 页并保留 UID 或完整道号搜索；页脚「刷新 / 我的劫云」；分页仍只用 `nav`。标题按当前筛选显示「劫云榜」「劫云榜 · 可观望」「劫云榜 · 可捣乱」。筛选后空列表按当前筛选显示文案：可观望 →「当前没有匹配的可观望渡劫事件。」，可捣乱 →「当前没有匹配的可捣乱渡劫事件。」，「全部」沿用既有的可观望文案；空列表仍保留三个筛选入口以便一键切回全部，且不伪造下一页。`/观望渡劫` 详情气泡不变。

按钮预算：`/劫云榜 1 可观望 道号 ` 前缀为 14 个 Unicode 字符，道号 ≤ 66 字符时仍在 80 以内；最大合法 UID（`/劫云榜 1 可观望 UID 9007199254740991`）为 31 字符。旧实现前缀为 10 字符，超长道号与新前缀的边界已用 `[...command].length` 固定在测试中，不截断、不补齐。

验证：`node node_modules/@typescript/native/bin/tsc --noEmit` 无错误；ESLint 对本批 `src` 文件 `--max-warnings=0` 通过；`node tools/run-framework-tests.mjs --filter=public-tribulation --offline` 21 项、`--filter=tribulation --offline` 58 项、`--filter=expose-public-tribulation --offline` 1 项通过；`test/public-tribulation.test.ts`（历史 `.test.ts`，未登记在 `test/framework/migrated-files.json`，需手动运行）19 项通过。离线用例不覆盖真实 QQ 渲染与真实服务端筛选排序。

`--filter=expose --offline` 存在与本批无关的既有失败：`test/framework/expose.test.ts` 的「server failure」场景 5 秒超时（`src/api/core/client.ts` 对 502/503/504 查询重试延迟 6 秒），临时回退本批改动后同样失败。

改前 / 改后对照图位于仓库外 `bubble-style-mockups/tribulation-list-filter-20261213/comparison.png`（同目录另有 `comparison.html`、`render-data.json`、`gen_mockup.py`）。两侧文案取自真实 `runPublicTribulationCommand` + `renderTribulationPanel` 的渲染节点，改前列用 `git show HEAD` 的旧实现渲染同一份夹具数据。
