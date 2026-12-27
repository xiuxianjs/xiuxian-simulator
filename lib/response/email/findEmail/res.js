import { isPrivateEvent } from "../../../utils/privateEvent.js";
import { buildBubble } from "../../presentation/bubble.js";
import { getCommandBusinessErrorMessage } from "../../../utils/commandError.js";
import "../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { sendMiddlewareReply } from "../../middlewareReply.js";
import { emailRecoveryTips } from "../../emailRecovery.js";
import { selects } from "../../config.js";
import { detailOrigin } from "../../detailOrigin.js";
import { adviceRenderer } from "../../feedbackRenderer.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { emailDetailArguments, emailDetailDecoder } from "../../../api/bot/email-robot-query.js";
import { backToMail, emailActions, emailFacts, emailText } from "../view.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/email/findEmail/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [, next] = useEvent();
	const origin = detailOrigin(e.MessageText ?? "");
	const back = {
		...backToMail,
		command: origin.back(backToMail.command)
	};
	const args = emailDetailArguments(origin.input);
	const id = Number(args.idValue);
	const validId = Number.isSafeInteger(id) && id > 0;
	const frame = {
		isPrivate: isPrivateEvent(e),
		bid: e.UserId,
		title: "查看邮件"
	};
	const failure = async (reason) => {
		const notFound = reason === "该邮件不存在或当前不可查看" || /^没有找到编号为 \d+ 的邮件$/.test(reason ?? "");
		const invalid = !validId || reason === "请输入正确的邮件ID";
		const text = invalid ? "请输入正确的邮件ID" : notFound ? "该邮件不存在或当前不可查看" : "邮件详情查询失败，请稍后再试";
		await message.send(buildBubble({
			...frame,
			status: "fail",
			sections: [{
				lines: [`状态：${text}`, ...emailRecoveryTips("emails.detail", "").map((tip) => `说明：${tip.description}`)],
				actions: validId && !notFound && !invalid ? [{
					label: "重试",
					command: `/查看邮件 ${id}${origin.suffix}`
				}] : void 0
			}],
			footer: [[back]]
		}));
	};
	let loaded;
	try {
		loaded = await runRobotBusiness(e, "emails.detail", args, emailDetailDecoder(id), next, adviceRenderer(async (reply) => {
			if (reply.blocks?.length || reply.quote || reply.rawLines || reply.nav || reply.shortages?.length || reply.treasureEffects) {
				await sendMiddlewareReply(e, {
					...reply,
					title: frame.title,
					buttons: [...reply.buttons.filter((button) => button.command !== backToMail.command && button.command !== back.command), back]
				}, "footer", true);
				return;
			}
			await failure(reply.text);
		}), void 0, async (error) => {
			const reason = getCommandBusinessErrorMessage(error);
			if (reason === void 0) return false;
			await failure(reason);
			return true;
		});
	} catch {
		await failure();
		return;
	}
	if (loaded.handled) return;
	const result = loaded.data;
	const { goods, ...facts } = emailFacts(result);
	await message.send(buildBubble({
		...frame,
		sections: [{
			...facts,
			lines: [
				...facts.lines,
				...!result.subtitle ? ["副标题：无"] : [],
				`内容：${emailText(result.data, "无")}`
			]
		}, {
			title: "邮件附件",
			lines: [`附件：${goods}`],
			actions: emailActions(result, false)
		}],
		footer: [[back]]
	}));
});

//#endregion
export { res_default as default };