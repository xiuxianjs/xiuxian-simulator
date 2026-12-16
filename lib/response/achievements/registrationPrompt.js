import { FormatGui } from "../../utils/messageHelper.js";
import { newcomerArrivalAction } from "../../constants/newcomerGuide.js";
import { Format } from "alemonjs";

//#region src/response/achievements/registrationPrompt.ts
function sendAchievementRegistrationPrompt(message, isPrivate, bid, title) {
	const md = Format.createMarkdown();
	md.addText("状态：尚未踏入仙途").addNewline();
	md.addText("路径：先完成引气入体，再查看成就进度与奖励。");
	return message.send(FormatGui({
		isPrivate,
		bid,
		title,
		content: md,
		footer: [[newcomerArrivalAction]]
	}));
}

//#endregion
export { sendAchievementRegistrationPrompt };