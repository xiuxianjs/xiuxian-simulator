import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { parseRobotGuildApply } from "../../../api/bot/guild-membership-robot-query.js";
import { guildApplicationView, guildDirectory, guildHome, ownApplications } from "../applicationView.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/guild/joinGuild/res.ts
var res_default = onResponse(selects, async (e) => {
	const [, next] = useEvent();
	const match = (e.MessageText ?? "").match(/^[!！/#＃]?加入宗门\s*(\d+)?$/);
	const guildId = match?.[1] ? parseInt(match[1], 10) : null;
	const view = guildApplicationView(e, "guild.apply", "申请入宗", guildId !== null, [ownApplications, guildDirectory]);
	try {
		const loaded = await runRobotBusiness(e, "guild.apply", { guildId }, parseRobotGuildApply, next, view.render, void 0, view.handleError);
		if (loaded.handled) return;
		if (loaded.data.outcome === "usage") {
			await view.send([{ lines: [
				"状态：请选择申请宗门。",
				"请指定要加入的宗门ID。",
				"用法：/加入宗门 宗门编号"
			] }], [[guildDirectory], [guildHome]]);
			return;
		}
		const d = loaded.data.data;
		await view.send([{
			title: d.guildName,
			id: d.guildId,
			lines: [
				"状态：申请已提交，待审核。",
				"申请编号：" + d.applicationId,
				"等级：" + d.levelName,
				"成员人数：" + d.memberCount + "人",
				d.message
			]
		}]);
	} catch {
		await view.pending();
	}
});

//#endregion
export { res_default as default };