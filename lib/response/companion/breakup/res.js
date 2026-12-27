import { parseRobotCompanionBreakup } from "../../../api/bot/companion-actions-robot.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { breakupEffects, cancelRelationshipChange, relationshipChangeView } from "../relationshipChangeView.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/companion/breakup/res.ts
var res_default = onResponse(selects, async (e) => {
	const reference = /^[!！/#＃]?解除道侣\s+确认\s+(r1_[a-z0-9]+_cbk_[a-z0-9]+_[a-f0-9]{24})$/.exec((e.MessageText ?? "").trim())?.[1];
	const confirmed = Boolean(reference);
	const [, next] = useEvent();
	const view = relationshipChangeView(e, "解除道侣", confirmed);
	try {
		const response = await runRobotBusiness(e, "companion.breakup", reference ? { reference } : { bindPreview: true }, (value) => {
			const result = parseRobotCompanionBreakup(value);
			if (result.mode === "result") return result;
			const q = value;
			if (typeof q.partnerId !== "number" || !Number.isSafeInteger(q.partnerId) || q.partnerId < 1 || typeof q.reference !== "string" || !/^r1_[a-z0-9]+_cbk_[a-z0-9]+_[a-f0-9]{24}$/.test(q.reference) || [..."/解除道侣 确认 " + q.reference].length > 80) throw new Error("解除预览无效");
			return {
				...result,
				reference: q.reference,
				partnerId: q.partnerId
			};
		}, next, view.render, void 0, view.handleError);
		if (response.handled) return;
		const result = response.data;
		if (result.mode === "preview") {
			if (confirmed) {
				await view.pending();
				return;
			}
			await view.send([{
				title: result.partnerName,
				id: result.partnerId,
				lines: [
					"状态：待确认解除道侣。",
					...breakupEffects,
					"消耗：无。",
					"说明：解除后若想恢复道侣关系，需重新结缘。"
				]
			}, {
				lines: ["时限：60 秒内有效，关系变化后请重新预览。"],
				actions: [{
					label: "确认解除",
					command: "/解除道侣 确认 " + result.reference
				}]
			}], [[cancelRelationshipChange]]);
			return;
		}
		if (!confirmed) {
			await view.pending();
			return;
		}
		await view.send([{ lines: [
			"状态：解除成功。",
			result.message,
			...breakupEffects
		] }, { lines: [result.narrativeText] }], [[{
			label: "我的好友",
			command: "/我的好友"
		}], [{
			label: "返回我的道侣",
			command: "/我的道侣"
		}]]);
	} catch {
		await view.pending();
	}
});

//#endregion
export { res_default as default };