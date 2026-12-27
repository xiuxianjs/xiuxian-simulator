import { parseGuildRedPacketSettlement } from "../../../api/bot/guild-red-packet-mutations.js";
import { selects } from "../../config.js";
import { home, list, runPacket } from "../redPacketView.js";
import { onResponse } from "alemonjs";

//#region src/response/guild/claimRedPacket/res.ts
var res_default = onResponse(selects, (e) => {
	const match = (e.MessageText ?? "").match(/^[!！/#＃]?领红包\s+(\d+)\s*$/);
	const parsed = Number(match?.[1] ?? 0);
	return runPacket(e, "guild.red-packet-claim", { packetId: Number.isFinite(parsed) ? parsed : null }, (value) => parseGuildRedPacketSettlement(value, "领取"), (receipt) => ({
		title: "领红包",
		sections: [{
			title: "红包",
			id: receipt.packetId,
			lines: ["状态：领取成功", receipt.message]
		}],
		footer: [list, home]
	}));
});

//#endregion
export { res_default as default };