import { isPrivateEvent } from "../../utils/privateEvent.js";
import { FormatGui } from "../../utils/messageHelper.js";
import { getCommandBusinessErrorMessage } from "../../utils/commandError.js";
import { useMessage as useMessage$1 } from "../../utils/useMessage.js";
import { appendMiddlewareAdvice, sendMiddlewareReply } from "../middlewareReply.js";
import { PAGE_SIZE } from "../../constants/common.js";
import "../../constants/index.js";
import { friendRecoveryTips } from "../friendRecovery.js";
import { adviceRenderer } from "../feedbackRenderer.js";
import { Format } from "alemonjs";

//#region src/response/friend/queryView.ts
const backToFriends = {
	label: "返回我的好友",
	command: "/我的好友"
};
const backToSocial = {
	label: "返回社交",
	command: "/更多 社交"
};
const friendRequests = {
	label: "好友申请",
	command: "/好友申请"
};
function friendQueryPage(value, page, parse) {
	const legacy = Array.isArray(value);
	const data = value;
	const rows = parse(legacy ? value : data.items);
	const count = legacy ? rows.length : data.total;
	const total = Math.max(1, Math.ceil(count / 5));
	const current = Math.min(page, total);
	const start = (current - 1) * 5;
	const items = legacy ? rows.slice(start, start + 5) : rows;
	if (!Number.isSafeInteger(count) || count < 0 || items.length !== Math.min(5, count - start)) throw new Error("社交列表分页数据不完整");
	return {
		items,
		count,
		total,
		current
	};
}
function friendQueryFailure(event, title, retry, back, operation) {
	const [message] = useMessage$1(event);
	const failure = async (reason = `${title}加载失败，请稍后再试。`) => {
		const content = Format.createMarkdown().addText(`状态：${reason}`);
		appendMiddlewareAdvice(content, friendRecoveryTips(operation, reason));
		await message.send(FormatGui({
			isPrivate: isPrivateEvent(event),
			bid: event.UserId,
			title,
			content,
			footer: [[{
				label: "重试",
				command: retry
			}], [back]]
		}));
	};
	const render = async (reply) => {
		if (reply.quote || reply.blocks?.length || reply.rawLines || reply.nav || reply.shortages?.length || reply.treasureEffects) {
			await sendMiddlewareReply(event, {
				...reply,
				title,
				buttons: [...reply.buttons.filter((button) => button.command !== back.command), back]
			}, "footer", true);
			return;
		}
		await failure();
	};
	return {
		failure,
		render: adviceRenderer(render),
		handleError: async (error) => {
			if (getCommandBusinessErrorMessage(error) === void 0) return false;
			await failure();
			return true;
		}
	};
}

//#endregion
export { backToFriends, backToSocial, friendQueryFailure, friendQueryPage, friendRequests };