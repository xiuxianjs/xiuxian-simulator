import { commandText } from "../../../utils/commandPrefix.js";
import { markdownButtonLabel } from "../../../utils/buttonLabel.js";
import { buildBubble } from "../../presentation/bubble.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { sendMiddlewareReply } from "../../middlewareReply.js";
import { parseRobotSoulInfo } from "../../../api/bot/soul-artifact-overview-queries.js";
import { withBusinessRecovery } from "../../businessRecovery.js";
import { selects } from "../../config.js";
import { adviceRenderer } from "../../feedbackRenderer.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { soulArtifactActions, soulArtifactBlockedAdvice, soulArtifactPageActions } from "../capabilities.js";
import { soulArtifactOverviewSections } from "../attributes.js";
import { logger, onResponse, useEvent } from "alemonjs";

//#region src/response/soulArtifact/info/res.ts
/**
* 本命物信息指令
* 指令：/本命物信息
*/
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const bid = e?.UserId;
	const [, parentNext] = useEvent();
	const renderFailure = adviceRenderer((reply) => {
		return sendMiddlewareReply(e, withBusinessRecovery("soul-artifacts.info", {
			...reply,
			title: reply.title || "本命物信息"
		}), "footer");
	});
	const response = await runRobotBusiness(e, "soul-artifacts.info", {}, (value) => {
		const data = parseRobotSoulInfo(value);
		if (data.code === "EQUIPPED") {
			const artifact = data.data.artifact;
			if (artifact.capabilities.some((capability) => capability.instanceId !== artifact.instanceId)) throw new Error("本命物操作目标不匹配");
			soulArtifactActions(artifact.capabilities);
		}
		return data;
	}, parentNext, renderFailure).catch(async (error) => {
		logger.error("[本命物信息] 查询失败", error);
		await renderFailure({
			title: "",
			heading: "",
			text: "本命物查询未获完整确认，请先核对本人状态与原回执。",
			buttons: [],
			advice: []
		});
		return { handled: true };
	});
	if (response.handled) return;
	const result = response.data;
	if (result.code === "EMPTY") {
		await message.send(buildBubble({
			isPrivate: e.isPrivate ?? e.name.startsWith("private."),
			bid,
			title: "本命物信息",
			sections: [{
				lines: [result.data.message],
				actions: [{
					label: markdownButtonLabel("积分商店"),
					command: commandText("商店 积分")
				}, {
					label: markdownButtonLabel("珍宝楼"),
					command: commandText("珍宝楼")
				}]
			}]
		}));
		return;
	}
	const artifact = result.code === "EQUIPPED" ? result.data.artifact : void 0;
	let sections;
	const tipSections = (tips) => {
		return tips.map((tip) => ({
			lines: [tip.description],
			actions: [{
				label: tip.command.replace(/^\//, ""),
				command: tip.command
			}]
		}));
	};
	if (result.code === "EQUIPPED" && artifact) sections = soulArtifactOverviewSections(artifact);
	else sections = [{ lines: [result.data.message ?? ""] }, {
		lines: ["可在储物袋中选择本命物进行炼化 "],
		actions: [{
			label: markdownButtonLabel("储物袋 · 本命"),
			command: commandText("储物袋 本命")
		}]
	}];
	sections.push(...tipSections(soulArtifactBlockedAdvice([...artifact?.capabilities ?? [], ...result.capabilities])));
	await message.send(buildBubble({
		isPrivate: e.isPrivate ?? e.name.startsWith("private."),
		bid,
		title: artifact ? `${artifact.name}（${artifact.gradeName}）` : "本命物信息",
		header: artifact ? [] : [{
			label: "储物袋 · 本命",
			command: "/储物袋 本命"
		}],
		bar: artifact ? false : void 0,
		sections,
		footer: [...soulArtifactPageActions(result.capabilities), ...artifact ? [] : [{
			label: "我的主页",
			command: "/我"
		}]]
	}));
});

//#endregion
export { res_default as default };