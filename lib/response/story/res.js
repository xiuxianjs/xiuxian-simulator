import { FormatGui } from "../../utils/messageHelper.js";
import { buildBubble } from "../presentation/bubble.js";
import "../presentation/index.js";
import { useMessage as useMessage$1 } from "../../utils/useMessage.js";
import { parseBackendStory } from "../../api/bot/queries.js";
import { selects } from "../config.js";
import { runRobotBusiness } from "../robotBusiness.js";
import { Format, logger, onResponse, useEvent } from "alemonjs";

//#region src/response/story/res.ts
/**
* 我的故事指令处理器
* 指令：/我的故事
* 展示玩家数据统计与故事化诠释
*/
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const bid = e?.UserId;
	const isPrivate = e.isPrivate ?? false;
	const [, next] = useEvent();
	const sendFailure = (text) => message.send(FormatGui({
		isPrivate,
		bid,
		title: "我的故事",
		content: Format.createMarkdown().addText(text)
	}));
	try {
		const loaded = await runRobotBusiness(e, "personal-history.story", {}, parseBackendStory, next, async (reply) => {
			await sendFailure(reply.text);
		});
		if (loaded.handled) return;
		const { items, name, canShowMemoryButton } = loaded.data;
		const sections = [{ lines: [`${name}，这是你的故事。`] }];
		for (const item of items) sections.push({
			title: item.label,
			lines: [item.value, item.flavor]
		});
		message.send(buildBubble({
			isPrivate,
			bid,
			title: "我的故事",
			sections,
			footer: canShowMemoryButton ? [{
				label: "我的回忆",
				command: "/我的回忆"
			}] : void 0
		}));
	} catch (error) {
		logger.error("我的故事加载失败:", error);
		await sendFailure("故事加载失败，请稍后再试");
	}
});

//#endregion
export { res_default as default };