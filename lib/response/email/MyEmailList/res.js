import { isPrivateEvent } from "../../../utils/privateEvent.js";
import { buildBubble } from "../../presentation/bubble.js";
import { getCommandBusinessErrorMessage } from "../../../utils/commandError.js";
import "../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { sendMiddlewareReply } from "../../middlewareReply.js";
import { emailRecoveryTips } from "../../emailRecovery.js";
import { selects } from "../../config.js";
import { adviceRenderer } from "../../feedbackRenderer.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { emailListArguments, parseRobotEmailList } from "../../../api/bot/email-robot-query.js";
import { backToMore, emailActions, emailFacts } from "../view.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/email/MyEmailList/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [, next] = useEvent();
	const args = emailListArguments(e.MessageText ?? "");
	const requestedPage = Number(args.pageText);
	const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
	const frame = {
		isPrivate: isPrivateEvent(e),
		bid: e.UserId,
		title: "我的邮件"
	};
	const failure = async () => {
		await message.send(buildBubble({
			...frame,
			status: "fail",
			sections: [{
				lines: ["状态：邮件列表查询失败，请稍后再试。", ...emailRecoveryTips("emails.list", "").map((tip) => `说明：${tip.description}`)],
				actions: [{
					label: "重试",
					command: `/我的邮件 ${page}`
				}, ...page !== 1 ? [{
					label: "查看邮件首页",
					command: "/我的邮件 1"
				}] : []]
			}],
			footer: [[backToMore]]
		}));
	};
	let loaded;
	try {
		loaded = await runRobotBusiness(e, "emails.list", args, parseRobotEmailList, next, adviceRenderer(async (reply) => {
			if (reply.blocks?.length || reply.quote || reply.rawLines || reply.nav || reply.shortages?.length || reply.treasureEffects) {
				await sendMiddlewareReply(e, {
					...reply,
					title: frame.title,
					buttons: [...reply.buttons.filter((button) => button.command !== backToMore.command), backToMore]
				}, "footer", true);
				return;
			}
			await failure();
		}), void 0, async (error) => {
			if (getCommandBusinessErrorMessage(error) === void 0) return false;
			await failure();
			return true;
		});
	} catch {
		await failure();
		return;
	}
	if (loaded.handled) return;
	const result = loaded.data;
	if (result.code === "EMPTY") {
		await message.send(buildBubble({
			...frame,
			sections: [{
				lines: [result.total > 0 ? `状态：本页暂无邮件，当前共 ${result.total} 封邮件` : "状态：暂无邮件。"],
				actions: [{
					label: "查看邮件首页",
					command: "/我的邮件 1"
				}]
			}],
			footer: [[backToMore]]
		}));
		return;
	}
	const batch = [...result.hasClaimable ? [{
		label: "一键领取",
		command: "/一键领取邮件"
	}] : [], ...result.hasDeletable ? [{
		label: "一键删除",
		command: "/一键删除邮件"
	}] : []];
	await message.send(buildBubble({
		...frame,
		sections: result.list.map((mail) => {
			const { goods, ...facts } = emailFacts(mail);
			return {
				...facts,
				lines: [...facts.lines, `附件：${goods}`],
				actions: emailActions(mail, true, result.page)
			};
		}),
		nav: {
			current: result.page,
			total: result.totalPage,
			count: result.total,
			command: "/我的邮件 {page}"
		},
		footer: [batch, [backToMore]]
	}));
});

//#endregion
export { res_default as default };