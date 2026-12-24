import { FormatGui } from "../../../utils/messageHelper.js";
import { buildBubble } from "../../presentation/bubble.js";
import { recoveryEffectText } from "../../../api/schemas/resource-recovery.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { appendMiddlewareAdvice, appendMiddlewareBlocks } from "../../middlewareReply.js";
import { parseRobotEquipmentDetail } from "../../../api/bot/equipment-detail-queries.js";
import { equipmentRecoveryTips } from "../../equipmentRecovery.js";
import { selects } from "../../config.js";
import { adviceRenderer } from "../../feedbackRenderer.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { formatStatParts } from "../setEffectFormat.js";
import { Format, logger, onResponse, useEvent } from "alemonjs";

//#region src/response/equipment/equipmentDetail/res.ts
/**
* 我的{装备类型}指令
* 显示特定部位装备的详细信息
*/
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const bid = e?.UserId;
	const [, next] = useEvent();
	const isPrivate = e.isPrivate ?? false;
	const equipmentTypeName = e.MessageText.trim().match(/^(!|！|\/|#|＃)?我的(武器|饰品|法袍|衣服|鞋子?|头饰|羽翼)$/)?.[2]?.trim() ?? null;
	try {
		const result = await runRobotBusiness(e, "equipment.detail", { typeName: equipmentTypeName }, parseRobotEquipmentDetail, next, adviceRenderer(async (reply) => {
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
		const { item: equippedItem, playerName } = result.data;
		const attrs = formatStatParts(equippedItem, "full", "：").map((s) => `   ${s}`);
		const sections = [{ lines: [
			`装备名称：${equippedItem.equipment.name}`,
			`品级：${equippedItem.equipment.grade?.name ?? "未知"}`,
			`装备ID：${equippedItem.id}`,
			...equippedItem.crafterName ? [`打造者：${equippedItem.crafterName}`] : [],
			"【属性信息】",
			...attrs.length > 0 ? attrs : ["暂无属性加成"],
			`状态：${equippedItem.isLocked ? "已锁定" : "未锁定"}`
		] }];
		if (equippedItem.recoveryEffects?.length) sections.push({ lines: ["资源恢复固有效果", ...equippedItem.recoveryEffects.flatMap((effect) => [recoveryEffectText(effect), effect.conditionText])] });
		message.send(buildBubble({
			isPrivate,
			bid,
			title: `${playerName}的${equipmentTypeName}详情`,
			sections,
			footer: [
				{
					label: "升级",
					command: `/升级装备 ${equippedItem.id}`
				},
				{
					label: "精炼",
					command: `/精炼装备 ${equippedItem.id}`
				},
				{
					label: `卸下 ${equipmentTypeName}`,
					command: `/卸下 ${equipmentTypeName}`
				}
			]
		}));
	} catch (error) {
		logger.error("获取装备详情失败:", error);
		const md = Format.createMarkdown();
		md.addText("获取装备详情失败，请稍后重试");
		appendMiddlewareAdvice(md, equipmentRecoveryTips("equipment.detail", "查询失败"));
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