# 储物袋「上架中」数量标签

## 问题

渠道服玩家 uid 3795 反馈「包里有数量为 0 的丹药」。

根因是字段语义：`user_items.quantity` 是**可用数量**。珍宝楼上架时会把数量从 `quantity` 扣到 0，并把数量记到 `listed_quantity`。机器人储物袋道具/材料只渲染 `quantity`，于是「全部上架」的商品显示成 `数量：×0`，玩家以为丹药丢了。

另一类真正的空行（`quantity=0` 且 `listed_quantity=0`）属于旧残留，由服务端修复清理，机器人侧不参与清理。

## 改法

服务端契约已经就绪，本次只改气泡渲染：

- `src/api/bot/inventory.ts:54` 已校验 `integer(item.listedQuantity)`
- `src/api/schemas/inventory.ts` 已有 `BotInventoryItem.listedQuantity` 类型
- `src/expose/queries.ts` 已透传 `listedQuantity`

因此无契约改动、无路由改动、无 API 解析改动。

改动文件：

| 文件                                           | 行      | 说明                                                           |
| ---------------------------------------------- | ------- | -------------------------------------------------------------- |
| `src/response/storage/newBag/itemFacts.ts`     | 新增    | 共用事实行 `inventoryItemFactLine(item)`，两处复用避免文案漂移 |
| `src/response/storage/newBag/props/res.ts`     | 24、116 | 事实行改为调用共用函数                                         |
| `src/response/storage/newBag/materials/res.ts` | 24、106 | 事实行改为调用共用函数                                         |

规则（两处完全一致）：

- `listedQuantity > 0` → `数量：×{quantity} · 上架中：×{listedQuantity} · 品级：{...} · 境界：{...}`
- `listedQuantity === 0` → **一个字符都不变**，保持 `数量：×{quantity} · 品级：{...} · 境界：{...}`

未改动：路由、API 解析、按钮、分页、返回入口，以及 `lootboxes`/`equipments`/`skillBooks`/`soulArtifacts` 等其它分类。

## 新增事实标签 `上架中：`

- 位置：物品事实行，紧跟 `数量：` 之后、`品级：` 之前。
- 只在 `listedQuantity > 0` 时出现；为 0 时不出现，也不留空位。
- 带标签与冒号，禁止裸值；分隔符只用 `·`，数量前缀只用 `×`，无装饰 emoji。
- **登记位置说明**：`docs/bubble-style/DESIGN.md`（标签表 §5.9）在本仓库**不存在**。本仓库 `docs/bubble-style/` 下只有 `BATCH-*.md` 交付记录，没有 `DESIGN.md`、也没有 `README.md` 或 `INDEX.md` 索引。因此新标签只能登记在本 BATCH 文档中；按要求未新建索引或 README。

## 测试

新增 `test/framework/storage-bag-listed-quantity.test.ts`：

- 用 `alemonjs/testing` 的 `createTestApp`（经 `test/framework/fixture.ts` 的 `gameFixture` 起本地回环 HTTP 后端）运行**真实** `props/res.ts`、`materials/res.ts` 处理器，`useMessage` 与 `FormatGui` 均为真实实现，未伪造。
- 断言 `result.messages[0].nodes` 中实际的 `MD.text` 文本节点，而不是近似文本。

覆盖断言：

- `quantity=0, listedQuantity=1` → 事实行恰为 `数量：×0 · 上架中：×1 · 品级：次品 · 境界：炼气`，且气泡文本含 `上架中：×1`。
- `listedQuantity=0` → 气泡内 `上架中` 出现 0 次，事实行逐字等于改前文案（`数量：×0 · 品级：凡品 · 境界：炼气` 等）。
- 部分上架（`4/6`）→ 顺序固定为 `数量 → 上架中 → 品级 → 境界`。
- 道具与材料两个处理器、私聊与群聊两种场景均覆盖。
- 同时断言按钮与页脚入口未变（`/物品详情 …`、`/服用 …`、`/我`），以及请求仍为 1 次、路径与参数不变。

命令与结果（`--offline`，不需要 Go 夹具）：

| 命令                                                                                | 结果                            |
| ----------------------------------------------------------------------------------- | ------------------------------- |
| `node tools/run-framework-tests.mjs --filter=storage-bag-listed-quantity --offline` | `tests 8 / pass 8 / fail 0`     |
| `node tools/run-framework-tests.mjs --filter=storage-bag-recovery --offline`        | `tests 32 / pass 32 / fail 0`   |
| `node tools/run-framework-tests.mjs --filter=storage --offline`                     | `tests 186 / pass 186 / fail 0` |

**未能运行**：`test/storage-bag-presentation.test.mjs`（用 Go 夹具对比改前处理器快照的迁移保护测试）。Windows 上该测试在 esbuild seam 构建阶段即失败：它把 `path.resolve()` 的裸 Windows 路径直接插进单引号 JS 字符串字面量，`…\xiuxian-simulator\…` 中的 `\x` 触发 `Invalid hexadecimal escape sequence`（esbuild 报 `Syntax error "i"`）。该缺陷**预先存在、与本次改动无关**——失败发生在打包任何业务代码之前，且报错只出现在 `original-api`/`seam:*` 命名空间。

对应 Go 夹具 `internal/httpapi/robot_business_storage_bag_test.go` 建 `game.UserItem` 时未设置 `ListedQuantity`（只设 `Quantity: i`，另有 `UPDATE user_items SET quantity=…`），因此夹具的 `listedQuantity` 恒为 0；在非 Windows 环境下该对比应仍通过。本次改动对 `listedQuantity === 0` 的文案零差异，这一点已由上表新增测试的逐字断言直接覆盖。

## 验证

| 检查                                   | 结果                                                                                                                                                                                                                                       |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `node_modules/.bin/tsgo --noEmit`      | 11 个 error，全部位于**未改动**的既有测试文件（`test/framework/alchemy-v2.test.ts`、`cave-home.test.ts`、`cave-query-recovery.test.ts`、`fishing-standard-shop.test.ts`、`test/helpers/agent-play-message.ts`）；本次新增/改动文件 0 error |
| `yarn lint:fix`                        | exit 0（仅 `package.json` 缺 license 字段的 yarn 告警）                                                                                                                                                                                    |
| `prettier --check` 新增文件            | `itemFacts.ts`、`storage-bag-listed-quantity.test.ts` 通过                                                                                                                                                                                 |
| `prettier --check` 改动的两个 `res.ts` | 报格式问题，但 `git show HEAD:` 的原始版本同样报错，属既有状态，本次未顺带重排以保持最小 diff                                                                                                                                              |

## 改前 / 改后对照图

产物在仓库外：

- `D:\data\alemone\bubble-style-mockups\storage-bag-listed-20261129\before-after.png`
- `D:\data\alemone\bubble-style-mockups\storage-bag-listed-20261129\QQ消息样稿.md`

渲染方式：先用真实处理器跑出该场景的气泡节点（导出 `bubble.json`），再由 `render.py` 转成 HTML、Edge headless 截图。「改前」不是手写文案，而是从真实节点的事实行中删掉本次新增的 ` · 上架中：×N` 片段，即改动前的原文案。

场景（uid 3795）：次品通灵丹 #25795（可用 0／上架中 1，改前 `×0`、改后 `×0 · 上架中：×1`）、清灵丹 #24948（0/0 旧残留，改后由服务端清理，机器人文案不变）、明悟丹 #19583 ×3、元力丹 #16803 ×79、精力丹 #16774 ×92。物品名称、编号、数量、品级与境界均取自该线上场景（#25795/#24948 为三品·金丹初期，#19583/#16803/#16774 为一品·炼气一层），对照图与样稿按此渲染。
