import { parseRobotGuildRoleAppoint } from "../../../api/bot/guild-role-action-robot-query.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { guildMemberView, guildMembers, roleOptions } from "../memberView.js";
import { onResponse, useEvent, useMention } from "alemonjs";

//#region src/response/guild/appointRole/res.ts
var res_default = onResponse(selects, async (e) => {
	const [mention] = useMention();
	const [, next] = useEvent();
	const match = (e.MessageText?.trim() ?? "").match(/^[!！/#＃]?设置身份为\s+(.+?)\s+(.+)$/);
	const [, roleName, targetArg] = match ?? [
		null,
		null,
		null
	];
	const view = guildMemberView(e, "guild.role-appoint", "任命宗门职位", Boolean(match), [roleOptions, guildMembers]);
	try {
		const mentioned = await mention.findOne();
		const targetBid = mentioned?.count && mentioned.data?.UserId ? mentioned.data.UserId : void 0;
		const parsedTargetUid = targetArg && /^\d+$/.test(targetArg.trim()) ? parseInt(targetArg.trim(), 10) : null;
		const loaded = await runRobotBusiness(e, "guild.role-appoint", {
			roleName: match ? roleName : null,
			targetUid: match ? parsedTargetUid : null,
			targetBid: match ? targetBid : void 0
		}, parseRobotGuildRoleAppoint, next, view.render, void 0, view.handleError);
		if (loaded.handled) return;
		const result = loaded.data;
		if (result.outcome === "usage") {
			await view.send([{ lines: [
				"状态：请选择成员与职位。",
				"使用方法：设置身份为 职位名 <UID|@目标>",
				"可用职位：" + result.roleList,
				"说明：须具有任命权限，任命时会检查职位上限。"
			] }]);
			return;
		}
		await view.send([{
			title: result.receipt.targetName ?? "宗门成员",
			id: result.receipt.targetUserId,
			lines: [
				"状态：任命成功。",
				"宗门：" + result.receipt.guildName + " #" + result.receipt.guildId,
				...result.receipt.roleName ? ["新职位：" + result.receipt.roleName] : [],
				result.message
			]
		}]);
	} catch {
		await view.pending();
	}
});

//#endregion
export { res_default as default };