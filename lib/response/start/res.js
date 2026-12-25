import { FormatGui } from "../../utils/messageHelper.js";
import { buildBubble } from "../presentation/bubble.js";
import { invalidateEventBackendRobotIdentity } from "../../api/bot/identity.js";
import "../presentation/index.js";
import { useMessage as useMessage$1 } from "../../utils/useMessage.js";
import { sendMiddlewareReply } from "../middlewareReply.js";
import { parseBackendRegistration } from "../../api/bot/registration.js";
import { newcomerArrivalAction, newcomerArrivalLines, newcomerArrivalTitle } from "../../constants/newcomerGuide.js";
import { invalidateEventCommandEntry } from "../../api/bot/command-entry.js";
import { trackFeatureAndResolveIdentity } from "../mwFeatureTrack.js";
import { sendTeachingMessage } from "../onboarding/context.js";
import { selects } from "../config.js";
import { runRobotBusiness } from "../robotBusiness.js";
import { sendRegistrationNamePrompt } from "./namePrompt.js";
import { Format, onResponse, useEvent } from "alemonjs";

//#region src/response/start/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const bid = e.UserId;
	const isPrivate = e.isPrivate ?? false;
	const [_, parentNext] = useEvent();
	const feedback = async (title, text) => {
		const md = Format.createMarkdown().addText(text);
		if (title) md.addNewline();
		await message.send(FormatGui({
			isPrivate,
			bid,
			title,
			content: md,
			...title ? { bar: [{
				label: "重新输入道号",
				command: "/我是"
			}] } : {}
		}));
	};
	let result;
	try {
		const response = await runRobotBusiness(e, "account.register", { region: e.GuildId ?? e.ChannelId ?? "" }, parseBackendRegistration, parentNext, (reply) => reply.buttons.length ? sendMiddlewareReply(e, reply, "footer", true) : feedback(reply.title, reply.text));
		if (response.handled) return;
		result = response.data;
	} catch {
		await feedback("", "创建存档失败，请稍后再试或联系运营。");
		return;
	}
	if (result.code === "OK") {
		invalidateEventBackendRobotIdentity(e);
		invalidateEventCommandEntry(e);
	}
	if (result.code === "EXISTING_USER") {
		e.MessageText = "/我";
		parentNext();
		return;
	}
	if (result.code === "NEED_NAME") {
		await sendRegistrationNamePrompt(e);
		return;
	}
	if (result.code === "NEED_GENDER") {
		const name = result.data.playerName;
		const md = Format.createMarkdown().addText(`道号：${name}`).addNewline().addText("请选择角色性别。道号将在创建时再次核对，此时尚未创建角色。");
		await message.send(FormatGui({
			isPrivate,
			bid,
			title: "初入仙途",
			content: md,
			bar: [{
				label: "女修",
				command: `/我是 ${name} 女`
			}, {
				label: "男修",
				command: `/我是 ${name} 男`
			}]
		}));
		return;
	}
	const identity = e.uid ? void 0 : trackFeatureAndResolveIdentity(e, true);
	const lines = newcomerArrivalLines(result.data.playerName);
	await sendTeachingMessage(e, buildBubble({
		isPrivate,
		bid,
		title: newcomerArrivalTitle,
		sections: [{ lines }],
		bar: [newcomerArrivalAction]
	}), [
		newcomerArrivalTitle,
		...lines,
		newcomerArrivalAction.command
	], void 0, "registration", identity);
});

//#endregion
export { res_default as default };