import { buildBubble } from "../../presentation/bubble.js";
import "../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { parseBackendTeamBattleRecords } from "../../../api/bot/queries.js";
import { PAGE_SIZE } from "../../../constants/common.js";
import "../../../constants/index.js";
import { selects } from "../../config.js";
import { originSuffix } from "../../detailOrigin.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { battleQueryView, battleRecordLines } from "../battleView.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/team/battleRecords/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [, next] = useEvent();
	const match = (e.MessageText ?? "").match(/^(!|！|\/|#|＃)?队伍战斗记录(?:\s+(\d+))?$/);
	const page = Number(match?.[2] ?? 1);
	const view = battleQueryView(e, "teams.battle-records", `/队伍战斗记录 ${Number.isSafeInteger(page) && page > 0 ? page : 1}`);
	try {
		const loaded = await runRobotBusiness(e, "teams.battle-records", {
			page,
			pageSize: 5
		}, parseBackendTeamBattleRecords, next, view.render, void 0, view.handleError);
		if (loaded.handled) return;
		const data = loaded.data;
		if (!data.records.length) {
			await view.renderReason(data.total > 0 ? "本页暂无队伍战斗记录" : "暂无队伍战斗记录");
			return;
		}
		if (data.currentPage !== page || data.currentPage < 1 || data.currentPage > data.totalPages || data.total < data.records.length) throw new Error("队伍战斗列表分页不一致");
		await message.send(buildBubble({
			...view.frame,
			sections: [{ lines: ["状态：以下为本人带队或参与的历史战斗。"] }, ...data.records.map((record) => ({
				title: record.targetLabel,
				id: record.id,
				lines: battleRecordLines(record),
				actions: [{
					label: "查看详情",
					command: `/队伍战斗详情 ${record.id}${originSuffix(page)}`
				}]
			}))],
			nav: {
				current: data.currentPage,
				total: data.totalPages,
				count: data.total,
				command: "/队伍战斗记录 {page}"
			},
			footer: [view.backs]
		}));
	} catch {
		await view.failure();
	}
});

//#endregion
export { res_default as default };