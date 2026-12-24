import { FormatGui } from "../../../utils/messageHelper.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { appendMiddlewareAdvice } from "../../middlewareReply.js";
import { parseGuildWorkflow } from "../../../api/bot/guild-workflow.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { stageLabels } from "./stageLabels.js";
import { Format, onResponse, useEvent } from "alemonjs";

//#region src/response/guild/storyline/claimRes.ts
var claimRes_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const bid = e?.UserId;
	const isPrivate = e.isPrivate ?? false;
	const [, next] = useEvent();
	const text = (e.MessageText ?? "").trim();
	if (!/^[!！/#＃]?领取宗门主线奖励(?:\s|$)/u.test(text)) return next();
	const match = text.match(/^[!！/#＃]?领取宗门主线奖励(?:\s+(?:([1-4])|第([1-9][0-9]?)关))?$/u);
	const stageIndex = match?.[2] ? Number(match[2]) : match?.[1] ? Number(match[1]) : null;
	const byStage = !match?.[1];
	const send = async (text) => {
		const md = Format.createMarkdown();
		md.addNewline();
		md.addText(text);
		await message.send(FormatGui({
			isPrivate,
			bid,
			title: "宗门主线奖",
			content: md,
			footer: [{
				label: "返回宗门主线",
				command: "/宗门主线"
			}]
		}));
	};
	if (!match) {
		await send("发送「/领取宗门主线奖励」一键领取，或发送「/领取宗门主线奖励 第1关」领取指定关卡。可领取的关卡见奖励明细。");
		return;
	}
	const loaded = await runRobotBusiness(e, "guild.storyline-claim", {
		stageIndex,
		...byStage && { byStage }
	}, (value, uid) => parseGuildWorkflow({
		action: "storyline_claim",
		...stageIndex ? { stageIndex } : {},
		byStage
	}, uid, value), next, async (reply) => {
		await send(reply.text);
	}).catch(async (error) => {
		await send(error instanceof Error ? error.message : "领取宗门主线奖励失败");
		return { handled: true };
	});
	if (loaded.handled) return;
	if (loaded.data.partial) {
		const md = Format.createMarkdown().addText(`已领取第${stageLabels(loaded.data.claimedStages)}关奖励，获得灵晶${loaded.data.spiritCrystal}`).addNewline().addText(`第${loaded.data.failedStage}关领取中断：${loaded.data.failureReason}`);
		appendMiddlewareAdvice(md, [{
			command: "/宗门主线",
			description: "已列出的奖励已经到账，后续中断不代表整批回滚；先核对剩余奖励和当前条件，不重复领取已到账关卡"
		}]);
		await message.send(FormatGui({
			isPrivate,
			bid,
			title: "宗门主线奖",
			content: md
		}));
		return;
	}
	const claimed = loaded.data.claimedStages ?? (byStage && stageIndex ? [loaded.data.stageIndex] : void 0);
	await send(claimed?.length ? `已领取第${stageLabels(claimed)}关奖励，获得灵晶${loaded.data.spiritCrystal}` : `奖励领取成功，获得灵晶${loaded.data.spiritCrystal}`);
});

//#endregion
export { claimRes_default as default };