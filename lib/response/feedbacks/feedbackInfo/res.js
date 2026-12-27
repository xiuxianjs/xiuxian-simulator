import { isPrivateEvent } from "../../../utils/privateEvent.js";
import { buildBubble } from "../../presentation/bubble.js";
import "../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { parseBackendFeedbackDetail } from "../../../api/bot/queries.js";
import { selects } from "../../config.js";
import { detailOrigin } from "../../detailOrigin.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { parseFeedbackId } from "../../../api/bot/feedback-robot.js";
import { backToFeedback, feedbackEntry, submitFeedback } from "../view.js";
import { logger, onResponse, useEvent } from "alemonjs";

//#region src/response/feedbacks/feedbackInfo/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [, next] = useEvent();
	const origin = detailOrigin(e.MessageText ?? "");
	const back = {
		...backToFeedback,
		command: origin.back(backToFeedback.command)
	};
	const feedbackId = parseFeedbackId(origin.input);
	const frame = {
		isPrivate: isPrivateEvent(e),
		bid: e.UserId,
		title: "反馈详情"
	};
	const validId = feedbackId !== null && Number.isSafeInteger(feedbackId) && feedbackId > 0;
	const failure = (reason) => message.send(buildBubble({
		...frame,
		sections: [{ lines: [!validId ? "状态：请输入有效的反馈编号，格式：/查看反馈 [反馈ID]" : reason === "反馈信息\\反馈id 不存在" ? "状态：暂时无法查看该反馈，请返回列表核对。" : "状态：反馈详情加载失败，请稍后重试。"] }],
		footer: [[...validId && reason !== "反馈信息\\反馈id 不存在" ? [{
			label: "重试",
			command: `/查看反馈 ${feedbackId}${origin.suffix}`
		}] : [], submitFeedback], [back]]
	}));
	let loaded;
	try {
		loaded = await runRobotBusiness(e, "feedback.detail", { feedbackId }, (value) => parseBackendFeedbackDetail(value, feedbackId ?? 0), next, async (reply) => {
			await failure(reply.text);
		});
	} catch (error) {
		logger.error("查看反馈失败:", error);
		await failure();
		return;
	}
	if (loaded.handled) return;
	const feedback = loaded.data;
	const entry = feedbackEntry(feedback, true);
	await message.send(buildBubble({
		...frame,
		sections: [{
			...entry,
			lines: [...entry.lines, `分类：${feedback["category.name"] ?? "未分类"}`]
		}, {
			title: "回复说明",
			lines: [feedback.isReplied ? feedback.reply?.trim() ? `内容：${feedback.reply}` : "状态：已回复，暂无可显示的回复内容。" : "状态：等待管理员回复。"]
		}],
		footer: [[submitFeedback], [back]]
	}));
});

//#endregion
export { res_default as default };