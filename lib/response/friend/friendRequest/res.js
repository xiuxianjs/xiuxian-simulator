import { isPrivateEvent } from "../../../utils/privateEvent.js";
import { buildBubble } from "../../presentation/bubble.js";
import { formatGameTime } from "../../../utils/gameTime.js";
import { parseBackendFriendRequests } from "../../../api/bot/queries.js";
import { PAGE_SIZE } from "../../../constants/common.js";
import "../../../constants/index.js";
import "../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { parseGuardedSocialQuery } from "../../../api/bot/social-robot-query.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { sendFifthLayerLockedPage } from "../../access/fifthLayerView.js";
import "../../access/fifthLayer.js";
import { backToFriends, friendQueryFailure } from "../queryView.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/friend/friendRequest/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const bid = e.UserId;
	const isPrivate = isPrivateEvent(e);
	const [, next] = useEvent();
	const frame = {
		isPrivate,
		bid,
		title: "结交申请"
	};
	const match = (e.MessageText ?? "").trim().match(/^[!！/#＃]?好友申请\s*(\d+)?$/);
	const requested = Number(match?.[1] ?? 1);
	const page = Number.isSafeInteger(requested) && requested > 0 ? requested : 1;
	const failure = friendQueryFailure(e, frame.title, `/好友申请 ${page}`, backToFriends, "friends.requests");
	let result;
	try {
		result = await runRobotBusiness(e, "friends.requests", {}, (data) => parseGuardedSocialQuery(data, parseBackendFriendRequests), next, failure.render, void 0, failure.handleError);
	} catch {
		await failure.failure();
		return;
	}
	if (result.handled) return;
	const { access, data: requests } = result.data;
	if (!access.ok) {
		sendFifthLayerLockedPage({
			bid,
			isPrivate,
			message,
			title: frame.title,
			realmName: access.realmName
		});
		return;
	}
	if (!requests) return;
	const total = Math.max(1, Math.ceil(requests.length / 5));
	const current = Math.min(page, total);
	await message.send(buildBubble({
		...frame,
		sections: [{ lines: [requests.length ? `状态：${requests.length} 条待处理结交申请。` : "状态：暂无待处理的结交申请。", "说明：申请自提交起1小时内有效。"] }, ...requests.slice((current - 1) * 5, current * 5).map((request) => ({
			title: request.fromUserName,
			id: request.fromUserId,
			lines: [
				"状态：待处理",
				`申请编号：${request.id}`,
				`境界：${request.fromUserRealm}`,
				`申请时间：${formatGameTime(request.createdAt)}`,
				...request.message ? [`附言：${request.message}`] : []
			],
			actions: [
				{
					label: "查看信息",
					command: `/查看信息 ${request.fromUserId}`
				},
				{
					label: "同意",
					command: `/同意结交 ${request.id}`
				},
				{
					label: "拒绝",
					command: `/拒绝结交 ${request.id}`
				}
			]
		}))],
		nav: total > 1 ? {
			current,
			total,
			count: requests.length,
			command: "/好友申请 {page}"
		} : void 0,
		footer: [[{
			label: "刷新申请",
			command: `/好友申请 ${current}`
		}], [backToFriends]]
	}));
});

//#endregion
export { res_default as default };