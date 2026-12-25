import { FormatGui } from "../../../utils/messageHelper.js";
import { buildBubble } from "../../presentation/bubble.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { appendMiddlewareAdvice, appendMiddlewareBlocks } from "../../middlewareReply.js";
import { recoveryEffectText } from "../../../api/schemas/resource-recovery.js";
import { parseBackendEquipped } from "../../../api/bot/equipped-queries.js";
import { equipmentRecoveryTips } from "../../equipmentRecovery.js";
import { selects } from "../../config.js";
import { adviceRenderer } from "../../feedbackRenderer.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { formatSetEffectLine } from "../setEffectFormat.js";
import { Format, logger, onResponse, useEvent } from "alemonjs";

//#region src/response/equipment/myEquipments/res.ts
/**
* 我的装备指令
* 显示玩家所有部位的装备概览
*/
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const bid = e?.UserId;
	const [, next] = useEvent();
	const isPrivate = e.isPrivate ?? false;
	try {
		const result = await runRobotBusiness(e, "equipment.equipped", {}, parseBackendEquipped, next, adviceRenderer(async (reply) => {
			const md = Format.createMarkdown();
			md.addText(reply.text);
			if (reply.quote) md.addBlockquote(Format.createMarkdown().addText(reply.quote));
			appendMiddlewareBlocks(md, reply.blocks?.filter((block) => block.text !== reply.text || block.inlineButtons?.length));
			appendMiddlewareAdvice(md, reply.advice);
			await message.send(FormatGui({
				isPrivate,
				bid,
				title: "",
				content: md,
				footer: reply.buttons.length ? reply.buttons : void 0
			}));
		}));
		if (result.handled) return;
		const data = result.data;
		const equippedSlots = data.slots;
		const playerName = data.playerName === "" ? "未知玩家" : data.playerName ?? "未知玩家";
		const sections = [];
		const tipSections = (tips) => {
			return tips.map((tip) => ({
				lines: [tip.description],
				actions: [{
					label: tip.command.replace(/^\//, ""),
					command: tip.command
				}]
			}));
		};
		if (equippedSlots.length === 0) {
			sections.push({
				plain: true,
				lines: ["暂无装备类型数据"]
			});
			sections.push(...tipSections(equipmentRecoveryTips("equipment.equipped", "暂无装备类型数据")));
		} else equippedSlots.forEach((slot) => {
			const { type, item: equippedItem } = slot;
			const lineText = equippedItem ? `${type.name}：${equippedItem.equipment.name}` : `${type.name}：未装备`;
			sections.push({
				lines: [lineText],
				...equippedItem ? { actions: [{
					label: "详情",
					command: `/我的${type.name}`
				}, {
					label: "卸下",
					command: `/卸下 ${type.name}`
				}] } : {}
			});
		});
		if (data.sets.length > 0) {
			sections.push({
				title: "套装效果",
				lines: []
			});
			for (const setInfo of data.sets) {
				const effText = setInfo.effects.map((e) => formatSetEffectLine(e.effect, e.active)).join("\n");
				const lines = [`${setInfo.name ?? "未知套装"}（${setInfo.count}件）：`, ...effText.split("\n")];
				if (setInfo.recoveryEffects?.length) lines.push("资源恢复固有效果", ...setInfo.recoveryEffects.flatMap((effect) => [recoveryEffectText(effect), effect.conditionText]));
				sections.push({ lines });
			}
		}
		message.send(buildBubble({
			isPrivate,
			bid,
			title: `${playerName}的装备`,
			sections,
			footer: [
				{
					label: "属性面板",
					command: "/属性面板"
				},
				{
					label: "一键装备",
					command: "/一键装备"
				},
				{
					label: "升级装备",
					command: "/升级装备"
				},
				{
					label: "精炼装备",
					command: "/精炼装备"
				},
				{
					label: "一键分解预览",
					command: "/一键分解装备"
				},
				...data.canUseFifthLayerFeature ? [{
					label: "模板",
					command: "/战斗模板"
				}] : [],
				{
					label: "储物袋",
					command: "/我的储物袋 装备"
				}
			]
		}));
	} catch (error) {
		logger.error("获取装备信息失败:", error);
		const md = Format.createMarkdown();
		md.addText("获取装备信息失败，请稍后重试");
		appendMiddlewareAdvice(md, equipmentRecoveryTips("equipment.equipped", "获取装备信息失败，请稍后重试"));
		message.send(FormatGui({
			isPrivate,
			bid,
			title: "",
			content: md
		}));
	}
});

//#endregion
export { res_default as default };