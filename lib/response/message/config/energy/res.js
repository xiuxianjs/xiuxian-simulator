import { buildBubble } from "../../../presentation/bubble.js";
import "../../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../../utils/useMessage.js";
import { selects } from "../../../config.js";
import App from "../../../../response-apps/message/config/teamPreferences/app.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/message/config/energy/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const bid = e?.UserId;
	const [, next] = useEvent();
	const isPrivate = e.isPrivate ?? false;
	const teamMentalMatch = (e.MessageText || "").match(/^(!|！|\/|#|＃)?配置组队精力\s+(消耗|不消耗)$/);
	if (teamMentalMatch) {
		const result = await App({
			event: e,
			next,
			action: {
				type: "TEAM_DUNGEON_NO_MENTAL",
				enabled: teamMentalMatch[2] === "不消耗"
			}
		});
		if (!result) return;
		if (result.code !== "OK" || result.data.type !== "TEAM_DUNGEON_NO_MENTAL") {
			message.send(buildBubble({
				isPrivate,
				bid,
				title: "组队精力",
				status: "fail",
				sections: [{ lines: ["设置配置失败"] }]
			}));
			return;
		}
		message.send(buildBubble({
			isPrivate,
			bid,
			title: "组队精力",
			status: "done",
			sections: [{ lines: [`组队精力已设置为：${result.data.enabled ? "不消耗" : "消耗"}`] }]
		}));
	}
});

//#endregion
export { res_default as default };