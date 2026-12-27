import { formatGameDate } from "../../../utils/gameTime.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { parseRobotCompanionInfo } from "../../../api/bot/companion-robot-query.js";
import { backToSocial, companionQueryView } from "../queryView.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/companion/info/res.ts
var res_default = onResponse(selects, async (e) => {
	const [, next] = useEvent();
	const view = companionQueryView(e, false);
	try {
		const response = await runRobotBusiness(e, "companion.info", {}, parseRobotCompanionInfo, next, view.render, void 0, view.handleError);
		if (response.handled) return;
		const d = response.data;
		const sections = [
			{
				title: d.partnerName,
				id: d.partnerId > 0 ? d.partnerId : void 0,
				lines: [
					"状态：已结为道侣。",
					`境界：${d.partnerRealm}`,
					`誓约类型：${d.oathType === "advanced" ? "高级誓约" : "普通誓约"}`,
					...d.companionSince ? [`结缘日期：${formatGameDate(d.companionSince)}`] : [],
					`灵契值：${d.intimacy}（${d.spiritBondLevel}）`,
					`同心值：${d.tongxin}`,
					`经验加成：+${d.blessingPercent}%`,
					`双修经验：+${d.dualCultivationExp}`
				]
			},
			{
				title: "今日陪伴",
				lines: [d.companionMessage, ...d.anniversaryMessage ? [d.anniversaryMessage] : []]
			},
			{
				title: "今日活动",
				lines: [
					`双修：${d.dailyDualCultivationUsed}/1`,
					`秘境同行：${d.dailyDungeonUsed}/5`,
					`赠送礼物：${d.dailyGiftUsed}/2`
				],
				actions: [
					{
						label: "道侣任务",
						command: "/道侣任务"
					},
					{
						label: "双修",
						command: "/双修"
					},
					...d.partnerId > 0 ? [{
						label: "赠送",
						command: `/赠送 ${d.partnerId}`
					}] : []
				]
			},
			{
				title: "代领与照料",
				lines: [],
				actions: [
					{
						label: "代签到",
						command: "/道侣签到"
					},
					{
						label: "代领月卡",
						command: "/道侣月卡"
					},
					...d.partnerId > 0 ? [{
						label: "照料灵田",
						command: `/一键照料道侣灵田 ${d.partnerId}`
					}] : []
				]
			},
			{
				title: "誓约管理",
				lines: [],
				actions: [...d.oathType === "normal" ? [{
					label: "升级誓约",
					command: "/升级誓约"
				}] : [], {
					label: "解除道侣",
					command: "/解除道侣"
				}]
			}
		];
		await view.send(sections, [[backToSocial]]);
	} catch {
		await view.failure();
	}
});

//#endregion
export { res_default as default };