import { buildBubble } from "../../../presentation/bubble.js";
import "../../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../../utils/useMessage.js";
import { selects } from "../../../config.js";
import { runRobotBusiness } from "../../../robotBusiness.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/message/config/teamInviteEnabled/res.ts
/**
* 配置接受队伍邀请
* 指令：配置接受队伍邀请 [开启|关闭]
*/
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const bid = e?.UserId;
	const [, next] = useEvent();
	const isPrivate = e.isPrivate ?? false;
	const requestedEnabled = (e.MessageText ?? "").match(/^(!|！|\/|#|＃)?配置接受队伍邀请\s+(开启|关闭)$/)?.[2] === "开启";
	const loaded = await runRobotBusiness(e, "settings.team-invites", { value: requestedEnabled }, (value) => {
		if (!value || typeof value !== "object" || !("teamInviteEnabled" in value) || typeof value.teamInviteEnabled !== "boolean") throw new Error("设置响应不完整");
		return value;
	}, next);
	if (loaded.handled) return;
	const enabled = loaded.data.teamInviteEnabled;
	message.send(buildBubble({
		isPrivate,
		bid,
		title: "接受队伍邀请",
		status: "done",
		sections: [{ lines: [`接受队伍邀请已${enabled ? "开启" : "关闭"}`, enabled ? "其他玩家可以向你发送队伍邀请。" : "其他玩家无法向你发送队伍邀请。"] }]
	}));
});

//#endregion
export { res_default as default };