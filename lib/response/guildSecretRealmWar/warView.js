import { FormatGui } from "../../utils/messageHelper.js";
import { section } from "../presentation/sections.js";
import { buildBubble } from "../presentation/bubble.js";
import { getCommandBusinessErrorMessage } from "../../utils/commandError.js";
import "../presentation/index.js";
import { useMessage as useMessage$1 } from "../../utils/useMessage.js";
import { appendMiddlewareAdvice, appendMiddlewareBlocks } from "../middlewareReply.js";
import { adviceRenderer } from "../feedbackRenderer.js";
import { runRobotBusiness } from "../robotBusiness.js";
import { Format, useEvent } from "alemonjs";

//#region src/response/guildSecretRealmWar/warView.ts
const home = {
	label: "返回攻防战",
	command: "/灵脉攻防战",
	autoEnter: false
};
const list = {
	label: "攻防列表",
	command: "/灵脉攻防战列表 1",
	autoEnter: false
};
const guild = {
	label: "返回宗门",
	command: "/我的宗门",
	autoEnter: false
};
function statusOf(text, mutation) {
	if (/不在.*开放时间|尚未开放|未开启/.test(text)) return "活动未开放";
	if (/次数.*(?:上限|用尽|用完)/.test(text)) return "本周挑战次数已达上限";
	if (/尚未加入宗门|未加入.*宗门/.test(text)) return "尚未加入宗门";
	if (/奖励已领取/.test(text)) return "已领取";
	if (/没有占领|不能领取/.test(text)) return "暂无可领取奖励";
	if (/冻结期/.test(text)) return "阵位冻结中";
	if (/暂时不可用|暂不可用|待核对|内部错误|响应不完整|超时|网络异常|暂时无法确认|服务.*(?:未配置|未初始化)/.test(text)) return mutation ? "结果待核对" : "加载失败";
	return mutation ? "操作未完成" : "查询未完成";
}
async function runWar(event, operation, args, decode, present) {
	const [message] = useMessage$1(event);
	const [, next] = useEvent();
	const mutation = operation !== "secret-realm.home";
	const frame = {
		title: operation === "secret-realm.challenge" ? "灵脉攻防战 · 挑战" : "灵脉攻防战",
		isPrivate: event.isPrivate ?? false,
		bid: event.UserId
	};
	const render = adviceRenderer(async (reply) => {
		const status = statusOf(reply.text, mutation);
		const md = Format.createMarkdown().addBlockquote(section({ lines: ["状态：" + status, reply.text] }));
		if (reply.heading) md.addNewline().addBold(reply.heading);
		if (reply.quote && reply.quote !== reply.text) md.addNewline().addBlockquote(Format.createMarkdown().addText(reply.quote));
		appendMiddlewareBlocks(md, reply.blocks);
		appendMiddlewareAdvice(md, reply.advice, false);
		if (status === "结果待核对") md.addNewline().addText("请核对阵位、剩余次数和奖励记录，避免重复提交。");
		const actions = reply.buttons.filter((b) => ![
			home.command,
			list.command,
			guild.command
		].includes(b.command) && !/挑战|领取奖励/.test(b.command)).map((b) => ({
			...b,
			autoEnter: false
		}));
		await message.send(FormatGui({
			...frame,
			content: md,
			footer: [actions, [
				list,
				home,
				guild
			]]
		}));
	});
	const handleError = async (error) => {
		const text = getCommandBusinessErrorMessage(error);
		if (text === void 0) return false;
		await render({
			title: frame.title,
			heading: "",
			text,
			buttons: [],
			advice: []
		});
		return true;
	};
	const loaded = await runRobotBusiness(event, operation, args, decode, next, render, void 0, handleError).catch(async () => {
		await render({
			title: frame.title,
			heading: "",
			text: mutation ? "暂时无法确认操作结果。" : "服务暂时不可用，请重新查看。",
			buttons: [],
			advice: []
		});
		return { handled: true };
	});
	if (!loaded.handled) await message.send(buildBubble({
		...frame,
		...present(loaded.data)
	}));
}

//#endregion
export { guild, home, list, runWar };