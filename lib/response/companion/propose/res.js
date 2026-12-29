import { buildBubble } from "../../presentation/bubble.js";
import "../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { parseCompanionProposalBubble } from "../../../api/bot/companion-propose-robot.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { backToCompanion } from "../queryView.js";
import { proposalInbox, proposalView } from "../proposalView.js";
import { onResponse, useEvent, useMention } from "alemonjs";

//#region src/response/companion/propose/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [mention] = useMention();
	const [, next] = useEvent();
	const match = (e.MessageText?.trim() ?? "").match(/^[!！/#＃]?结为道侣(\s+(.+))?$/);
	if (!match) return next();
	const args = (match?.[2]?.trim() ?? "").split(/\s+/).filter(Boolean);
	const first = args[0];
	const isPureNumber = !!first && /^\d+$/.test(first);
	const rawOathIndex = args.length >= 2 && /^\d+$/.test(args[1]) ? Number(args[1]) : void 0;
	const oathIndex = rawOathIndex === void 0 ? void 0 : Number.isSafeInteger(rawOathIndex) ? rawOathIndex : Number.MAX_SAFE_INTEGER;
	const isCommand = !!first && (oathIndex !== void 0 || !isPureNumber || Number(first) > 100);
	const mentioned = isCommand && !isPureNumber ? await mention.findOne() : null;
	const page = args[0] && /^\d+$/.test(args[0]) ? parseInt(args[0], 10) || 1 : 1;
	const input = isCommand ? {
		mode: "command",
		suggestTargets: true,
		target: first,
		targetBid: mentioned?.data?.UserId ?? void 0,
		oathIndex,
		fallbackPage: isPureNumber ? Number(first) || 1 : 1
	} : {
		mode: "friends",
		page: String(page),
		pageOnly: true
	};
	const view = proposalView(e, "companion.propose", "结为道侣");
	try {
		const response = await runRobotBusiness(e, "companion.propose", input, parseCompanionProposalBubble, next, view.render, void 0, view.handleError);
		if (response.handled) return;
		if (response.data.mode === "command") {
			const { command } = response.data;
			const { preflight, result } = command;
			if (command.code === "COMPLETED") {
				if (!command.mutationError && result?.success) await view.send([{
					title: preflight.target?.name ?? "道友",
					id: preflight.target?.id,
					lines: [`状态：${result.message}。`, "说明：等待对方同意，申请有效期24小时。结缘成功时消耗所选誓约道具。"],
					actions: [{
						label: "同意结缘（受邀方）",
						command: `/同意道侣 ${result.initiatorName}`
					}, {
						label: "拒绝结缘（受邀方）",
						command: `/拒绝道侣 ${result.initiatorName}`
					}]
				}], [[proposalInbox], [backToCompanion]]);
				else await view.pending();
				return;
			}
			if (command.code !== "SELECTION_REQUIRED" || !preflight.target || !preflight.oathItems.length) {
				await view.pending();
				return;
			}
			const target = preflight.target;
			await message.send(buildBubble({
				...view.frame,
				title: "选择誓约道具",
				sections: [{
					title: target.name,
					id: target.id,
					lines: ["状态：请选择誓约道具。", "影响：发送申请后等待对方同意，结缘成功时消耗所选道具1件。"]
				}, ...preflight.oathItems.map((item, index) => ({
					title: item.name,
					id: index + 1,
					lines: [
						`誓约类型：${item.oathType === "advanced" ? "高级誓约" : "普通誓约"}`,
						`现有：${item.quantity} 件`,
						`说明：${item.desc}`
					],
					actions: [{
						label: "选择并申请",
						command: `/结为道侣 ${target.id} ${index + 1}`
					}]
				}))],
				footer: [[{
					label: "返回结缘候选",
					command: "/结为道侣"
				}], [backToCompanion]]
			}));
			return;
		}
		const { friends, currentPage, totalPages, totalCount, oathItems } = response.data.preflight;
		const summary = {
			lines: [
				totalCount === 0 ? "状态：当前没有可结缘的好友。" : friends.length === 0 ? "状态：本页暂无候选好友。" : `状态：共 ${totalCount} 位候选好友。`,
				"条件：双方为好友、灵契值达到100，且持有誓约道具。",
				`誓约道具：${oathItems.length ? oathItems.map((item) => `${item.name} ×${item.quantity}`).join("、") : "暂无"}`
			],
			actions: totalCount === 0 ? [{
				label: "结交好友",
				command: "/结交 ",
				autoEnter: false
			}] : []
		};
		await message.send(buildBubble({
			...view.frame,
			sections: [summary, ...friends.map((friend) => ({
				title: friend.friendName,
				id: friend.friendId,
				lines: [`境界：${friend.friendRealm}`, `灵契值：${friend.intimacy}（${friend.spiritBondLevel}）`],
				actions: [{
					label: "结缘",
					command: `/结为道侣 ${friend.friendName}`
				}]
			}))],
			nav: totalPages > 1 && currentPage >= 1 && currentPage <= totalPages ? {
				current: currentPage,
				total: totalPages,
				count: totalCount,
				command: "/结为道侣 {page}"
			} : void 0,
			footer: [[...friends.length === 0 && totalCount > 0 ? [{
				label: "返回第一页",
				command: "/结为道侣 1"
			}] : [], proposalInbox], [backToCompanion]]
		}));
	} catch {
		await view.pending(!isCommand);
	}
});

//#endregion
export { res_default as default };