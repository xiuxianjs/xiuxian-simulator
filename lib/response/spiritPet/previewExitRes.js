import { errorBubble, resultBubble } from "../presentation/presets.js";
import { record } from "../../api/schemas/ranking-values.js";
import "../presentation/index.js";
import { useMessage as useMessage$1 } from "../../utils/useMessage.js";
import { selects } from "../config.js";
import { runRobotBusiness } from "../robotBusiness.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/spiritPet/previewExitRes.ts
const command = "/取消灵宠预览";
const pattern = /^r1_[a-z0-9]{1,13}_(po|pr|pn|sp|st|sl|sa|sm|m)_[a-z0-9]{1,13}_[a-f0-9]{24}$/;
const pasture = {
	label: "返回灵宠山",
	command: "/灵宠山"
};
const exitSpiritPetPreview = (reference) => ({
	label: "取消预览",
	command: `${command} ${reference}`
});
function returnToPreviewSource(data) {
	const petId = Number(data.petId);
	switch (data.kind) {
		case "m": return {
			label: "返回灵宠分类",
			command: "/珍宝楼 筛选 灵宠"
		};
		case "sm": return {
			label: "返回灵宠上架",
			command: "/交易上架 灵宠"
		};
		case "sl": return {
			label: "返回灵宠配装",
			command: "/灵宠配装"
		};
		case "sa": return {
			label: "返回灵宠事件",
			command: "/秘境灵宠事件"
		};
		case "pr": return petId > 0 && Number.isSafeInteger(petId) ? {
			label: "返回替换选择",
			command: `/灵宠山替换 ${petId}`
		} : {
			label: "返回待加入列表",
			command: "/灵宠山 替换"
		};
		default: return petId > 0 && Number.isSafeInteger(petId) ? {
			label: "返回灵宠",
			command: `/灵宠详情 ${petId}`
		} : pasture;
	}
}
var previewExitRes_default = onResponse(selects, async (event) => {
	const [, next] = useEvent();
	const [message] = useMessage$1();
	const target = {
		isPrivate: event.isPrivate ?? false,
		bid: event.UserId,
		bar: false
	};
	const [, ref, ...extra] = event.MessageText.trim().split(/\s+/);
	if (extra.length || !pattern.test(ref ?? "") || [...`${command} ${ref}`].length > 80) {
		const kind = /^r1_[a-z0-9]{1,13}_([a-z]{1,2})_/.exec(ref ?? "")?.[1];
		await message.send(errorBubble({
			...target,
			title: "灵宠预览",
			reason: "预览编号无效，请返回重新操作。",
			footer: [returnToPreviewSource({ kind })]
		}));
		return;
	}
	const result = await runRobotBusiness(event, "spirit-pet.preview-exit", { confirmationRef: ref }, record, next);
	if (result.handled) return;
	const completed = result.data.state === "completed";
	const lines = completed ? ["状态：操作已经提交，可用原确认按钮查看回执。"] : [result.data.state === "cancelled" ? "状态：预览已取消。" : "状态：预览已关闭或到期。"];
	await message.send(resultBubble({
		...target,
		title: "灵宠预览",
		status: completed ? "skip" : "done",
		lines,
		footer: [returnToPreviewSource(result.data)]
	}));
});

//#endregion
export { previewExitRes_default as default, exitSpiritPetPreview };