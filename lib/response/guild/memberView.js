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
import { Format } from "alemonjs";

//#region src/response/guild/memberView.ts
const backToGuild = {
	label: "返回我的宗门",
	command: "/我的宗门"
};
const guildMembers = {
	label: "查看宗门成员",
	command: "/宗门成员列表"
};
const roleOptions = {
	label: "查看可任命职位",
	command: "/宗门改职"
};
const resignOptions = {
	label: "查看卸任对象",
	command: "/卸任"
};
const kickOptions = {
	label: "查看可踢出成员",
	command: "/踢出成员"
};
function guildMemberView(event, operation, title, mutation, actions) {
	const [message] = useMessage$1(event);
	const frame = {
		title,
		isPrivate: isPrivateEvent(event),
		bid: event.UserId
	};
	const send = (sections, footer = [actions, [backToGuild]]) => message.send(buildBubble({
		...frame,
		sections,
		footer
	}));
	const pending = () => send([{ lines: mutation ? ["状态：结果待核对。", "说明：请核对当前成员及职位后再决定下一步。"] : ["状态：列表加载失败。", "说明：可重试查询。"] }]);
	const render = adviceRenderer(async (reply) => {
		const noGuild = /未加入.*宗门|不在宗门中|没有宗门/.test(reply.text);
		const unknown = /暂时不可用|暂不可用|响应不完整|服务.*(?:未初始化|未配置)|内部错误|待核对|操作失败，请稍后/.test(reply.text);
		const permission = /权限不足|没有执行该操作的权限|只能任命比自己|不能任命.*职位|只有宗主/.test(reply.text);
		const status = noGuild ? "尚未加入宗门" : permission ? "操作受限" : unknown && mutation ? "结果待核对" : unknown || !mutation ? "列表加载失败" : "操作未完成";
		const md = Format.createMarkdown().addBlockquote(section({ lines: ["状态：" + status + "。", reply.text] }));
		if (reply.heading) md.addNewline().addBold(reply.heading);
		if (reply.quote && reply.quote !== reply.text) md.addNewline().addBlockquote(Format.createMarkdown().addText(reply.quote));
		appendMiddlewareBlocks(md, reply.blocks);
		appendMiddlewareAdvice(md, reply.advice);
		if (unknown && mutation) md.addNewline().addText("说明：请核对当前宗门状态和原回执，再决定下一步。");
		const recovery = [...reply.buttons, ...noGuild ? [{
			label: "查看宗门列表",
			command: "/宗门列表"
		}] : permission ? [] : actions].filter((button) => button.command !== backToGuild.command);
		if (/未回收的宗门红包/.test(reply.text)) recovery.push({
			label: "查看发出的红包",
			command: "/我发的红包"
		});
		await message.send(FormatGui({
			...frame,
			content: md,
			footer: [[...new Map(recovery.map((button) => [button.command, button])).values()], [backToGuild]]
		}));
	});
	return {
		frame,
		send,
		pending,
		render,
		handleError: async (error) => {
			const reason = getCommandBusinessErrorMessage(error);
			if (reason === void 0) return false;
			await render(withBusinessRecovery(operation, cleanLegacyInputFeedback(operation, {
				title,
				heading: "",
				text: reason,
				buttons: [],
				advice: []
			})));
			return true;
		}
	};
}

//#endregion
export { backToGuild, guildMemberView, guildMembers, kickOptions, resignOptions, roleOptions };