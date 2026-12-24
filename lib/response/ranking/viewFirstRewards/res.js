import { FormatGui } from "../../../utils/messageHelper.js";
import { buildBubble } from "../../presentation/bubble.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { parseRobotFirstRewards } from "../../../api/bot/ranking-robot-query.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { sendFifthLayerLockedPage } from "../../access/fifthLayerView.js";
import "../../access/fifthLayer.js";
import { Format, onResponse, useEvent } from "alemonjs";

//#region src/response/ranking/viewFirstRewards/res.ts
/**
* 首通排名奖励
*/
const response = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [, next] = useEvent();
	const bid = e?.UserId;
	const isPrivate = e.isPrivate ?? false;
	try {
		const loaded = await runRobotBusiness(e, "ranking.first-rewards", {}, parseRobotFirstRewards, next);
		if (loaded.handled) return;
		const result = loaded.data;
		if (result.code === "LOCKED") {
			sendFifthLayerLockedPage({
				bid,
				isPrivate,
				message,
				title: "首通排名奖励",
				realmName: result.realmName
			});
			return;
		}
		if (result.code === "INVALID_USER") {
			const md = Format.createMarkdown();
			md.addText("你还未踏入修仙之路");
			message.send(FormatGui({
				isPrivate,
				bid,
				title: "",
				content: md
			}));
			return;
		}
		if (result.code === "TOWER_CLOSED") {
			const md = Format.createMarkdown();
			md.addText(result.message);
			message.send(FormatGui({
				isPrivate,
				bid,
				title: "",
				content: md
			}));
			return;
		}
		const sections = [];
		const rankingLine = result.data.userRank > result.data.maxRank ? "当前排名：未上榜" : `当前排名：第 ${result.data.userRank} 名`;
		sections.push({
			title: "首通排名奖励",
			lines: [rankingLine]
		});
		for (const reward of result.data.rewards) {
			const lines = [`【第 ${reward.ranking} 名】`];
			let actions;
			if (reward.state === "CLAIMABLE") actions = [{
				label: "可领取",
				command: `/领取首通奖励 ${reward.ranking}`
			}];
			else if (reward.state === "CLAIMED") lines.push("✅ 已领取");
			else if (reward.state === "REACHABLE") lines.push("🎁 可领取");
			else lines.push("未达成");
			if (reward.description) lines.push(reward.description);
			sections.push({
				lines,
				actions
			});
		}
		sections.push({ lines: ["💡首次达到对应排名即可领取"] });
		const footer = [];
		if (result.data.hasClaimableReward) footer.push({
			label: "全部领取",
			command: "/领取首通奖励 全部"
		});
		footer.push({
			label: "月度奖励",
			command: "/月度排名奖励"
		});
		footer.push({
			label: "通天塔",
			command: "/通天塔"
		});
		message.send(buildBubble({
			isPrivate,
			bid,
			title: "",
			sections,
			footer
		}));
	} catch {
		const md = Format.createMarkdown();
		md.addText("首通排名奖励失败，请稍后再试或联系运营。");
		message.send(FormatGui({
			isPrivate,
			bid,
			title: "",
			content: md
		}));
	}
});

//#endregion
export { response as default };