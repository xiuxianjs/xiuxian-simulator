import { isPrivateEvent } from "../../../utils/privateEvent.js";
import { FormatGui } from "../../../utils/messageHelper.js";
import { buildBubble } from "../../presentation/bubble.js";
import { displayCurrencyText } from "../../../constants/currency.js";
import { getCommandBusinessErrorMessage } from "../../../utils/commandError.js";
import "../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { appendMiddlewareAdvice, sendMiddlewareReply } from "../../middlewareReply.js";
import { referralRecoveryTips } from "../../referralRecovery.js";
import { withBusinessRecovery } from "../../businessRecovery.js";
import { selects } from "../../config.js";
import { adviceRenderer } from "../../feedbackRenderer.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { referralInviteesArguments, referralInviteesDecoder } from "../../../api/bot/referral-robot-query.js";
import { Format, onResponse, useEvent } from "alemonjs";

//#region src/response/referral/invitees/res.ts
const back = {
	label: "返回邀请码",
	command: "/邀请码"
};
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const args = referralInviteesArguments(e.MessageText ?? "");
	const [, next] = useEvent();
	const frame = {
		isPrivate: isPrivateEvent(e),
		bid: e.UserId,
		title: "我的邀请"
	};
	const retry = args.page && args.page > 1 ? [{
		label: "刷新本页",
		command: `/我的邀请 ${args.page}`
	}] : [];
	const renderFailure = (reply) => sendMiddlewareReply(e, {
		...reply,
		title: frame.title,
		buttons: [...reply.buttons, ...[...retry, back].filter((action) => ![...reply.buttons, ...reply.advice].some((button) => button.command === action.command))]
	}, "footer", true);
	let loaded;
	try {
		loaded = await runRobotBusiness(e, "referral.invitees", args, referralInviteesDecoder(args.page), next, adviceRenderer(renderFailure), void 0, async (error) => {
			const reason = getCommandBusinessErrorMessage(error);
			if (reason === void 0) return false;
			await renderFailure(withBusinessRecovery("referral.invitees", {
				title: frame.title,
				heading: "",
				text: reason,
				advice: [],
				buttons: []
			}));
			return true;
		});
	} catch {
		const content = Format.createMarkdown().addText("状态：邀请列表加载失败。").addNewline().addText("服务暂时不可用，请稍后再试");
		appendMiddlewareAdvice(content, referralRecoveryTips("referral.invitees", "查询失败"));
		await message.send(FormatGui({
			...frame,
			content,
			footer: [[...retry, back]]
		}));
		return;
	}
	if (loaded.handled) return;
	const data = loaded.data;
	const pages = Math.max(1, Math.ceil(data.total / data.pageSize));
	const outOfRange = data.page > pages;
	const sections = [{
		lines: [
			data.items.length ? "状态：已加载邀请记录。" : data.total === 0 ? "状态：还没有道友绑定你的邀请码，分享给新来的道友吧。" : "状态：这一页没有道友，请查看有效页码。",
			`邀请：${data.total}人`,
			...!data.items.length ? ["说明：可返回首页核对邀请记录；历史已达成的奖励仍以实际待领取记录为准。"] : []
		],
		actions: !data.items.length ? [{
			label: "查看邀请首页",
			command: "/我的邀请 1"
		}] : void 0
	}];
	for (const item of data.items) {
		const lines = [`当前境界：${item.realmName}`, `成长奖励：待领取 ${item.pendingRewards} 条 · 已领取 ${item.claimedRewards} 条`];
		if (item.nextRealmReward) lines.push(`下一境界目标：${item.nextRealmReward.goal}`, `达成奖励：${item.nextRealmReward.rewards.map(displayCurrencyText).join("、")}`);
		if (item.nextVipReward) lines.push(`下一 VIP 目标：${item.nextVipReward.goal}`, `达成奖励：${item.nextVipReward.rewards.map(displayCurrencyText).join("、")}`);
		if (!item.nextRealmReward && !item.nextVipReward) lines.push("后续目标：暂无后续成长奖励档位");
		sections.push({
			title: item.name,
			id: item.userId,
			suffix: item.mid ? `· MID ${item.mid}` : void 0,
			lines,
			actions: [{
				label: "查看信息",
				command: `/查看信息 ${item.userId}`
			}, {
				label: "邀请入队",
				command: `/邀请入队 ${item.userId}`
			}]
		});
	}
	await message.send(buildBubble({
		...frame,
		sections,
		nav: outOfRange || data.total === 0 ? void 0 : {
			current: data.page,
			total: pages,
			count: data.total,
			command: "/我的邀请 {page}"
		},
		footer: [...data.hasPendingRewards ?? data.items.some((item) => item.pendingRewards > 0) ? [[{
			label: "领取全部邀请奖励",
			command: "/领取邀请奖励"
		}]] : [], [back]]
	}));
});

//#endregion
export { res_default as default };