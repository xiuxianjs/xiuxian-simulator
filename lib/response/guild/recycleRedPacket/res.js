import { parseGuildRedPacketSettlement } from "../../../api/bot/guild-red-packet-mutations.js";
import { selects } from "../../config.js";
import { home, mine, runPacket } from "../redPacketView.js";
import { onResponse } from "alemonjs";

//#region src/response/guild/recycleRedPacket/res.ts
var res_default = onResponse(selects, (e) => {
	const match = (e.MessageText ?? "").match(/^[!！/#＃]?回收红包\s+(\d+)\s*$/);
	const parsed = Number(match?.[1] ?? 0);
	return runPacket(e, "guild.red-packet-recycle", { packetId: Number.isFinite(parsed) ? parsed : null }, (value) => parseGuildRedPacketSettlement(value, "回收"), (receipt) => ({
		title: "回收红包",
		sections: [{
			title: "红包",
			id: receipt.packetId,
			lines: ["状态：回收成功", receipt.message]
		}],
		footer: [mine, home]
	}));
});

//#endregion
export { res_default as default };