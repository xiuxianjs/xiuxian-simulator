import { buildBubble } from "../../../presentation/bubble.js";
import "../../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../../utils/useMessage.js";
import { selects } from "../../../config.js";
import { runRobotBusiness } from "../../../robotBusiness.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/message/config/autoAcceptInvite/res.ts
/**
* 配置自动同意队伍邀请
* 指令：配置自动同意队伍邀请 [所有人|仅好友|仅道侣|关闭]
*/
const RULE_MAP = {
	所有人: "all",
	仅好友: "friend",
	仅道侣: "companion",
	关闭: "none"
};
const RULE_DESC = {
	all: "所有队伍邀请将自动通过，无需手动审核。",
	friend: "仅好友发送的队伍邀请将自动通过。",
	companion: "仅道侣发送的队伍邀请将自动通过。",
	none: "所有队伍邀请都需要手动审核。"
};
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const bid = e?.UserId;
	const [, next] = useEvent();
	const isPrivate = e.isPrivate ?? false;
	const ruleKey = (e.MessageText ?? "").match(/^(!|！|\/|#|＃)?配置自动同意队伍邀请\s+(所有人|仅好友|仅道侣|关闭)$/)?.[2] ?? "";
	const ruleValue = RULE_MAP[ruleKey] ?? "none";
	if ((await runRobotBusiness(e, "settings.team-auto-accept-invite", { value: ruleValue }, (value) => {
		if (!value || typeof value !== "object" || !("teamAutoAcceptInvite" in value) || typeof value.teamAutoAcceptInvite !== "string") throw new Error("设置响应不完整");
		return value;
	}, next)).handled) return;
	const ruleLabel = ruleKey === "关闭" ? "关闭" : ruleKey;
	message.send(buildBubble({
		isPrivate,
		bid,
		title: "自动同意队伍邀请",
		status: "done",
		sections: [{ lines: [`自动同意队伍邀请已设置为「${ruleLabel}」`, RULE_DESC[ruleValue]] }]
	}));
});

//#endregion
export { res_default as default };