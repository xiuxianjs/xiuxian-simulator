import { buildBubble } from "../../presentation/bubble.js";
import "../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { newcomerArrivalAction } from "../../../constants/newcomerGuide.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/guide/enter/res.ts
var res_default = onResponse(selects, async (event) => {
	const [message] = useMessage$1();
	const [, parentNext] = useEvent();
	try {
		await runRobotBusiness(event, "guide.enter", {}, () => ({}), parentNext);
	} catch {
		await message.send(buildBubble({
			isPrivate: event.isPrivate ?? false,
			bid: event.UserId,
			title: "引气入体",
			status: "fail",
			sections: [{
				lines: ["暂时无法确认引气结果，请稍后核对。"],
				actions: [newcomerArrivalAction]
			}]
		}));
	}
});

//#endregion
export { res_default as default };