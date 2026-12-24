import { FormatGui } from "../../utils/messageHelper.js";
import { useMessage as useMessage$1 } from "../../utils/useMessage.js";
import { selects } from "../config.js";
import { Format, onResponse } from "alemonjs";

//#region src/response/spar/acceptRes.ts
var acceptRes_default = onResponse(selects, async (event) => {
	const [message] = useMessage$1();
	await message.send(FormatGui({
		isPrivate: event.isPrivate ?? false,
		bid: event.UserId,
		title: "比试",
		content: Format.createMarkdown().addText("指定对手即可发起比试。"),
		footer: [{
			label: "比试",
			command: "/比试"
		}, {
			label: "队伍比试",
			command: "/队伍比试"
		}]
	}));
});

//#endregion
export { acceptRes_default as default };