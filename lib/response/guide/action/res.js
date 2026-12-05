import { newcomerArrivalAction } from "../../../constants/newcomerGuide.js";
import { sendMiddlewareReply } from "../../middlewareReply.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/guide/action/res.ts
var res_default = onResponse(selects, async (event) => {
	const [, parentNext] = useEvent();
	try {
		await runRobotBusiness(event, "guide.skip", {}, () => ({}), parentNext);
	} catch {
		await sendMiddlewareReply(event, {
			title: "引气入体",
			heading: "",
			text: "暂时无法确认引气结果，请稍后核对。",
			buttons: [newcomerArrivalAction],
			advice: []
		});
	}
});

//#endregion
export { res_default as default };