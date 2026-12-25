import { FormatGui } from "../../utils/messageHelper.js";
import { sendTeachingMessage } from "../onboarding/context.js";
import { Format } from "alemonjs";

//#region src/response/start/namePrompt.ts
async function sendRegistrationNamePrompt(event, title) {
	const lines = [
		...title ? ["状态：尚未踏入仙途"] : [],
		"请输入你的道号，往后道友们就这样称呼你。",
		"示例：/我是 初行"
	];
	await sendTeachingMessage(event, FormatGui({
		isPrivate: event.isPrivate ?? false,
		bid: event.UserId,
		title: title ?? "踏入仙途",
		content: Format.createMarkdown().addText(lines.join("\n")),
		bar: [{
			label: "填写道号",
			command: "/我是 ",
			autoEnter: false
		}]
	}), [title ?? "踏入仙途", ...lines], void 0, "name");
}

//#endregion
export { sendRegistrationNamePrompt };