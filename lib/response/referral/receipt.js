import { isPrivateEvent } from "../../utils/privateEvent.js";
import { FormatGui } from "../../utils/messageHelper.js";
import { getCommandBusinessErrorMessage } from "../../utils/commandError.js";
import { useMessage as useMessage$1 } from "../../utils/useMessage.js";
import { appendMiddlewareAdvice, sendMiddlewareReply } from "../middlewareReply.js";
import { referralRecoveryTips } from "../referralRecovery.js";
import { withBusinessRecovery } from "../businessRecovery.js";
import { adviceRenderer } from "../feedbackRenderer.js";
import { Format } from "alemonjs";

//#region src/response/referral/receipt.ts
const backToReferral = {
	label: "返回邀请码",
	command: "/邀请码"
};
const viewInvitees = {
	label: "查看我的邀请",
	command: "/我的邀请"
};
function referralRefusal(e, operation, title, status) {
	const [message] = useMessage$1(e);
	const render = async (reply) => {
		if (reply.rawLines || reply.nav || reply.treasureEffects || reply.shortages?.length || reply.blocks?.length) {
			await sendMiddlewareReply(e, {
				...reply,
				title,
				buttons: [...reply.buttons, ...!reply.buttons.some((button) => button.command === backToReferral.command) ? [backToReferral] : []]
			}, "footer", true);
			return;
		}
		const content = Format.createMarkdown().addText(`状态：${status(reply.text)}`).addNewline();
		if (reply.heading) content.addBold(reply.heading).addNewline();
		content.addText(reply.text);
		if (reply.quote) content.addNewline().addBlockquote(Format.createMarkdown().addText(reply.quote));
		appendMiddlewareAdvice(content, reply.advice);
		await message.send(FormatGui({
			isPrivate: isPrivateEvent(e),
			bid: e.UserId,
			title,
			content,
			footer: [reply.buttons.filter((button) => button.command !== backToReferral.command), [backToReferral]]
		}));
	};
	return {
		render: adviceRenderer(render),
		handleError: async (error) => {
			const reason = getCommandBusinessErrorMessage(error);
			if (reason === void 0) return false;
			await render(withBusinessRecovery(operation, {
				title,
				heading: "",
				text: reason,
				buttons: [],
				advice: []
			}));
			return true;
		},
		fallback: (text) => render({
			title,
			heading: "",
			text,
			buttons: [],
			advice: referralRecoveryTips(operation, text).map((tip) => ({
				command: tip.command,
				description: tip.description
			}))
		})
	};
}

//#endregion
export { backToReferral, referralRefusal, viewInvitees };