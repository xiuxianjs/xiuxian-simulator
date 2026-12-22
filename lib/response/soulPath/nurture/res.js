import { buildBubble } from "../../presentation/bubble.js";
import { parseSoulNurture } from "../../../api/bot/soul-path.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { sendMiddlewareReply } from "../../middlewareReply.js";
import { soulPathRecoveryTips } from "../../soulPathRecovery.js";
import { withBusinessRecovery } from "../../businessRecovery.js";
import { selects } from "../../config.js";
import { adviceRenderer } from "../../feedbackRenderer.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { getCommandArgument } from "../shared.js";
import { logger, onResponse, useEvent } from "alemonjs";

//#region src/response/soulPath/nurture/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [, parentNext] = useEvent();
	const navigation = [
		{
			label: "神魂面板",
			command: "/元婴神魂"
		},
		{
			label: "定魂",
			command: "/神魂温养 定魂"
		},
		{
			label: "养魄",
			command: "/神魂温养 养魄"
		},
		{
			label: "悟道",
			command: "/神魂温养 悟道"
		},
		{
			label: "出窍",
			command: "/神魂温养 出窍"
		}
	];
	const sendFailure = adviceRenderer((reply) => {
		return sendMiddlewareReply(e, withBusinessRecovery("soul-path.nurture", {
			...reply,
			title: reply.title || "神魂温养"
		}), "footer");
	});
	const result = await runRobotBusiness(e, "soul-path.nurture", { input: getCommandArgument(e.MessageText, "神魂温养") }, (value) => {
		const data = parseSoulNurture(value);
		if (!Number.isSafeInteger(data.dailyNurtureCount) || data.dailyNurtureCount < 1 || !Number.isSafeInteger(data.dailyNurtureLimit) || data.dailyNurtureLimit < 1) throw new Error("温养次数回执无效");
		return data;
	}, parentNext, sendFailure).catch(async (error) => {
		logger.error("[神魂温养] 执行失败:", error);
		await sendFailure({
			title: "",
			heading: "",
			text: "神魂温养结果未获完整确认，请先核对当前次数、材料与原回执。",
			buttons: [],
			advice: []
		});
		return { handled: true };
	});
	if (result.handled) return;
	const { data } = result;
	const sections = [{ lines: [
		`${data.directionName} · ${data.tierName}`,
		`稳定 ${data.stabilityBefore} → ${data.stabilityAfter}`,
		`感悟 +${data.insightGained} · 熟练 +${data.proficiencyGained}`,
		...data.extraItems.length > 0 ? [`额外收获：${data.extraItems.map((item) => `${item.name}×${item.quantity}`).join("、")}`] : []
	] }, { lines: [data.dailyNurtureProgressText] }];
	if (data.rerollable) sections.push({ lines: ["可免费重选；请保留本次额外材料。"] });
	const reachedBaseLimit = result.data.dailyNurtureCount >= result.data.dailyNurtureLimit;
	if (reachedBaseLimit) for (const tip of soulPathRecoveryTips("soul-path.nurture", "基础次数已用尽")) sections.push({
		lines: [tip.description],
		actions: [{
			label: tip.command.replace(/^\//, ""),
			command: tip.command
		}]
	});
	message.send(buildBubble({
		isPrivate: e.isPrivate ?? e.name?.startsWith("private.") ?? false,
		bid: e.UserId,
		title: "神魂温养",
		sections,
		footer: [
			{
				label: "神魂面板",
				command: "/元婴神魂"
			},
			...result.data.rerollable ? [{
				label: "重选",
				command: "/神魂重选"
			}] : [],
			...reachedBaseLimit ? [{
				label: "材料与次数规则",
				command: "/神魂材料来源"
			}] : navigation.slice(1)
		]
	}));
});

//#endregion
export { res_default as default };