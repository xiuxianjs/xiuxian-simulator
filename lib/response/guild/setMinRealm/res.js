import { parseRobotGuildSetting } from "../../../api/bot/guild-settings-robot-query.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { backToGuild } from "../memberView.js";
import { guildContentView, guildDetails } from "../contentView.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/guild/setMinRealm/res.ts
const edit = {
	label: "填写境界",
	command: "/设置申请宗门最低境界 ",
	autoEnter: false
};
var res_default = onResponse(selects, async (e) => {
	const [, next] = useEvent();
	const match = (e.MessageText?.trim() ?? "").match(/^[!！/#＃]?设置申请宗门最低境界\s+(.+)$/);
	const searchTerm = match ? match[1].trim() : null;
	const view = guildContentView(e, "guild.min-realm", "入宗境界设置", searchTerm !== null, [guildDetails], edit);
	try {
		const loaded = await runRobotBusiness(e, "guild.min-realm", { searchTerm }, (value) => parseRobotGuildSetting(value, "min-realm"), next, view.render, void 0, view.handleError);
		if (loaded.handled) return;
		if (loaded.data.outcome === "usage") {
			await view.send([{ lines: [
				"状态：请选择入宗最低境界。",
				"权限：宗主或有授权的代理宗主。",
				"使用方法：设置申请宗门最低境界 境界名称",
				"例如：设置申请宗门最低境界 金丹期",
				"取消限制：设置申请宗门最低境界 无"
			] }], [[edit, {
				label: "填写无（取消限制）",
				command: "/设置申请宗门最低境界 无",
				autoEnter: false
			}], [backToGuild]]);
			return;
		}
		const d = loaded.data.receipt;
		await view.send([{ lines: [
			"状态：设置成功。",
			..."minRealmId" in d ? ["入宗要求：" + (d.minRealmId === null ? "无额外境界限制" : d.realmName ?? "以实际宗门资料为准")] : [],
			loaded.data.message
		] }]);
	} catch {
		await view.pending();
	}
});

//#endregion
export { res_default as default };