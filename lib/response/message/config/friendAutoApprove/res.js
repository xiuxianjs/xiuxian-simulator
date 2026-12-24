import { buildBubble } from "../../../presentation/bubble.js";
import "../../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../../utils/useMessage.js";
import { selects } from "../../../config.js";
import { runRobotBusiness } from "../../../robotBusiness.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/message/config/friendAutoApprove/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const bid = e?.UserId;
	const [, next] = useEvent();
	const isPrivate = e.isPrivate ?? false;
	const enabled = (e.MessageText ?? "").match(/^(!|！|\/|#|＃)?配置好友自动审批进队\s+(开启|关闭)$/)?.[2] === "开启";
	const loaded = await runRobotBusiness(e, "settings.friend-team-approval", { value: enabled }, (value) => {
		if (!value || typeof value !== "object" || !("autoApproveFriendTeam" in value) || typeof value.autoApproveFriendTeam !== "boolean") throw new Error("设置响应不完整");
		return value;
	}, next);
	if (loaded.handled) return;
	message.send(buildBubble({
		isPrivate,
		bid,
		title: "好友自动审批进队",
		status: "done",
		sections: [{ lines: [`好友自动审批进队已${loaded.data.autoApproveFriendTeam ? "开启" : "关闭"}`, loaded.data.autoApproveFriendTeam ? "你的好友申请加入你的队伍时将自动通过审批。" : "好友申请加入队伍时需要你手动审核。"] }]
	}));
});

//#endregion
export { res_default as default };