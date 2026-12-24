import { FormatGui } from "../../../utils/messageHelper.js";
import { buildBubble } from "../../presentation/bubble.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { appendMiddlewareAdvice, appendMiddlewareBlocks } from "../../middlewareReply.js";
import { parseEquipCommand, parseRobotEquipmentEquip } from "../../../api/bot/equipment-equip.js";
import { equipmentRecoveryTips } from "../../equipmentRecovery.js";
import { selects } from "../../config.js";
import { adviceRenderer } from "../../feedbackRenderer.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { Format, logger, onResponse, useEvent } from "alemonjs";

//#region src/response/equipment/equipItem/res.ts
/**
* 装备{装备名}或装备{储物装备的id}指令
* 进行装备操作
*/
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const bid = e?.UserId;
	const [, next] = useEvent();
	const isPrivate = e.isPrivate ?? false;
	const identifier = parseEquipCommand(e.MessageText);
	try {
		const result = await runRobotBusiness(e, "equipment.equip", { identifier }, parseRobotEquipmentEquip, next, adviceRenderer(async (reply) => {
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
		const sections = [];
		const sectionLines = [];
		sectionLines.push(`✅ ${result.data.message}`);
		if (result.data.equipment) {
			const eq = result.data.equipment;
			const cardLines = [
				`装备名称：${eq.equipment.name}`,
				`品级：${eq.equipment.grade?.name ?? "未知"}`,
				`类型：${eq.equipment.equipmentType?.name ?? "未知"}`
			];
			if (eq.physicalAttack && eq.physicalAttack > 0) cardLines.push(`物理攻击：${eq.physicalAttack}`);
			if (eq.physicalAttackPercent && eq.physicalAttackPercent > 0) cardLines.push(`物理攻击加成：${+Number(eq.physicalAttackPercent).toFixed(2)}%`);
			if (eq.magicAttack && eq.magicAttack > 0) cardLines.push(`法术攻击：${eq.magicAttack}`);
			if (eq.magicAttackPercent && eq.magicAttackPercent > 0) cardLines.push(`法术攻击加成：${+Number(eq.magicAttackPercent).toFixed(2)}%`);
			if (eq.physicalDefense && eq.physicalDefense > 0) cardLines.push(`物理防御：${eq.physicalDefense}`);
			if (eq.physicalDefensePercent && eq.physicalDefensePercent > 0) cardLines.push(`物理防御加成：${+Number(eq.physicalDefensePercent).toFixed(2)}%`);
			if (eq.magicDefense && eq.magicDefense > 0) cardLines.push(`法术防御：${eq.magicDefense}`);
			if (eq.magicDefensePercent && eq.magicDefensePercent > 0) cardLines.push(`法术防御加成：${+Number(eq.magicDefensePercent).toFixed(2)}%`);
			if (eq.hp && eq.hp > 0) cardLines.push(`生命：${eq.hp}`);
			if (eq.hpPercent && eq.hpPercent > 0) cardLines.push(`生命加成：${+Number(eq.hpPercent).toFixed(2)}%`);
			if (eq.speed && eq.speed > 0) cardLines.push(`速度：${eq.speed}`);
			if (eq.critRate && eq.critRate > 0) cardLines.push(`暴击率：${+Number(eq.critRate).toFixed(2)}%`);
			if (eq.critDamage && eq.critDamage > 0) cardLines.push(`暴击伤害：${+Number(eq.critDamage).toFixed(2)}%`);
			sections.push({ lines: sectionLines });
			sections.push({ lines: cardLines });
		} else sections.push({ lines: sectionLines });
		if (result.data.recoveryChanges?.length) sections.push({ lines: result.data.recoveryChanges });
		message.send(buildBubble({
			isPrivate,
			bid,
			title: "",
			sections,
			footer: [{
				label: "我的装备",
				command: "/我的装备"
			}]
		}));
	} catch (error) {
		logger.error("装备操作失败:", error);
		const md = Format.createMarkdown();
		md.addText("装备操作失败，请稍后重试");
		appendMiddlewareAdvice(md, equipmentRecoveryTips("equipment.equip", "装备操作失败，请稍后重试"));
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