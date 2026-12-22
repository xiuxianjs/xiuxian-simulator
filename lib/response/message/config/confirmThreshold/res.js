import { buildBubble } from "../../../presentation/bubble.js";
import "../../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../../utils/useMessage.js";
import { selects } from "../../../config.js";
import App from "../../../../response-apps/message/settings/app.js";
import App$1 from "../../../../response-apps/message/config/update/app.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/message/config/confirmThreshold/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const bid = e?.UserId;
	const [, next] = useEvent();
	const isPrivate = e.isPrivate ?? false;
	const text = (e.MessageText ?? "").trim();
	const isCrystal = /灵晶确认/.test(text);
	const isDao = /道晶确认/.test(text);
	if (!isCrystal && !isDao) return;
	const currencyLabel = isCrystal ? "灵晶" : "道晶";
	const actionType = isCrystal ? "CONFIRM_SPIRIT_CRYSTAL" : "CONFIRM_DAO_CRYSTAL";
	const title = "我的设置";
	const renderThresholdText = (threshold) => `${currencyLabel}购买确认阈值已设置为：${threshold > 0 ? `≥${threshold} 触发确认` : "已关闭"}`;
	const directMatch = text.match(/(\d+)\s*$/);
	if (directMatch) {
		const threshold = Number(directMatch[1]);
		const result = await App$1({
			event: e,
			next,
			action: {
				type: actionType,
				threshold
			}
		});
		if (!result) return;
		if (result.code !== "OK" || result.data.type !== actionType) {
			message.send(buildBubble({
				isPrivate,
				bid,
				title,
				status: "fail",
				sections: [{ lines: ["设置配置失败"] }]
			}));
			return;
		}
		message.send(buildBubble({
			isPrivate,
			bid,
			title,
			status: "done",
			sections: [{ lines: [renderThresholdText(result.data.threshold)] }]
		}));
		return;
	}
	const settingsResult = await App({
		event: e,
		next
	});
	if (!settingsResult) return;
	if (settingsResult.code !== "OK") {
		message.send(buildBubble({
			isPrivate,
			bid,
			title,
			status: "fail",
			sections: [{ lines: ["读取配置失败"] }]
		}));
		return;
	}
	const current = isCrystal ? settingsResult.data.confirmSpiritCrystal : settingsResult.data.confirmDaoCrystal;
	const cmdName = isCrystal ? "配置灵晶确认" : "配置道晶确认";
	const presetFooter = [
		{
			label: "关闭",
			command: `/${cmdName} 0`
		},
		{
			label: "10000",
			command: `/${cmdName} 10000`
		},
		{
			label: "100000",
			command: `/${cmdName} 100000`
		}
	];
	message.send(buildBubble({
		isPrivate,
		bid,
		title,
		sections: [{ lines: [`当前${currencyLabel}确认阈值：${current > 0 ? current : "已关闭"}`, `请发送：/${cmdName} 金额（0=关闭确认）`] }],
		footer: presetFooter
	}));
});

//#endregion
export { res_default as default };