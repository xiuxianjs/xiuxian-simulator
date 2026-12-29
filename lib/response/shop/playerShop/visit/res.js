import { FormatGui, createQuoteMarkdown } from "../../../../utils/messageHelper.js";
import { useMessage as useMessage$1 } from "../../../../utils/useMessage.js";
import { resolveRobotTargetFromArg } from "../../../../utils/targetUid.js";
import { selects } from "../../../config.js";
import { runRobotBusiness } from "../../../robotBusiness.js";
import { appendCurrencyCardToMd } from "../../../../utils/currencyCardHelper.js";
import { parsePlayerShopBubble } from "../../../../api/bot/player-shop-visit-query.js";
import { Format, onResponse, useEvent, useMention } from "alemonjs";

//#region src/response/shop/playerShop/visit/res.ts
/** 共享导航 */
const SHOP_HEADER = [
	{
		label: "小店列表",
		command: "/小店"
	},
	{
		label: "我的小店",
		command: "/我的小店"
	},
	{
		label: "珍宝楼",
		command: "/珍宝楼"
	}
];
/**
* 逛店指令（查看他人店铺）
* - 指令格式：/逛店 用户UID/@目标 [页码]
* - 展示该玩家的店铺信息和在售物品
*/
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [mention] = useMention();
	const bid = e?.UserId;
	const isPrivate = e.isPrivate ?? false;
	const [, next] = useEvent();
	const m = (e.MessageText ?? "").trim().match(/逛店\s+(\S+)(?:\s+(\d+))?/);
	const page = m?.[2] ? Math.max(1, Number(m[2])) : 1;
	const back = [{
		label: "返回小店列表",
		command: "/小店"
	}, {
		label: "返回珍宝楼",
		command: "/珍宝楼"
	}];
	const sendFailure = async (text) => {
		const missing = text.includes("尚未开店");
		const invalid = text.includes("请指定") || text.includes("请提供");
		const status = missing ? "暂无店铺" : invalid ? "请指定店主" : "加载失败";
		const retry = !missing && !invalid && m && /^\d+$/.test(m[1]) ? [{
			label: "刷新本页",
			command: `/逛店 ${m[1]} ${page}`,
			autoEnter: false
		}] : [];
		await message.send(FormatGui({
			isPrivate,
			bid,
			title: "逛店",
			content: Format.createMarkdown().addText("状态：" + status).addNewline().addText(text),
			footer: [...retry, ...back]
		}));
	};
	try {
		const target = m ? await resolveRobotTargetFromArg(m[1], mention) : null;
		const result = await runRobotBusiness(e, "player-shop.visit", {
			mode: m ? "visit" : "usage",
			target,
			page: String(page),
			projection: "bubble"
		}, parsePlayerShopBubble, next, async (reply) => {
			await sendFailure(reply.text);
		});
		if (result.handled) return;
		const { shop, items: listings, pagination, currencies } = result.data;
		const contentMd = Format.createMarkdown();
		const stale = listings.length === 0 && page > pagination.totalPages && pagination.totalPages > 0;
		const status = stale ? "本页已失效" : !listings.length ? "暂无在售商品" : shop.activeListings === void 0 ? "在售商品" : "在售 " + shop.activeListings + " 件";
		contentMd.addText("状态：" + status).addNewline();
		contentMd.addText("店铺：" + shop.shopName + (shop.shopId ? " #" + shop.shopId : "")).addNewline();
		contentMd.addText(`店主：${shop.ownerName} #${shop.userId}`).addNewline();
		contentMd.addText("等级：" + shop.levelName + (shop.level === void 0 ? "" : "（Lv." + shop.level + "）")).addNewline();
		contentMd.addText(`热度：${shop.heatScore} · 成交：${shop.totalSales}笔`).addNewline();
		appendCurrencyCardToMd(contentMd, currencies);
		if (shop.description) contentMd.addBlockquote(Format.createMarkdown().addText(`${shop.description}`));
		if (listings.length === 0) {
			if (stale) back.unshift({
				label: "查看末页",
				command: `/逛店 ${shop.userId} ${pagination.totalPages}`
			});
			contentMd.addNewline();
		} else listings.forEach((it) => {
			const canBuy = it.canPurchase;
			const lines = [`【${it.itemCategoryLabel}】 ${it.itemName} #${it.listingId} ×${it.quantity}`];
			if (it.attributeText) lines.push(`属性：${it.attributeText}`);
			lines.push(`单价：${it.unitPriceAmount} ${it.currencyName}`);
			contentMd.addBlockquote(createQuoteMarkdown(lines, canBuy ? [{
				label: "购买",
				command: `/选购 ${it.listingId}`,
				autoEnter: false
			}] : []));
		});
		const { currentPage, totalPages } = pagination;
		message.send(FormatGui({
			isPrivate,
			bid,
			title: `逛店 - ${shop.shopName}`,
			header: SHOP_HEADER.slice(1, 2),
			content: contentMd,
			footer: back,
			nav: listings.length ? {
				current: currentPage,
				total: totalPages,
				command: `/逛店 ${shop.userId} {page}`,
				autoEnter: false
			} : void 0
		}));
	} catch {
		await sendFailure("获取店铺信息失败，请稍后再试");
	}
});

//#endregion
export { res_default as default };