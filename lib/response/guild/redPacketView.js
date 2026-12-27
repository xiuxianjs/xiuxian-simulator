import { isPrivateEvent } from "../../utils/privateEvent.js";
import { FormatGui } from "../../utils/messageHelper.js";
import { section } from "../presentation/sections.js";
import { buildBubble } from "../presentation/bubble.js";
import { getCommandBusinessErrorMessage } from "../../utils/commandError.js";
import "../presentation/index.js";
import { useMessage as useMessage$1 } from "../../utils/useMessage.js";
import { appendMiddlewareAdvice, appendMiddlewareBlocks } from "../middlewareReply.js";
import { withBusinessRecovery } from "../businessRecovery.js";
import { adviceRenderer } from "../feedbackRenderer.js";
import { cleanLegacyInputFeedback } from "../legacyInputFeedback.js";
import { runRobotBusiness } from "../robotBusiness.js";
import { Format, useEvent } from "alemonjs";

//#region src/response/guild/redPacketView.ts
const list = {
	label: "宗门红包",
	command: "/宗门红包"
};
const mine = {
	label: "我发的红包",
	command: "/我发的红包"
};
const home = {
	label: "返回宗门",
	command: "/我的宗门"
};
const send = {
	label: "发红包",
	command: "/发红包"
};
function packetStatus(text, mutation) {
	if (/未加入.*宗门|没有加入宗门/.test(text)) return "尚未加入宗门";
	if (/暂时不可用|暂不可用|待核对|内部错误|响应不完整|超时|网络异常|暂时无法确认|服务.*(?:未配置|未初始化)/.test(text)) return mutation ? "结果待核对" : "加载失败";
	if (/已领取过此红包|已领取/.test(text)) return "已领取";
	if (/已被领完|已领完/.test(text)) return "已领完";
	if (/已过期/.test(text)) return "已过期";
	if (/尚未过期/.test(text)) return "尚未到回收时间";
	if (/已回收/.test(text)) return "已回收";
	if (/权限/.test(text)) return "操作受限";
	if (/不存在|已失效/.test(text)) return "红包不可用";
	return mutation ? "操作未完成" : "查询未完成";
}
async function runPacket(event, operation, args, decode, present) {
	const [message] = useMessage$1(event);
	const [, next] = useEvent();
	const mutation = operation.startsWith("guild.red-packet-");
	const title = operation === "guild.red-packet-send" ? "发红包" : operation === "guild.red-packet-recycle" ? "回收红包" : operation === "guild.red-packet-claim" ? "领红包" : operation === "guild.my-red-packets" ? mine.label : list.label;
	const frame = {
		title,
		bid: event.UserId,
		isPrivate: isPrivateEvent(event)
	};
	const render = adviceRenderer(async (reply) => {
		const status = packetStatus(reply.text, mutation);
		const md = Format.createMarkdown().addBlockquote(section({ lines: [
			"状态：" + status,
			...args.packetId ? ["红包 #" + args.packetId] : [],
			reply.text
		] }));
		if (reply.heading) md.addNewline().addBold(reply.heading);
		if (reply.quote && reply.quote !== reply.text) md.addNewline().addBlockquote(Format.createMarkdown().addText(reply.quote));
		appendMiddlewareBlocks(md, reply.blocks);
		appendMiddlewareAdvice(md, reply.advice);
		if (status === "结果待核对") md.addNewline().addText("请核对原回执和红包记录，避免重复提交。");
		const actions = reply.buttons.filter((b) => ![
			list.command,
			mine.command,
			home.command
		].includes(b.command) && !/^\/(?:发红包|领红包|回收红包)\s/.test(b.command));
		const back = operation === "guild.red-packet-claim" ? [list, home] : [
			mine,
			list,
			home
		];
		await message.send(FormatGui({
			...frame,
			content: md,
			footer: [actions, back]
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
	const loaded = await runRobotBusiness(event, operation, args, decode, next, render, void 0, handleError).catch(async () => {
		await render({
			title,
			heading: "",
			text: mutation ? "暂时无法确认操作结果。" : "服务暂时不可用，请重新查看红包列表。",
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
function packetList(text, own, guildName, items) {
	const current = own ? mine : list;
	const other = own ? list : mine;
	const page = Math.max(1, Number(text.trim().match(/(\d+)$/)?.[1] ?? 1));
	const total = Math.ceil(items.length / 5);
	const title = current.label + " · " + (guildName?.trim() ? guildName : "未知宗门");
	const footer = [[send, other], [home]];
	if (!items.length) return {
		title,
		sections: [{ lines: [own ? "你还没有发过红包。" : "没有可领红包。"] }],
		footer
	};
	if (page > total) return {
		title,
		sections: [{ lines: ["页码超出范围：总页数为 " + total + " 页"] }],
		footer: [[{
			label: "返回首页",
			command: current.command
		}], [home]]
	};
	return {
		title,
		sections: [...own ? [{
			plain: true,
			lines: ["仅发放人可回收过期未领完的余额。"]
		}] : [], ...items.slice((page - 1) * 5, page * 5)],
		footer,
		nav: total > 1 ? {
			current: page,
			total,
			count: items.length,
			command: current.command + " {page}"
		} : void 0
	};
}

//#endregion
export { home, list, mine, packetList, runPacket, send };