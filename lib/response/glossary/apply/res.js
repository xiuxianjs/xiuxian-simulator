import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { GLOSSARY_APPLY_REASON_MAX_LENGTH, parseApplyParams, parseRobotGlossaryApply } from "../../../api/bot/glossary-actions-robot.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { glossaryFeedbackMessage, glossaryPending, glossaryReceipt } from "../feedback.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/glossary/apply/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [, next] = useEvent();
	const { reason } = parseApplyParams(e.MessageText ?? "");
	let loaded;
	try {
		loaded = await runRobotBusiness(e, "glossary.apply", { reason }, parseRobotGlossaryApply, next, async (reply) => {
			await message.send(glossaryFeedbackMessage(e, reply));
		});
	} catch {
		await message.send(glossaryPending(e, "词典编辑权限", "申请"));
		return;
	}
	if (loaded.handled) return;
	await message.send(glossaryReceipt(e, "词典编辑权限", "done", [
		"状态：词典编辑权限申请已提交。",
		"权限：等待运营审核，审核通过后即可录入词典。",
		`说明：申请理由最多${100}字。`
	]));
});

//#endregion
export { res_default as default };