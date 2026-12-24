import { trackPromotion } from "../../../analytics/index.js";
import { buildBubble } from "../../presentation/bubble.js";
import { createBackendRequestContext } from "../../../api/bot/context.js";
import "../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { parsePromotionCommand } from "../../../api/bot/promotion-command.js";
import { withBusinessRecovery } from "../../businessRecovery.js";
import { selects } from "../../config.js";
import { loadFinalBusiness } from "../../finalBusiness.js";
import { renderTribulationPanel } from "../../tribulation/render.js";
import App from "../../../response-apps/promotion/perform/app.js";
import { logger, onResponse, useEvent } from "alemonjs";

//#region src/response/promotion/perform/res.ts
/**
* 晋级指令
* 执行大境界晋级操作
*/
const back = [{
	label: "我的境界",
	command: "/我的境界"
}];
var res_default = onResponse(selects, async (e) => {
	const [, next] = useEvent();
	const [message] = useMessage$1();
	const bid = e?.UserId;
	const isPrivate = e.isPrivate ?? false;
	function adviceSections(advice) {
		return advice.map((tip) => ({
			lines: [tip.description],
			actions: [{
				label: tip.command.replace(/^\//, ""),
				command: tip.command
			}]
		}));
	}
	try {
		const business = await loadFinalBusiness(e, next, "realm.promotion", {}, parsePromotionCommand);
		if (business.handled) return;
		const uid = e.uid;
		const result = await App({
			load: business.load,
			uid,
			bid,
			request: createBackendRequestContext(e)
		});
		if (result.code === "SUCCESS" || result.code === "FAILED") trackPromotion(uid, result.code === "SUCCESS", result.code === "SUCCESS" ? { newRealm: result.data.newRealm?.name } : {});
		if (result.code === "TRIBULATION") {
			await message.send(renderTribulationPanel(result.data, {
				isPrivate,
				bid
			}));
			return;
		}
		if (result.code === "CAP_REACHED") {
			message.send(buildBubble({
				isPrivate,
				bid,
				title: "无法晋级",
				sections: [{ lines: [`当前最高开放境界为「${result.data.realmName}」`, "更高境界尚未开放，请等待后续更新。"] }]
			}));
			return;
		}
		if (result.code === "SUCCESS") {
			const lines = ["晋级成功！", result.data.message];
			if (result.data.tribulation && result.data.tribulation.totalLayers > 0) lines.push(`渡劫：${result.data.tribulation.name}`, `通过 ${result.data.tribulation.passedLayers}/${result.data.tribulation.totalLayers} 层`);
			if (result.data.newRealm) lines.push("=== 新境界属性 ===", `境界名称：${result.data.newRealm.name}`, `灵力：${result.data.newRealm.spiritualPower}`, `速度：${result.data.newRealm.speed}`, `法术攻击：${result.data.newRealm.magicAttack}`, `物理攻击：${result.data.newRealm.physicalAttack}`, `法术防御：${result.data.newRealm.magicDefense}`, `物理防御：${result.data.newRealm.physicalDefense}`, `修为上限：${result.data.newRealm.experienceLimit}`);
			if (result.data.unlockedRecipes.length > 0) lines.push(`丹方领悟：${result.data.unlockedRecipes.map((n) => `「${n}」`).join("、")}`);
			const sections = [{ lines }];
			if (result.data.unlockedFeatures.length > 0) sections.push({
				lines: ["本次解锁：", ...result.data.unlockedFeatures.map((feature) => `· ${feature.name}`)],
				actions: result.data.unlockedFeatures.flatMap((feature) => feature.command ? [{
					label: feature.name,
					command: feature.command
				}] : [])
			});
			if ((result.data.masterStageMessages?.length ?? 0) > 0) sections.push({ lines: ["师门反馈：", ...result.data.masterStageMessages ?? []] });
			message.send(buildBubble({
				isPrivate,
				bid,
				title: "晋级结果",
				status: "done",
				sections,
				footer: back
			}));
			return;
		}
		if (result.code === "FAILED") {
			const failMsg = result.data.message;
			const lines = ["晋级失败", failMsg];
			if (result.data.requirementLines.length > 0) lines.push(...result.data.requirementLines);
			if (result.data.tribulation && result.data.tribulation.totalLayers > 0) lines.push(`渡劫：${result.data.tribulation.name}`, result.data.tribulation.summary);
			const advice = withBusinessRecovery("realm.promotion", {
				title: "",
				heading: "",
				text: failMsg,
				buttons: [],
				advice: []
			}).advice;
			message.send(buildBubble({
				isPrivate,
				bid,
				title: "晋级结果",
				status: "fail",
				sections: [{ lines }, ...adviceSections(advice)],
				footer: back
			}));
			return;
		}
		message.send(buildBubble({
			isPrivate,
			bid,
			title: "晋级结果",
			status: "fail",
			sections: [{ lines: ["晋级过程中发生未知错误，请稍后再试或联系运营。"] }]
		}));
	} catch (error) {
		logger.error("晋级失败:", error);
		message.send(buildBubble({
			isPrivate,
			bid,
			title: "晋级结果",
			status: "fail",
			sections: [{ lines: ["晋级过程中发生未知错误，请稍后再试或联系运营。"] }]
		}));
	}
});

//#endregion
export { res_default as default };