import { formatGameTime } from "../../utils/gameTime.js";
import { originSuffix } from "../detailOrigin.js";

//#region src/response/feedbacks/view.ts
const submitFeedback = {
	label: "提交反馈",
	command: "/提交反馈"
};
const backToFeedback = {
	label: "返回我的反馈",
	command: "/我的反馈"
};
const backToMore = {
	label: "返回更多",
	command: "/更多"
};
function feedbackEntry(item, detail = false, page = 1) {
	const preview = [...item.content];
	return {
		title: "反馈",
		id: item.id,
		lines: [
			`状态：${item.isReplied ? "已回复" : "未回复"}`,
			`提交时间：${formatGameTime(item.feedbackTime)}`,
			`内容：${detail || preview.length <= 20 ? item.content : preview.slice(0, 20).join("") + "..."}`
		],
		actions: !detail ? [{
			label: "查看详情",
			command: `/查看反馈 ${item.id}${originSuffix(page)}`
		}] : void 0
	};
}

//#endregion
export { backToFeedback, backToMore, feedbackEntry, submitFeedback };