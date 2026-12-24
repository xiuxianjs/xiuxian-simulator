import { buildBubble } from "../../presentation/bubble.js";
import "../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { parseGreenBottleCapacity } from "../../../api/bot/green-bottle-storage-capacity.js";
import { parseGreenBottleStore } from "../../../api/bot/green-bottle-store.js";
import { selects } from "../../config.js";
import { loadFinalBusiness } from "../../finalBusiness.js";
import { parseStoreParams } from "../../../response-apps/greenBottle/store/app.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/greenBottle/store/res.ts
/**
* 小绿瓶存储指令
* 指令格式：/小绿瓶存储 <数量>
* 将溢出修为按服务端成本转换为小绿瓶
*/
var res_default = onResponse(selects, async (e) => {
	const [, next] = useEvent();
	const [message] = useMessage$1();
	const bid = e?.UserId;
	const isPrivate = e.isPrivate ?? false;
	const msgText = parseStoreParams(e.MessageText || "");
	if (!msgText) {
		const business = await loadFinalBusiness(e, next, "green-bottle.capacity", {}, parseGreenBottleCapacity);
		if (business.handled) return;
		const capacity = await business.load();
		const maxAvailable = capacity.maxAvailable;
		message.send(buildBubble({
			isPrivate,
			bid,
			title: "小绿瓶存储",
			sections: [{ lines: [
				"说明：当境界达到版本上限且修为溢出时，可将多余修为存入小绿瓶(特殊币种)",
				`每 ${capacity.experienceCost} 修为 = 1 瓶小绿瓶`,
				...maxAvailable > 0 ? [`当前可存储：${maxAvailable} 瓶`] : []
			] }],
			footer: [
				{
					label: "存 1 瓶",
					command: "/小绿瓶存储 1"
				},
				{
					label: "存 10 瓶",
					command: "/小绿瓶存储 10"
				},
				{
					label: `全部存储(${maxAvailable})`,
					command: `/小绿瓶存储 ${maxAvailable || 9999}`
				}
			]
		}));
		return;
	}
	const parsed = parseInt(msgText, 10);
	if (isNaN(parsed) || parsed < 1) {
		const business = await loadFinalBusiness(e, next, "green-bottle.capacity", {}, parseGreenBottleCapacity);
		if (business.handled) return;
		const capacity = await business.load();
		message.send(buildBubble({
			isPrivate,
			bid,
			title: "小绿瓶存储",
			status: "fail",
			sections: [{ lines: ["数量必须为正整数", `每 ${capacity.experienceCost} 修为可转换 1 瓶小绿瓶`] }],
			footer: [{
				label: "小绿瓶存储",
				command: "/小绿瓶存储"
			}]
		}));
		return;
	}
	const business = await loadFinalBusiness(e, next, "green-bottle.store", { count: parsed }, parseGreenBottleStore);
	if (business.handled) return;
	const result = await business.load();
	if (result.success) {
		message.send(buildBubble({
			isPrivate,
			bid,
			title: "小绿瓶存储",
			status: "done",
			sections: [{ lines: [
				"存储成功",
				`获得小绿瓶：${result.converted} 瓶`,
				...result.converted < parsed ? [`（溢出修为最多可转 ${result.converted} 瓶）`] : [],
				`当前小绿瓶：${result.totalBottles} 瓶`,
				`剩余修为：${result.remainingExp}`
			] }],
			footer: [{
				label: "继续存储",
				command: "/小绿瓶存储"
			}, {
				label: "我的信息",
				command: "/我"
			}]
		}));
		return;
	}
	message.send(buildBubble({
		isPrivate,
		bid,
		title: "小绿瓶存储",
		status: "fail",
		sections: [{ lines: [result.message] }],
		footer: [{
			label: "小绿瓶存储",
			command: "/小绿瓶存储"
		}]
	}));
});

//#endregion
export { res_default as default };