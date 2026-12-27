import { buildBubble } from "../../presentation/bubble.js";
import "../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { decodeRefine, refineBubble, refineCommand } from "./view.js";
import { logger, onResponse, useEvent } from "alemonjs";

//#region src/response/equipment/refine/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [, next] = useEvent();
	const send = (input) => message.send(buildBubble({
		...input,
		bid: e.UserId,
		isPrivate: e.isPrivate ?? false
	}));
	const req = refineCommand(e.MessageText);
	const back = {
		label: "返回装备精炼",
		command: "/精炼装备"
	};
	if (!req) {
		await send({
			title: "装备精炼 · 用法",
			sections: [{ lines: [
				"选择装备：/精炼装备 8127",
				"指定次数：/精炼装备 8127 10",
				"升至下一品质：/精炼装备 8127 晋升",
				"提示：使用背包中的装备编号"
			] }],
			footer: [back]
		});
		return;
	}
	try {
		const result = await runRobotBusiness(e, "equipment.refine", req, decodeRefine, next);
		if (!result.handled) await send(refineBubble(result.data, req.mode === "rates" && typeof req.id === "number" ? req.id : void 0));
	} catch (error) {
		logger.error("装备精炼请求未确认", error);
		await send({
			title: "装备精炼 · 未完成",
			status: "warn",
			sections: [{ lines: [req.reference ? "状态：结果未确认，请核对原回执" : "状态：暂时无法查看精炼预览"] }],
			footer: [...req.reference ? [{
				label: "核对结果",
				command: "/查询精炼回执 " + req.reference
			}] : [], back]
		});
	}
});

//#endregion
export { res_default as default };