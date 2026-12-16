import { FormatGui } from "../../utils/messageHelper.js";
import { appendMiddlewareAdvice } from "../middlewareReply.js";
import { realmGrowthTips } from "../businessRecovery.js";
import { Format } from "alemonjs";

//#region src/response/access/secondLayer.ts
function sendSecondLayerLockedPage(params) {
	const md = Format.createMarkdown();
	const targetBid = typeof params.bid === "string" ? params.bid : params.bid === void 0 ? void 0 : String(params.bid);
	md.addText(`状态：当前境界为${params.realmName}`).addNewline();
	md.addText("需要：达到练气二层及以上").addNewline();
	md.addText("路径：提升境界后重新进入当前功能");
	appendMiddlewareAdvice(md, realmGrowthTips());
	params.message.send(FormatGui({
		isPrivate: params.isPrivate,
		bid: targetBid,
		title: params.title,
		content: md,
		footer: [[{
			label: "我的境界",
			command: "/我的境界"
		}]]
	}));
}

//#endregion
export { sendSecondLayerLockedPage };