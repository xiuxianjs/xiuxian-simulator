import { selects } from "../config.js";
import { runRobotBusiness } from "../robotBusiness.js";
import { backToCompanion } from "./queryView.js";
import { companionActivityView } from "./activityView.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/companion/rewardResponse.ts
function companionRewardResponse(operation, title, decode) {
	return onResponse(selects, async (e) => {
		const [, next] = useEvent();
		const view = companionActivityView(e, title);
		try {
			const response = await runRobotBusiness(e, operation, {}, decode, next, view.render, void 0, view.handleError);
			if (response.handled) return;
			const [recipient, ...remaining] = response.data;
			const progress = operation === "companion.claim-daily" ? remaining.shift() : void 0;
			const ownership = remaining.pop();
			const other = operation === "companion.claim-daily" ? {
				label: "代领月卡",
				command: "/道侣月卡"
			} : {
				label: "代签到",
				command: "/道侣签到"
			};
			await view.send([{ lines: [
				"状态：领取成功。",
				recipient,
				...progress ? [progress] : []
			] }, {
				title: "本次奖励",
				lines: [...remaining.length ? remaining : ["状态：本次无额外奖励明细。"], ...ownership ? [ownership] : []]
			}], [[other], [backToCompanion]]);
		} catch {
			await view.pending();
		}
	});
}

//#endregion
export { companionRewardResponse };