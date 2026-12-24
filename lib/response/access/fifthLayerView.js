import { FormatGui } from "../../utils/messageHelper.js";
import { appendMiddlewareAdvice } from "../middlewareReply.js";
import { realmGrowthTips } from "../businessRecovery.js";
import { Format } from "alemonjs";

//#region src/response/access/fifthLayerView.ts
function sendFifthLayerLockedPage(params) {
	const md = Format.createMarkdown();
	const targetBid = typeof params.bid === "string" ? params.bid : params.bid === void 0 ? void 0 : String(params.bid);
	md.addText(`状态：当前境界为${params.realmName}`).addNewline();
	md.addText("需要：达到天书标注的开放境界").addNewline();
	md.addText("路径：查看天书和当前境界要求");
	appendMiddlewareAdvice(md, realmGrowthTips());
	params.message.send(FormatGui({
		isPrivate: params.isPrivate,
		bid: targetBid,
		title: params.title,
		content: md,
		footer: [[{
			label: "天书",
			command: "/天书"
		}], [{
			label: "我的境界",
			command: "/我的境界"
		}]]
	}));
}

//#endregion
export { sendFifthLayerLockedPage };