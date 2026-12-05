import { isPrivateEvent } from "../../utils/privateEvent.js";
import { FormatGui } from "../../utils/messageHelper.js";
import { section } from "../presentation/sections.js";
import "../presentation/index.js";
import { useMessage as useMessage$1 } from "../../utils/useMessage.js";
import { parsePKAssetKind, parsePKCommandInteger, parsePKHiding, pkAssetLabels } from "../../api/bot/pk-management.js";
import { selects } from "../config.js";
import { runRobotBusiness } from "../robotBusiness.js";
import { Format, onResponse, useEvent } from "alemonjs";

//#region src/response/pkHiding/res.ts
const title = "我的洞府 · 仓库";
const back = {
	label: "返回洞府",
	command: "/我的洞府",
	autoEnter: false
};
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [, next] = useEvent();
	const isPrivate = isPrivateEvent(e);
	const args = e.MessageText.replace(/^(!|！|\/|#|＃)?(?:洞府仓库|隐藏物品)\s*/, "").trim().split(/\s+/).filter(Boolean);
	const assetKind = parsePKAssetKind(args[0]);
	const cursor = parsePKCommandInteger(args[1], 0);
	const send = async (text) => {
		const footer = isPrivate && assetKind && cursor !== null ? [{
			label: "刷新仓库",
			command: `/洞府仓库 ${pkAssetLabels[assetKind]} ${cursor}`
		}, back] : [back];
		await message.send(FormatGui({
			isPrivate,
			bid: e.UserId,
			title,
			content: Format.createMarkdown().addText(text),
			footer
		}));
	};
	try {
		const result = await runRobotBusiness(e, "pvp.pk-hiding", {
			private: isPrivate,
			assetKind: assetKind ?? "",
			cursor: args.length > 2 ? null : cursor
		}, parsePKHiding, next, (reply) => send(reply.text));
		if (result.handled) return;
		if (!isPrivate) {
			await send("洞府仓库仅限私聊，请私聊机器人发送 /洞府仓库。");
			return;
		}
		const data = result.data;
		const label = pkAssetLabels[data.assetKind];
		const md = Format.createMarkdown().addText(`容量：已用 ${data.view.used}/${data.view.capacity} 格`).addNewline().addText("说明：隐藏物品可防打劫，仍可正常使用。");
		if (assetKind !== data.assetKind || cursor === null || args.length > 2) throw new Error("洞府仓库回执与请求不一致");
		let hasQuantityInput = false;
		for (const row of data.items) {
			const actions = [];
			const command = `/设置隐藏 ${label} ${row.assetId} p${cursor} `;
			const limit = row.settableQuantity;
			if (data.assetKind === "item" && limit !== void 0 && limit > 0) {
				actions.push({
					label: "调整数量",
					command,
					autoEnter: false
				});
				hasQuantityInput = true;
			}
			for (const quantity of [1, 10]) if (limit !== void 0 && quantity <= limit && quantity !== row.hiddenQuantity) actions.push({
				label: `隐藏至${quantity}份`,
				command: command + quantity
			});
			if (row.hiddenQuantity > 0) actions.push({
				label: "取消隐藏",
				command: command + "0"
			});
			md.addNewline().addBlockquote(section({
				title: row.name,
				id: row.assetId,
				lines: [
					`数量：库存 ${row.quantity} · 已隐藏 ${row.hiddenQuantity} · 争夺暂存 ${row.heldQuantity}`,
					...data.assetKind === "item" && limit !== void 0 && limit > 0 ? [`可设数量：1～${limit} 份`] : [],
					...row.protectionText ? [row.protectionText] : []
				],
				actions
			}));
		}
		if (!data.items.length) md.addNewline().addText("本类暂无物品。");
		if (hasQuantityInput) md.addNewline().addText("点「调整数量」后，填写要隐藏的总份数并发送。");
		const categories = Object.entries(pkAssetLabels).map(([key, label]) => ({
			label,
			selected: key === data.assetKind,
			command: `/洞府仓库 ${label}`
		}));
		const cursorNav = data.nextCursor === void 0 ? void 0 : { nextCommand: `/洞府仓库 ${label} ${data.nextCursor}` };
		await message.send(FormatGui({
			isPrivate: true,
			bid: e.UserId,
			title,
			content: md,
			cursorNav,
			footer: [categories, [back]]
		}));
	} catch {
		await send("读取洞府仓库失败，请稍后刷新。");
	}
});

//#endregion
export { res_default as default };