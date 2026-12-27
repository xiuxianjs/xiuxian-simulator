import { buildBubble } from "../../../presentation/bubble.js";
import "../../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../../utils/useMessage.js";
import { selects } from "../../../config.js";
import App from "../../../../response-apps/message/config/enumPreferences/app.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/message/config/mode/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const bid = e?.UserId;
	const [, next] = useEvent();
	const isPrivate = e.isPrivate ?? false;
	const modeMatch = (e.MessageText || "").match(/^(!|！|\/|#|＃)?配置秘境模式\s+(自动|手动)$/);
	if (modeMatch) {
		const modeText = modeMatch[2];
		const result = await App({
			event: e,
			next,
			action: {
				type: "DUNGEON_BATTLE_MODE",
				mode: modeText === "自动" ? "auto" : "manual"
			}
		});
		if (!result) return;
		if (result.code !== "OK" || result.data.type !== "DUNGEON_BATTLE_MODE") {
			message.send(buildBubble({
				isPrivate,
				bid,
				title: "秘境战法",
				status: "fail",
				sections: [{ lines: ["设置配置失败"] }]
			}));
			return;
		}
		message.send(buildBubble({
			isPrivate,
			bid,
			title: "秘境战法",
			status: "done",
			sections: [{ lines: [`秘境战斗模式已设置为：${result.data.mode === "auto" ? "自动" : "手动"}`] }]
		}));
	}
});

//#endregion
export { res_default as default };