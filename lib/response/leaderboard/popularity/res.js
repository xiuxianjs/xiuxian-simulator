import { FormatGui } from "../../../utils/messageHelper.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { appendMiddlewareAdvice } from "../../middlewareReply.js";
import { parseRobotPopularityPage } from "../../../api/bot/popularity-queries.js";
import { leaderboardRecoveryTips } from "../../leaderboardRecovery.js";
import { selects } from "../../config.js";
import { adviceRenderer } from "../../feedbackRenderer.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { backToRankings, rankingEntry, rankingFailureMarkdown, rankingFeedbackMarkdown, rankingSelfText, rankingView } from "../view.js";
import { Format, onResponse, useEvent } from "alemonjs";

//#region src/response/leaderboard/popularity/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const bid = e?.UserId;
	const isPrivate = e.isPrivate ?? false;
	const msg = e.MessageText ?? "";
	const [, next] = useEvent();
	const view = rankingView(msg);
	let response;
	try {
		response = await runRobotBusiness(e, "leaderboard.popularity", {
			page: view.page,
			pageOnly: true
		}, (data) => parseRobotPopularityPage(data, view.page), next, adviceRenderer(async (reply) => {
			await message.send(FormatGui({
				isPrivate,
				bid,
				title: reply.title,
				content: rankingFeedbackMarkdown(reply),
				footer: reply.buttons.length ? reply.buttons : void 0
			}));
		}));
	} catch {
		message.send(FormatGui({
			isPrivate,
			bid,
			title: "人气排行榜",
			content: rankingFailureMarkdown("leaderboard.popularity", "查看人气排行榜失败，请稍后再试")
		}));
		return;
	}
	if (response.handled) return;
	const { items: slice, self, page, total } = response.data;
	const totalPages = Math.max(1, Math.ceil(total / 10));
	const md = Format.createMarkdown();
	const selfText = rankingSelfText(self);
	if (selfText) {
		md.addText(selfText);
		md.addNewline();
	}
	if (slice.length === 0) {
		md.addText("暂无人气排行数据");
		appendMiddlewareAdvice(md, leaderboardRecoveryTips("leaderboard.popularity", "暂无排行数据"));
	} else for (const item of slice) md.addBlockquote(rankingEntry(item.rank, {
		title: item.name,
		id: item.uid,
		lines: [`人气：${item.popularity}`],
		actions: [{
			label: "查看资料",
			command: `/查看信息 ${item.uid}`
		}]
	}));
	message.send(FormatGui({
		isPrivate,
		bid,
		title: "人气排行榜",
		content: md,
		footer: [backToRankings],
		nav: totalPages > 1 ? {
			current: page,
			total: totalPages,
			count: total,
			command: "/人气排行榜 {page}"
		} : void 0
	}));
});

//#endregion
export { res_default as default };