import { confirmBubble, detailBubble, errorBubble, resultBubble } from "../presentation/presets.js";
import { number, record, text } from "../../api/schemas/ranking-values.js";
import "../presentation/index.js";
import { useMessage as useMessage$1 } from "../../utils/useMessage.js";
import { selects } from "../config.js";
import { runRobotBusiness } from "../robotBusiness.js";
import { exitSpiritPetPreview } from "./previewExitRes.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/spiritPet/nameRes.ts
const nameCommand = "/灵宠命名";
const confirmCommand = "/确认灵宠命名";
const pasture = {
	label: "返回灵宠山",
	command: "/灵宠山"
};
function validReference(reference) {
	return /^r1_[a-z0-9]{1,13}_pn_[a-z0-9]{1,13}_[a-f0-9]{24}$/.test(reference) && [...`${confirmCommand} ${reference}`].length <= 80;
}
function returnToPet(id) {
	return {
		label: "返回灵宠",
		command: `/灵宠详情 ${id}`
	};
}
var nameRes_default = onResponse(selects, async (event) => {
	const [, next] = useEvent();
	const [message] = useMessage$1();
	const target = {
		isPrivate: event.isPrivate ?? false,
		bid: event.UserId
	};
	const command = event.MessageText.trim().replace(/^[/!！#＃]/, "");
	const [, action, argument, name] = /^(\S+)(?:\s+(\S+))?(?:\s+([\s\S]+))?$/.exec(command) ?? [];
	if (action === "确认灵宠命名") {
		if (!argument || name || !validReference(argument)) {
			await message.send(errorBubble({
				...target,
				title: "灵宠命名",
				reason: "确认编号无效，可返回灵宠山重新预览。",
				footer: [pasture]
			}));
			return;
		}
		const result = await runRobotBusiness(event, "spirit-pet.name-confirm", { confirmationRef: argument }, record, next);
		if (!result.handled) {
			const pet = record(result.data.pet);
			await message.send(resultBubble({
				...target,
				title: "灵宠命名",
				status: "done",
				lines: [`结果：${text(result.data.displayName)} #${number(pet.id)}`],
				footer: [returnToPet(number(pet.id))]
			}));
		}
		return;
	}
	const petId = Number(argument);
	if (!/^\d+$/.test(argument ?? "") || !Number.isSafeInteger(petId) || petId < 1) {
		await message.send(errorBubble({
			...target,
			title: "灵宠命名",
			reason: "可从灵宠详情打开命名，或输入 /灵宠命名 编号 名字。",
			footer: [pasture]
		}));
		return;
	}
	if (!name) {
		await message.send(detailBubble({
			...target,
			title: "灵宠命名",
			groups: [{
				lines: ["格式：1～8 个中文、英文或数字。"],
				actions: [{
					label: "输入名字",
					command: `${nameCommand} ${petId} `,
					autoEnter: false
				}]
			}],
			footer: [returnToPet(petId)]
		}));
		return;
	}
	const result = await runRobotBusiness(event, "spirit-pet.name-preview", {
		petId,
		name
	}, record, next);
	if (result.handled) return;
	const quote = result.data;
	const reference = text(quote.confirmationRef);
	const back = returnToPet(number(quote.petId));
	if (!validReference(reference)) {
		await message.send(errorBubble({
			...target,
			title: "灵宠命名",
			reason: "预览暂不可用，可返回灵宠详情。",
			footer: [back]
		}));
		return;
	}
	await message.send(confirmBubble({
		...target,
		title: "灵宠命名预览",
		target: [
			`灵宠：${text(quote.currentName)} #${number(quote.petId)}`,
			`变化：${text(quote.currentName)} → ${text(quote.newName)}`,
			"时限：预览有效 5 分钟"
		],
		costs: ["费用：免费"],
		actions: [{
			label: "确认命名",
			command: `${confirmCommand} ${reference}`
		}],
		back: exitSpiritPetPreview(reference)
	}));
});

//#endregion
export { nameRes_default as default };