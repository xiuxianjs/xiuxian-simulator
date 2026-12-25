import { internalCommandText } from "../../utils/commandPrefix.js";
import { buildBubble } from "../presentation/bubble.js";
import "../presentation/index.js";
import { parseFateCommand } from "../../utils/fateCommand.js";
import { useMessage as useMessage$1 } from "../../utils/useMessage.js";
import { parseFateReply } from "../../api/bot/fate.js";
import { selects } from "../config.js";
import { runRobotBusiness } from "../robotBusiness.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/fate/res.ts
function adviceSections(advice = []) {
	return advice.map((tip) => ({
		lines: [tip.description],
		actions: [{
			label: tip.command.replace(/^\//, ""),
			command: tip.command
		}]
	}));
}
function replySections(reply) {
	const sections = [];
	const blocks = reply.blocks ?? [];
	const push = (lines, actions) => {
		if (lines.length || actions?.length) sections.push({
			lines,
			actions: actions?.length ? actions : void 0
		});
	};
	if (reply.heading) push([reply.heading]);
	if (reply.quote) push(reply.quote.split("\n"));
	const blocksText = blocks.map((block) => block.text).join("");
	const plainBlocksText = blocks.filter((block) => !block.quoted).map((block) => block.text).join("");
	if (!blocks.length || blocksText !== reply.text && plainBlocksText !== reply.text) push(reply.text.split("\n"));
	for (const block of blocks) if (block.quoted && block.rows?.length) for (const row of block.rows) push([row.text], row.inlineButtons);
	else push(block.text.split("\n"), block.inlineButtons);
	sections.push(...adviceSections(reply.advice));
	if (!sections.length) push(reply.text.split("\n"));
	return sections;
}
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [, next] = useEvent();
	const command = internalCommandText(e.MessageText ?? "").trim();
	if (!/^\/?改命(?:\s|$)/u.test(command)) return next();
	const args = parseFateCommand(command.startsWith("/") ? command : "/" + command);
	const back = [{
		label: "返回灵根",
		command: "/灵根"
	}, {
		label: "返回天赋",
		command: "/天赋"
	}];
	const isPrivate = e.isPrivate ?? false;
	const bid = e?.UserId;
	if (!args) {
		await message.send(buildBubble({
			isPrivate,
			bid,
			title: "改命",
			sections: [{ lines: ["请从灵根或天赋面板查看当前结果。"] }],
			footer: back
		}));
		return;
	}
	try {
		const result = await runRobotBusiness(e, "fate.command", args, parseFateReply, next);
		if (!result.handled) {
			const reply = result.data;
			await message.send(buildBubble({
				isPrivate,
				bid,
				title: reply.title || "改命",
				sections: replySections(reply),
				nav: reply.nav,
				footer: reply.buttons.length ? reply.buttons : void 0
			}));
		}
	} catch {
		await message.send(buildBubble({
			isPrivate,
			bid,
			title: "改命结果待核对",
			status: "fail",
			sections: [{ lines: ["请返回面板查看待选结果，或重试原按钮核对回执。"] }],
			footer: back
		}));
	}
});

//#endregion
export { res_default as default };