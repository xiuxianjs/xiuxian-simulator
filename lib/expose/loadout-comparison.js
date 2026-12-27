import { requestBackend } from "../api/bot/client.js";
import { authorizedEvent, currentPlayer } from "./access.js";
import { object, text } from "./schema.js";
import { comparisonFacts } from "../agent-play/loadout-comparison.js";
import { Expose, ExposeError } from "alemonjs";

//#region src/expose/loadout-comparison.ts
const compareLoadouts = Expose.action({
	description: "只在明确请求配装推演时，比较当前配装与本人稻草人试战配装，返回同种子镜像战绩、成本边界和建议。",
	effect: "read",
	inputSchema: object({ comparison: {
		type: "string",
		enum: ["配装"]
	} }, ["comparison"]),
	outputSchema: object({
		对照条件: text,
		推演结果: text,
		成本: text,
		建议: text
	}),
	async handler(_, context) {
		const event = authorizedEvent(context);
		const input = event.MessageText?.trim() ?? "";
		if (event.name !== "private.message.create" || !event.IsPrivate || event.IsBot || !/(推演|模拟|对比|比较)/u.test(input) || !/配装/u.test(input) || /(?:不|别|禁止|无需).{0,6}(?:推演|模拟|对比|比较|读取|查|配装)/u.test(input)) throw new ExposeError("FORBIDDEN", "仅应本人私聊的明确配装推演请求读取");
		const { bid, uid, request } = await currentPlayer(context);
		return comparisonFacts(await requestBackend(bid, "get_players_id_scarecrow_comparison", {
			path: { id: uid },
			...request
		}));
	}
});

//#endregion
export { compareLoadouts };