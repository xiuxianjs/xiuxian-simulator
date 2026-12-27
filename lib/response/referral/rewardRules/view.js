import { isPrivateEvent } from "../../../utils/privateEvent.js";
import { buildBubble } from "../../presentation/bubble.js";
import "../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { referralRecoveryTips } from "../../referralRecovery.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { referralRuleDecoder } from "../../../api/bot/referral-robot-query.js";
import { backToReferral, referralRefusal, viewInvitees } from "../receipt.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/referral/rewardRules/view.ts
const rules = {
	count: {
		title: "人数奖励",
		operation: "referral.rules-count"
	},
	realm_level: {
		title: "境界奖励",
		operation: "referral.rules-realm"
	},
	vip_level: {
		title: "VIP奖励",
		operation: "referral.rules-vip"
	}
};
function referralRulePage(kind) {
	const { title, operation } = rules[kind];
	return onResponse(selects, async (e) => {
		const [message] = useMessage$1();
		const [, next] = useEvent();
		const frame = {
			isPrivate: isPrivateEvent(e),
			bid: e.UserId,
			title
		};
		const refusal = referralRefusal(e, operation, title, () => "奖励规则加载失败。");
		let loaded;
		try {
			loaded = await runRobotBusiness(e, operation, {}, referralRuleDecoder(kind), next, refusal.render, void 0, refusal.handleError);
		} catch {
			await refusal.fallback("查询失败，请稍后再试");
			return;
		}
		if (loaded.handled) return;
		const result = loaded.data;
		const emptyTip = referralRecoveryTips(operation, "暂无奖励配置")[0];
		await message.send(buildBubble({
			...frame,
			sections: [{
				lines: [
					result.groups.length ? "状态：已加载奖励规则。" : "状态：暂无奖励配置。",
					`已邀请人数：${result.inviteCount}人`,
					`本类待领取：${result.pendingCount} 条`,
					...result.pendingCount > 0 ? ["说明：领取入口将领取全部当前可领取的邀请奖励。"] : [],
					...!result.groups.length ? [`说明：${emptyTip.description}`] : []
				],
				actions: result.pendingCount > 0 ? [{
					label: "领取邀请奖励",
					command: "/领取邀请奖励"
				}] : void 0
			}, ...result.groups.map((group) => ({
				title: group.threshold,
				lines: [`状态：${group.icon} ${group.tag}`, ...group.rewards.map((reward) => `奖励：${reward}`)]
			}))],
			footer: [[viewInvitees], [backToReferral]]
		}));
	});
}

//#endregion
export { referralRulePage };