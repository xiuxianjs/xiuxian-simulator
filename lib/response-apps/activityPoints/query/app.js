import { getBackendActivityPoints } from "../../../api/bot/activity-points-queries.js";
import { presentActivityPoints } from "../../../api/bot/activity-points-robot.js";
import { logger } from "alemonjs";

//#region src/response-apps/activityPoints/query/app.ts
async function App(params) {
	if (!params.uid) return { code: "INVALID_USER" };
	try {
		const rewardInfo = await getBackendActivityPoints(params.bid, params.uid, params.type);
		return {
			code: "OK",
			data: presentActivityPoints(rewardInfo)
		};
	} catch (error) {
		logger.error(`查看${params.type === "daily" ? "日常" : "周常"}活跃失败:`, error);
		return { code: "LOAD_FAILED" };
	}
}

//#endregion
export { App as default };