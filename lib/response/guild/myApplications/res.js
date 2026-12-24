import { parseGuildApplications } from "../../../api/bot/guild-application-queries.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { guildApplicationView, guildDirectory, guildHome } from "../applicationView.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/guild/myApplications/res.ts
var res_default = onResponse(selects, async (e) => {
	const [, next] = useEvent();
	const view = guildApplicationView(e, "guild.my-applications", "我的申请", false, [{
		label: "刷新申请",
		command: "/我的申请"
	}, guildDirectory]);
	try {
		const loaded = await runRobotBusiness(e, "guild.my-applications", {}, parseGuildApplications, next, view.render, void 0, view.handleError);
		if (loaded.handled) return;
		const data = loaded.data;
		if (data.hasGuild) {
			await view.send([{ lines: [
				"状态：已加入宗门。",
				"宗门：" + data.guildNameText,
				"说明：已具有宗门成员身份。"
			] }], [[guildHome]]);
			return;
		}
		const rows = data.applications;
		await view.send([{
			plain: true,
			lines: [rows.length ? "状态：待审核 " + rows.length + " 条。" : "状态：暂无待审核申请。", ...rows.length ? [] : ["说明：可查看宗门列表并申请加入。"]]
		}, ...rows.map((app) => ({
			title: app.guildNameText,
			id: app.guildId,
			lines: [
				"状态：" + app.statusText,
				"申请编号：" + app.id,
				"申请时间：" + app.createdDateText
			],
			actions: app.canCancel ? [{
				label: "取消申请",
				command: "/取消宗门申请 " + app.id
			}] : []
		}))]);
	} catch {
		await view.pending();
	}
});

//#endregion
export { res_default as default };