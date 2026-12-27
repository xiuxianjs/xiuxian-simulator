import { isPrivateEvent } from "../../../utils/privateEvent.js";
import { buildBubble } from "../../presentation/bubble.js";
import "../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { parseBackendFeedbacks } from "../../../api/bot/queries.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { parsePageNumber } from "../../../api/bot/feedback-robot.js";
import { backToMore, feedbackEntry, submitFeedback } from "../view.js";
import { logger, onResponse, useEvent } from "alemonjs";

//#region src/response/feedbacks/feedbacksMe/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [, next] = useEvent();
	const page = parsePageNumber(e.MessageText ?? "");
	const frame = {
		isPrivate: isPrivateEvent(e),
		bid: e.UserId,
		title: "我的反馈"
	};
	const retryPage = Number.isSafeInteger(page) && page > 0 ? page : 1;
	const failure = () => message.send(buildBubble({
		...frame,
		sections: [{ lines: ["状态：查询反馈记录失败，请稍后再试。"] }],
		footer: [[{
			label: "重试",
			command: `/我的反馈 ${retryPage}`
		}, submitFeedback], [backToMore]]
	}));
	let loaded;
	try {
		loaded = await runRobotBusiness(e, "feedback.mine", { page }, parseBackendFeedbacks, next, async () => {
			await failure();
		});
	} catch (error) {
		logger.error("查询我的反馈失败:", error);
		await failure();
		return;
	}
	if (loaded.handled) return;
	const result = loaded.data;
	const items = result.feedbacks.map((item) => feedbackEntry(item, false, result.currentPage));
	const outOfRange = result.currentPage > Math.max(1, result.totalPages);
	await message.send(buildBubble({
		...frame,
		sections: items.length ? items : [{
			lines: [result.total === 0 ? "状态：您还没有提交过任何反馈。" : "状态：本页暂无反馈。"],
			actions: outOfRange ? [{
				label: "返回第一页",
				command: "/我的反馈 1"
			}] : void 0
		}],
		nav: result.totalPages > 0 && !outOfRange ? {
			current: result.currentPage,
			total: result.totalPages,
			count: result.total,
			command: "/我的反馈 {page}"
		} : void 0,
		footer: [[submitFeedback], [backToMore]]
	}));
});

//#endregion
export { res_default as default };