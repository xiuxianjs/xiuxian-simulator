import { isPrivateEvent } from "../../../utils/privateEvent.js";
import { FormatGui } from "../../../utils/messageHelper.js";
import { buildBubble } from "../../presentation/bubble.js";
import { getCommandBusinessErrorMessage } from "../../../utils/commandError.js";
import "../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { appendMiddlewareAdvice, sendMiddlewareReply } from "../../middlewareReply.js";
import { emailRecoveryTips } from "../../emailRecovery.js";
import { withBusinessRecovery } from "../../businessRecovery.js";
import { selects } from "../../config.js";
import { adviceRenderer } from "../../feedbackRenderer.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { emailDeleteArguments, emailDeleteReceiptDecoder } from "../../../api/bot/email-delete-reference.js";
import { backToMail } from "../view.js";
import { Format, onResponse, useEvent } from "alemonjs";

//#region src/response/email/deleteEmail/page.ts
const batchScope = "范围：已领取邮件或已读且无附件的邮件。";
const batchProtection = "说明：未领取附件的邮件和未读邮件会保留。";
function emailDeletePage(batch) {
	const title = batch ? "一键删除邮件" : "删除邮件";
	const operation = batch ? "emails.delete-all" : "emails.delete";
	return onResponse(selects, async (e) => {
		const [message] = useMessage$1();
		const [, next] = useEvent();
		const args = emailDeleteArguments(e.MessageText ?? "", batch);
		const frame = {
			isPrivate: isPrivateEvent(e),
			bid: e.UserId,
			title
		};
		const refusal = async (reply) => {
			if (reply.blocks?.length || reply.quote || reply.rawLines || reply.nav || reply.shortages?.length || reply.treasureEffects) {
				await sendMiddlewareReply(e, {
					...reply,
					title,
					buttons: [...reply.buttons.filter((b) => b.command !== backToMail.command), backToMail]
				}, "footer", true);
				return;
			}
			const reason = reply.text.split("\n")[0];
			const state = reason === "暂无可删除的邮件" ? "暂无可删除邮件" : reason.startsWith("删除确认已失效") ? "确认失效" : reason === "请输入正确的邮件ID" || reason.startsWith("无法删除该邮件") ? "删除未完成" : "删除结果待核对";
			const content = Format.createMarkdown().addText(`状态：${state}。`).addNewline().addText(reply.text);
			if (batch) content.addNewline().addText(batchScope).addNewline().addText(batchProtection);
			const advice = reply.advice.filter((item) => item.command !== backToMail.command);
			for (const item of reply.advice.filter((item) => item.command === backToMail.command)) content.addNewline().addBlockquote(Format.createMarkdown().addText(item.description));
			appendMiddlewareAdvice(content, advice);
			await message.send(FormatGui({
				...frame,
				content,
				footer: [[backToMail]]
			}));
		};
		let loaded;
		try {
			loaded = await runRobotBusiness(e, operation, args, emailDeleteReceiptDecoder(batch, args), next, adviceRenderer(refusal), void 0, async (error) => {
				const reason = getCommandBusinessErrorMessage(error);
				if (reason === void 0) return false;
				await refusal(withBusinessRecovery(operation, {
					title,
					heading: "",
					text: reason,
					buttons: [],
					advice: []
				}));
				return true;
			});
		} catch {
			await refusal({
				title,
				heading: "",
				text: "删除结果未获完整确认，请先查看邮件状态",
				buttons: [],
				advice: emailRecoveryTips(operation, "删除未确认").map((tip) => ({
					command: tip.command,
					description: tip.description
				}))
			});
			return;
		}
		if (loaded.handled) return;
		const result = loaded.data;
		if (result.code === "CONFIRM") {
			await message.send(buildBubble({
				...frame,
				sections: [{
					...batch ? {} : {
						title: "邮件",
						id: result.emailId
					},
					lines: [
						"状态：等待确认删除。",
						`数量：${result.count} 封邮件`,
						...batch ? [batchScope, batchProtection] : [result.hasUnclaimedAttachments ? "风险：该邮件含未领取附件，删除后将无法领取。" : "附件：当前无待领取附件。", "说明：可先查看邮件及附件状态。"],
						"影响：邮件删除后无法恢复。",
						`有效期：${result.seconds}秒内有效，超时需重新发起。`
					],
					actions: [{
						label: "确认删除",
						command: `/${title} 确认 ${result.ref}`
					}, ...!batch ? [{
						label: "查看邮件",
						command: `/查看邮件 ${result.emailId}`
					}] : []]
				}],
				footer: [[backToMail]]
			}));
			return;
		}
		const status = result.deleted === result.count ? "done" : "warn";
		await message.send(buildBubble({
			...frame,
			status,
			sections: [{
				...batch ? {} : {
					title: "邮件",
					id: result.emailId
				},
				lines: [
					result.deleted === result.count ? "状态：删除成功。" : "状态：删除结果待核对。",
					`成功删除 ${result.deleted} 封邮件！`,
					...result.deleted < result.count ? [`待核对：${result.count - result.deleted} 封，请返回列表查看。`] : [],
					...batch ? [batchProtection] : []
				]
			}],
			footer: [[backToMail]]
		}));
	});
}

//#endregion
export { emailDeletePage };