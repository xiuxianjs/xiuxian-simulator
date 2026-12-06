import { errorBubble } from "../presentation/presets.js";
import "../presentation/index.js";
import { useMessage as useMessage$1 } from "../../utils/useMessage.js";
import { selects } from "../config.js";
import { onResponse } from "alemonjs";

//#region src/response/spiritPet/nameRes.ts
var nameRes_default = onResponse(selects, async (event) => {
	const [message] = useMessage$1();
	await message.send(errorBubble({
		isPrivate: event.isPrivate ?? false,
		bar: false,
		bid: event.UserId,
		title: "灵宠命名",
		reason: "灵宠命名暂未开放",
		footer: [{
			label: "返回灵宠山",
			command: "/灵宠山"
		}]
	}));
});

//#endregion
export { nameRes_default as default };