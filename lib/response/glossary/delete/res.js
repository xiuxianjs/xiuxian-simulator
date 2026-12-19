import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { parseDeleteParams, parseRobotGlossaryDelete } from "../../../api/bot/glossary-actions-robot.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { glossaryFeedbackMessage, glossaryPending, glossaryReceipt } from "../feedback.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/glossary/delete/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [, next] = useEvent();
	const keyword = parseDeleteParams(e.MessageText ?? "");
	let loaded;
	try {
		loaded = await runRobotBusiness(e, "glossary.delete", { keyword }, parseRobotGlossaryDelete, next, async (reply) => {
			await message.send(glossaryFeedbackMessage(e, reply));
		});
	} catch {
		await message.send(glossaryPending(e, "删除词典", "删除"));
		return;
	}
	if (loaded.handled) return;
	await message.send(glossaryReceipt(e, "删除词典", "done", ["状态：词条已删除。"], [{
		label: "录入词典",
		command: "/录入词典"
	}]));
});

//#endregion
export { res_default as default };