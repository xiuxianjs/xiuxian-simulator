import { isPrivateEvent } from "../../../utils/privateEvent.js";
import { FormatGui } from "../../../utils/messageHelper.js";
import { section } from "../../presentation/sections.js";
import { buildBubble } from "../../presentation/bubble.js";
import { getCommandBusinessErrorMessage } from "../../../utils/commandError.js";
import { parseGuildHome } from "../../../api/bot/guild-home-query.js";
import "../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { appendMiddlewareAdvice, appendMiddlewareBlocks } from "../../middlewareReply.js";
import { selects } from "../../config.js";
import { adviceRenderer } from "../../feedbackRenderer.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { checkEncounterAfterPanel } from "../../onlineEncounter/afterPanel.js";
import { buildGuildHomePage } from "./view.js";
import { Format, onResponse, useEvent } from "alemonjs";

//#region src/response/guild/myGuild/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [, next] = useEvent();
	const frame = {
		isPrivate: isPrivateEvent(e),
		bid: e.UserId,
		title: "我的宗门"
	};
	const match = (e.MessageText ?? "").trim().match(/^[!！/#＃]?(?:我的宗门|查看势力)(?:\s+(活动|资料|管理))?$/);
	const current = "/我的宗门" + (match?.[1] ? " " + match[1] : "");
	const directory = {
		label: "宗门列表",
		command: "/宗门列表"
	};
	const returnHome = {
		label: "返回资料",
		command: "/我的资料"
	};
	const renderFailure = async (reply) => {
		const locked = /需达到.+后开放/.test(reply.text);
		const md = Format.createMarkdown().addBlockquote(section({ lines: [locked ? "状态：宗门尚未开放。" : "状态：宗门信息加载失败。", reply.text] }));
		if (reply.quote && reply.quote !== reply.text) md.addNewline().addBlockquote(Format.createMarkdown().addText(reply.quote));
		appendMiddlewareBlocks(md, reply.blocks);
		appendMiddlewareAdvice(md, reply.advice);
		const actions = reply.buttons.filter((button) => button.command !== returnHome.command);
		if (locked) actions.push({
			label: "查看境界",
			command: "/我的境界"
		});
		else actions.push({
			label: "重试",
			command: current
		});
		await message.send(FormatGui({
			...frame,
			content: md,
			footer: [[...new Map(actions.map((button) => [button.command, button])).values()], [returnHome]]
		}));
	};
	try {
		const loaded = await runRobotBusiness(e, "guild.home", {}, parseGuildHome, next, adviceRenderer(renderFailure), void 0, async (error) => {
			const reason = getCommandBusinessErrorMessage(error);
			if (reason === void 0) return false;
			await renderFailure({
				title: frame.title,
				heading: "",
				text: reason,
				buttons: [],
				advice: []
			});
			return true;
		});
		if (loaded.handled) return;
		const data = loaded.data;
		if (!data.hasGuild) {
			await message.send(buildBubble({
				...frame,
				sections: [{ lines: ["状态：尚未加入宗门。", data.access.canCreateOrApplyGuild ? "说明：选择宗门并提交入宗申请，等待宗门审核。" : "说明：宗门功能尚未达到开放条件，可查看境界。"] }],
				footer: [[
					directory,
					{
						label: "我的申请",
						command: "/我的申请"
					},
					...data.access.canCreateGuild ? [{
						label: "创建宗门",
						command: "/创建宗门"
					}] : []
				], [...data.access.canCreateOrApplyGuild ? [] : [{
					label: "查看境界",
					command: "/我的境界"
				}], returnHome]]
			}));
			return;
		}
		if (!data.membership || !data.guild) {
			await renderFailure({
				title: frame.title,
				heading: "",
				text: "获取宗门信息失败",
				buttons: [],
				advice: []
			});
			return;
		}
		const page = buildGuildHomePage(data, match?.[1]);
		await checkEncounterAfterPanel(e, "guild", message, message.send(FormatGui({
			...frame,
			...page
		})));
	} catch {
		await renderFailure({
			title: frame.title,
			heading: "",
			text: "获取宗门信息失败，请稍后重试",
			buttons: [],
			advice: []
		});
	}
});

//#endregion
export { res_default as default };