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
import { backToGuild } from "./memberView.js";
import { Format } from "alemonjs";

//#region src/response/guild/contentView.ts
const guildDetails = {
	label: "查看宗门资料",
	command: "/我的宗门 资料"
};
const essenceList = {
	label: "查看宗门精华",
	command: "/宗门精华"
};
const noticePage = {
	label: "查看宗门公告",
	command: "/宗门公告"
};
const introPage = {
	label: "查看宗门简介",
	command: "/宗门简介"
};
function guildContentView(event, operation, title, mutation, actions, edit) {
	const [message] = useMessage$1(event);
	const frame = {
		title,
		bid: event.UserId,
		isPrivate: isPrivateEvent(event)
	};
	const send = (sections, footer = [actions, [backToGuild]]) => message.send(buildBubble({
		...frame,
		sections,
		footer
	}));
	const pending = () => send([{ lines: mutation ? ["状态：结果待核对。", "说明：请查看当前宗门内容及原回执，再决定是否操作。"] : ["状态：加载失败。", "说明：可重试查询。"] }]);
	const render = adviceRenderer(async (reply) => {
		const noGuild = /未加入.*宗门|没有宗门|不在宗门/.test(reply.text);
		const denied = /只有.*才能|仅宗主|权限不足|没有执行该操作的权限/.test(reply.text);
		const refused = /不适当|未通过审核|审核拒绝/.test(reply.text);
		const reviewUnavailable = /审核暂不可用|审核服务.*不可用|无法核对/.test(reply.text);
		const uncertain = !reviewUnavailable && /暂时不可用|暂不可用|待核对|内部错误|响应不完整|服务.*(?:未配置|未初始化)|检查权限失败|获取锁超时/.test(reply.text);
		const status = noGuild ? "尚未加入宗门" : denied ? "操作受限" : refused ? "内容审核未通过" : reviewUnavailable ? "审核暂不可用" : uncertain ? mutation ? "结果待核对" : "加载失败" : mutation ? "操作未完成" : "加载失败";
		const md = Format.createMarkdown().addBlockquote(section({ lines: ["状态：" + status + "。", reply.text] }));
		if (reply.heading) md.addNewline().addBold(reply.heading);
		if (reply.quote && reply.quote !== reply.text) md.addNewline().addBlockquote(Format.createMarkdown().addText(reply.quote));
		appendMiddlewareBlocks(md, reply.blocks);
		appendMiddlewareAdvice(md, reply.advice);
		if (uncertain && mutation) md.addNewline().addText("说明：请查看当前内容与原回执，再决定是否操作。");
		const buttons = [...reply.buttons, ...noGuild ? [{
			label: "查看宗门列表",
			command: "/宗门列表"
		}] : actions];
		if (edit && !noGuild && !denied && !uncertain && (refused || reviewUnavailable || /不能为空|不能超过|至少需要|只能包含|未找到匹配的境界|名称已被占用/.test(reply.text))) buttons.unshift(edit);
		if (operation === "guild.rename" && /物品数量不足/.test(reply.text)) buttons.push({
			label: "查看储物袋",
			command: "/储物袋"
		}, {
			label: "查看万宝楼",
			command: "/商店 万宝楼"
		});
		await message.send(FormatGui({
			...frame,
			content: md,
			footer: [[...new Map(buttons.filter((button) => button.command !== backToGuild.command).map((button) => [button.command, button])).values()], [backToGuild]]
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
			await render(withBusinessRecovery(operation, {
				title,
				heading: "",
				text: reason,
				buttons: [],
				advice: []
			}));
			return true;
		}
	};
}

//#endregion
export { essenceList, guildContentView, guildDetails, introPage, noticePage };