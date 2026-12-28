import { QUANTITY_MARK } from "../../presentation/tokens.js";
import { FormatGui } from "../../../utils/messageHelper.js";
import "../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { parseRobotActivityPoints } from "../../../api/bot/activity-points-robot.js";
import { routine } from "../../taskPanel/routine.js";
import { Format, onResponse, useEvent } from "alemonjs";

//#region src/response/activityPoints/weekly/res.ts
/**
* 周常活跃指令响应
* 查看周常活跃任务列表、进度和奖励
*/
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const bid = e?.UserId;
	const isPrivate = e.isPrivate ?? false;
	const [, next] = useEvent();
	const renderFailure = async (text) => {
		const content = Format.createMarkdown().addText(text);
		await message.send(FormatGui({
			isPrivate,
			bid,
			title: "周常活跃",
			content,
			footer: [{
				label: "重新查看",
				command: "/周常活跃"
			}, {
				label: "返回更多",
				command: "/更多"
			}]
		}));
	};
	try {
		const loaded = await runRobotBusiness(e, "activity-points.weekly", {}, (value) => parseRobotActivityPoints(value, "weekly"), next, (reply) => renderFailure(reply.text));
		if (loaded.handled) return;
		const contentMd = Format.createMarkdown();
		const { currentPoints, tasks, rewards, taskRewardsCanClaim } = loaded.data;
		const claimable = rewards.filter((r) => r.canClaim || r.treasureMapClaimable);
		if (loaded.data.treasureMapsUnavailableReason) contentMd.addText(loaded.data.treasureMapsUnavailableReason).addNewline();
		contentMd.addText(`当前活跃度：${currentPoints}`);
		contentMd.addNewline();
		contentMd.addNewline();
		if (tasks.length === 0) {
			contentMd.addText("暂无周常任务配置。");
			contentMd.addNewline();
		} else for (const task of tasks) {
			const status = task.completed ? "◆" : "◇";
			const progress = `${task.currentValue}/${task.targetValue}`;
			contentMd.addText(`${status} ${task.name}（${progress}）+${task.activityPoints}活跃`);
			contentMd.addNewline();
		}
		if (rewards.length > 0) {
			contentMd.addNewline();
			contentMd.addText("── 活跃度奖励 ──");
			contentMd.addNewline();
			for (const points of [...new Set(rewards.map((reward) => reward.requiredPoints))]) {
				const rows = rewards.filter((reward) => reward.requiredPoints === points);
				const reward = rows[0];
				const backfill = rows.some((row) => row.treasureMapClaimable);
				const canClaim = rows.some((row) => row.canClaim);
				const status = reward.claimed && backfill ? "【可补领藏宝图】" : backfill || canClaim ? "🎁" : reward.claimed ? "【已领取】" : "【未达标】";
				const maps = Math.max(0, ...rows.map((row) => row.treasureMapQuantity));
				const rewardNames = rows.map((row) => `${row.name} ${"×"}${row.quantity}`);
				if (maps) rewardNames.push(`藏宝图 ${"×"}${maps}`);
				contentMd.addText(`${status} ${points}点：${rewardNames.join("、")}`);
				contentMd.addNewline();
			}
		}
		message.send(FormatGui({
			isPrivate,
			bid,
			title: "周常活跃",
			header: [{
				label: "日常活跃",
				command: "/日常活跃",
				autoEnter: false
			}, {
				label: "周常活跃",
				selected: true,
				command: "/周常活跃",
				autoEnter: false
			}],
			content: contentMd,
			footer: [
				...claimable.length > 0 || taskRewardsCanClaim ? [{
					label: "一键领取",
					command: "/一键领取周常活跃奖励",
					autoEnter: false
				}, {
					...routine,
					autoEnter: false
				}] : [],
				{
					label: "今日待办",
					command: "/任务面板 待办",
					autoEnter: false
				},
				{
					label: "更多",
					command: "/更多",
					autoEnter: false
				}
			]
		}));
	} catch {
		await renderFailure("查看周常活跃失败，请稍后再试。");
	}
});

//#endregion
export { res_default as default };