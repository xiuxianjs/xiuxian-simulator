import { buildBubble } from "../../presentation/bubble.js";
import "../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { sendMiddlewareReply } from "../../middlewareReply.js";
import { selects } from "../../config.js";
import { adviceRenderer } from "../../feedbackRenderer.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { emailActionArguments, emailClaimDecoder } from "../../../api/bot/email-actions-robot-query.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/email/receiveEmail/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const bid = e.UserId, isPrivate = e.isPrivate ?? false;
	const [, next] = useEvent();
	const args = emailActionArguments(e.MessageText, "领取邮件");
	const feedback = adviceRenderer((reply) => sendMiddlewareReply(e, {
		...reply,
		title: "领取邮件"
	}));
	const loaded = await runRobotBusiness(e, "emails.claim", args, emailClaimDecoder(args.emailId ?? NaN), next, feedback).catch(async () => {
		await message.send(buildBubble({
			isPrivate,
			bid,
			title: "邮件 · 领取结果待核对",
			status: "warn",
			sections: [{ lines: ["状态：领取结果未获完整确认，请查看邮件中的附件状态。"] }],
			footer: [...args.emailId === null ? [] : [[{
				label: "查看这封邮件",
				command: `/查看邮件 ${args.emailId}`
			}]], [{
				label: args.emailId === null ? "查看邮件" : "返回邮件列表",
				command: "/我的邮件"
			}]]
		}));
		return { handled: true };
	});
	if (loaded.handled) return;
	const hasFragments = loaded.data.issued.some((reward) => reward.type === "treasure_fragment");
	await message.send(buildBubble({
		isPrivate,
		bid,
		title: "领取邮件",
		status: "done",
		sections: [{ lines: ["状态：领取成功"] }, {
			lines: loaded.data.issued.length ? loaded.data.issued.map((reward) => `奖励：${reward.name} ×${reward.amount}`) : ["奖励：回执暂无发放明细"],
			actions: [...hasFragments ? [{
				label: "查看宝物",
				command: "/宝物"
			}] : [], {
				label: "储物袋",
				command: "/储物袋"
			}]
		}],
		footer: [{
			label: "返回邮件列表",
			command: "/我的邮件"
		}]
	}));
});

//#endregion
export { res_default as default };