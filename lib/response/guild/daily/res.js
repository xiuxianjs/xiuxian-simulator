import { parseRobotGuildDaily } from "../../../api/bot/guild-daily-robot-query.js";
import { selects } from "../../config.js";
import { routinePage, runRoutine } from "../routineView.js";
import { onResponse } from "alemonjs";

//#region src/response/guild/daily/res.ts
const commands = {
	checkin: "",
	mining: "/宗门采矿",
	exchange: "",
	worship: "/祭祀祖师",
	storyline: "/宗门主线"
};
var res_default = onResponse(selects, (e) => runRoutine(e, "guild.daily", {}, parseRobotGuildDaily, false, ({ data }) => {
	const miningAction = data.dailyTasks.find((task) => task.key === "mining" && task.actionAvailable)?.actionLabel;
	const canSignToday = data.dailyTasks.some((task) => task.key === "checkin" && task.actionAvailable);
	return routinePage(false, {
		...data,
		canSignToday,
		canCollectMining: miningAction === "领取"
	}, `今日活跃度：${data.dailyActivity}/${data.dailyActivityMax}`, {
		title: "今日任务",
		lines: data.dailyTasks.map((task) => task.line),
		lineActions: data.dailyTasks.map((task) => {
			const command = commands[task.key];
			return task.actionAvailable && command && (task.key !== "mining" || !["领取", "查看采矿"].includes(task.actionLabel)) ? [{
				label: task.actionLabel,
				command
			}] : [];
		})
	});
}));

//#endregion
export { res_default as default };