import { isPrivateEvent } from "../../utils/privateEvent.js";
import { FormatGui } from "../../utils/messageHelper.js";
import { buildBubble } from "../presentation/bubble.js";
import { getCommandBusinessErrorMessage } from "../../utils/commandError.js";
import "../presentation/index.js";
import { useMessage as useMessage$1 } from "../../utils/useMessage.js";
import { appendMiddlewareAdvice, sendMiddlewareReply } from "../middlewareReply.js";
import { adviceRenderer } from "../feedbackRenderer.js";
import { cleanLegacyInputFeedback } from "../legacyInputFeedback.js";
import { backToCompanion } from "./queryView.js";
import { Format } from "alemonjs";

//#region src/response/companion/proposalView.ts
const proposalInbox = {
	label: "查看申请",
	command: "/同意道侣"
};
const proposalCandidates = {
	label: "查看结缘候选",
	command: "/结为道侣"
};
function proposalView(event, operation, title) {
	const [message] = useMessage$1(event);
	const frame = {
		title,
		bid: event.UserId,
		isPrivate: isPrivateEvent(event)
	};
	const recovery = operation === "companion.propose" ? proposalCandidates : proposalInbox;
	const footer = [[recovery], [backToCompanion]];
	const send = (sections, actions = footer) => message.send(buildBubble({
		...frame,
		sections,
		footer: actions
	}));
	const pending = (query = false) => send([{ lines: [query ? "状态：加载失败。" : "状态：结果待核对。", "说明：请查看当前道侣关系及申请记录，核对后再决定下一步。"] }]);
	const render = async (raw) => {
		const reply = cleanLegacyInputFeedback(operation, raw);
		if (reply.blocks?.length || reply.rawLines || reply.nav || reply.shortages?.length || reply.treasureEffects) {
			await sendMiddlewareReply(event, {
				...reply,
				title,
				buttons: [...reply.buttons.filter((b) => !footer.flat().some((a) => a.command === b.command)), ...footer.flat()]
			}, "footer", true);
			return;
		}
		const uncertain = /发起道侣申请失败|响应不完整|服务未初始化|服务暂不可用|内部错误|record not found/.test(reply.text);
		const content = Format.createMarkdown().addText(uncertain ? "状态：结果待核对。" : "状态：操作未完成。").addNewline().addText(reply.text);
		if (reply.heading) content.addNewline().addBold(reply.heading);
		if (reply.quote) content.addNewline().addBlockquote(Format.createMarkdown().addText(reply.quote));
		appendMiddlewareAdvice(content, reply.advice);
		const actions = reply.buttons.filter((b) => !footer.flat().some((a) => a.command === b.command));
		if (/没有誓约道具|没有可用的誓约道具/.test(reply.text)) actions.push({
			label: "查看商店",
			command: "/商店"
		});
		if (/双方必须先是好友|灵契值不足/.test(reply.text)) actions.push({
			label: "我的好友",
			command: "/我的好友"
		});
		await message.send(FormatGui({
			...frame,
			content,
			footer: [[...actions, recovery], [backToCompanion]]
		}));
	};
	return {
		frame,
		send,
		pending,
		render: adviceRenderer(render),
		handleError: async (error) => {
			const text = getCommandBusinessErrorMessage(error);
			if (text === void 0) return false;
			await render({
				title,
				heading: "",
				text,
				buttons: [],
				advice: []
			});
			return true;
		}
	};
}

//#endregion
export { proposalCandidates, proposalInbox, proposalView };