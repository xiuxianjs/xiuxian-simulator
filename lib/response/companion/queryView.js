import { isPrivateEvent } from "../../utils/privateEvent.js";
import { buildBubble } from "../presentation/bubble.js";
import { getCommandBusinessErrorMessage } from "../../utils/commandError.js";
import "../presentation/index.js";
import { useMessage } from "../../utils/useMessage.js";
import { sendMiddlewareReply } from "../middlewareReply.js";
import { adviceRenderer } from "../feedbackRenderer.js";

//#region src/response/companion/queryView.ts
const backToCompanion = {
	label: "返回我的道侣",
	command: "/我的道侣"
};
const backToSocial = {
	label: "返回道友往来",
	command: "/更多 社交"
};
function companionQueryView(event, tasks) {
	const [message] = useMessage(event);
	const frame = {
		title: tasks ? "道侣任务" : "我的道侣",
		bid: event.UserId,
		isPrivate: isPrivateEvent(event)
	};
	const back = tasks ? backToCompanion : backToSocial;
	const refresh = {
		label: "重试",
		command: tasks ? "/道侣任务" : "/我的道侣"
	};
	const send = (sections, footer = [[back]]) => message.send(buildBubble({
		...frame,
		sections,
		footer
	}));
	const failure = () => send([{ lines: [`状态：${frame.title}加载失败。`, "说明：请重试查询。"] }], [[refresh], [back]]);
	const render = async (reply) => {
		if (reply.quote || reply.blocks?.length || reply.rawLines || reply.nav || reply.shortages?.length || reply.treasureEffects) {
			await sendMiddlewareReply(event, {
				...reply,
				title: frame.title,
				buttons: [...reply.buttons.filter((button) => button.command !== back.command), back]
			}, "footer", true);
			return;
		}
		if (reply.buttons.some((button) => button.command === "/结为道侣")) {
			await send([{
				lines: ["状态：尚未结为道侣。", reply.text],
				actions: [...reply.buttons, ...!tasks ? [{
					label: "申请列表",
					command: "/同意道侣"
				}] : []]
			}], [[back]]);
			return;
		}
		if (reply.buttons.length || reply.advice.length) {
			await sendMiddlewareReply(event, {
				...reply,
				title: frame.title,
				buttons: [...reply.buttons.filter((button) => button.command !== back.command), back]
			}, "footer", true);
			return;
		}
		await failure();
	};
	return {
		send,
		frame,
		failure,
		render: adviceRenderer(render),
		handleError: async (error) => {
			const reason = getCommandBusinessErrorMessage(error);
			if (reason === void 0) return false;
			if (/^需达到.+后开放道侣/.test(reason)) await render({
				title: frame.title,
				heading: "",
				text: reason,
				buttons: [{
					label: "我的境界",
					command: "/我的境界"
				}],
				advice: []
			});
			else if (/^你当前没有道侣/.test(reason)) await render({
				title: frame.title,
				heading: "",
				text: reason,
				buttons: [{
					label: "结缘",
					command: "/结为道侣"
				}],
				advice: []
			});
			else await failure();
			return true;
		}
	};
}

//#endregion
export { backToCompanion, backToSocial, companionQueryView };