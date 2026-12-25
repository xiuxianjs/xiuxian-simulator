import { requestBackend } from "../api/bot/client.js";
import { authorizedEvent, currentPlayer } from "./access.js";
import { object, text } from "./schema.js";
import { forecastFacts } from "../agent-play/meditation-forecast.js";
import { Expose, ExposeError } from "alemonjs";

//#region src/expose/meditation-forecast.ts
const compareForecast = Expose.action({
	description: "本人明确要求打坐推演时，对照七天与三十天每日和连续打坐的零消费收益、时间与风险。",
	effect: "read",
	inputSchema: object({ comparison: {
		type: "string",
		enum: ["打坐"]
	} }, ["comparison"]),
	outputSchema: object({
		条件: text,
		七天: text,
		三十天: text,
		风险: text
	}),
	async handler(_, context) {
		const event = authorizedEvent(context);
		const input = event.MessageText?.trim() ?? "";
		if (event.name !== "private.message.create" || !event.IsPrivate || event.IsBot || !/(推演|模拟|对比|比较)/u.test(input) || !/打坐/u.test(input) || /(?:不|别|禁止|无需).{0,6}(?:推演|模拟|对比|比较|读取|查|打坐)/u.test(input)) throw new ExposeError("FORBIDDEN", "仅应本人私聊的明确打坐推演请求读取");
		const { bid, uid, request } = await currentPlayer(context);
		return forecastFacts(await requestBackend(bid, "get_players_id_meditation_forecast", {
			path: { id: uid },
			...request
		}));
	}
});

//#endregion
export { compareForecast };