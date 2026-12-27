import { isPrivateEvent } from "../../../utils/privateEvent.js";
import { FormatGui } from "../../../utils/messageHelper.js";
import { section } from "../../presentation/sections.js";
import { buildBubble } from "../../presentation/bubble.js";
import { getCommandBusinessErrorMessage } from "../../../utils/commandError.js";
import "../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { appendMiddlewareAdvice, appendMiddlewareBlocks } from "../../middlewareReply.js";
import { withBusinessRecovery } from "../../businessRecovery.js";
import { adviceRenderer } from "../../feedbackRenderer.js";
import { cleanLegacyInputFeedback } from "../../legacyInputFeedback.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { Format, useEvent } from "alemonjs";

//#region src/response/guild/storyline/view.ts
const back = {
	label: "返回主线",
	command: "/宗门主线"
};
const records = {
	label: "查看记录",
	command: "/宗门主线记录"
};
const daily = {
	label: "宗门日常",
	command: "/宗门日常"
};
const home = {
	label: "返回宗门",
	command: "/我的宗门"
};
function statusOf(text, mutation) {
	if (/未加入.*宗门|没有加入宗门/.test(text)) return "尚未加入宗门";
	if (/暂时不可用|暂不可用|待核对|内部错误|不完整|超时|网络异常|暂时无法确认|服务.*(?:未配置|未初始化)/.test(text)) return mutation ? "结果待核对" : "加载失败";
	if (/次数.*(?:上限|用尽|用完)/.test(text)) return "今日挑战次数已达上限";
	if (/奖励已领取/.test(text)) return "已领取";
	if (/没有可领取|暂无可领取/.test(text)) return "暂无可领取奖励";
	if (/尚未解锁/.test(text)) return "奖励未解锁";
	if (/已全部通关|已完成宗门主线参与/.test(text)) return "已完成";
	return mutation ? "操作未完成" : "查询未完成";
}
async function runStory(event, operation, args, decode, present) {
	const [message] = useMessage$1(event);
	const [, next] = useEvent();
	const mutation = operation === "guild.storyline-challenge" || operation === "guild.storyline-claim";
	const title = operation === "guild.storyline-claim" ? "宗门主线 · 奖励" : operation === "guild.storyline-challenge" ? "宗门主线挑战" : operation === "guild.storyline-records" ? "宗门主线记录" : "宗门主线";
	const frame = {
		title,
		bid: event.UserId,
		isPrivate: isPrivateEvent(event)
	};
	const render = adviceRenderer(async (reply) => {
		const status = statusOf(reply.text, mutation);
		const md = Format.createMarkdown().addBlockquote(section({ lines: ["状态：" + status, reply.text] }));
		if (reply.heading) md.addNewline().addBold(reply.heading);
		if (reply.quote && reply.quote !== reply.text) md.addNewline().addBlockquote(Format.createMarkdown().addText(reply.quote));
		appendMiddlewareBlocks(md, reply.blocks);
		appendMiddlewareAdvice(md, reply.advice);
		if (status === "结果待核对") md.addNewline().addText("请核对挑战记录、当前进度和奖励状态，避免重复提交。");
		const actions = reply.buttons.filter((b) => ![
			back.command,
			records.command,
			home.command
		].includes(b.command) && !/^\/(?:宗门主线挑战|领取宗门主线奖励)/.test(b.command));
		const links = status === "尚未加入宗门" ? [home] : [
			records,
			back,
			home
		];
		await message.send(FormatGui({
			...frame,
			content: md,
			footer: [actions, links]
		}));
	});
	const handleError = async (error) => {
		const text = getCommandBusinessErrorMessage(error);
		if (text === void 0) return false;
		await render(withBusinessRecovery(operation, cleanLegacyInputFeedback(operation, {
			title,
			heading: "",
			text,
			buttons: [],
			advice: []
		})));
		return true;
	};
	const loaded = await runRobotBusiness(event, operation, args, decode, next, render, void 0, handleError).catch(async (error) => {
		await render({
			title,
			heading: "",
			text: mutation ? error instanceof Error && error.message === "宗门主线精英掉落不完整" ? error.message : "暂时无法确认操作结果，响应不完整或连接中断。" : "服务暂时不可用，请重新查看宗门主线。",
			buttons: [],
			advice: []
		});
		return { handled: true };
	});
	if (!loaded.handled) {
		const view = present(loaded.data);
		await message.send("content" in view ? FormatGui({
			...frame,
			...view
		}) : buildBubble({
			...frame,
			...view
		}));
	}
}

//#endregion
export { back, daily, home, records, runStory };