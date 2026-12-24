import { buildBubble } from "../presentation/bubble.js";
import "../presentation/index.js";
import { getAppConfigValue, useEvent, useMe, useMessage } from "alemonjs";
import { platform } from "@alemonjs/qq-bot";

//#region src/response/admins/res.ts
var res_default = async () => {
	const [ref, next] = useEvent();
	const event = ref.current;
	const match = /^(?:\/|#|＃)?(?:管理|权限|设置)(?:\s+(\d+))?\s*$/.exec(event.MessageText?.trim() ?? "");
	if (match && event.Platform === platform) {
		let groupQQ = null;
		if (match[1]) groupQQ = match[1];
		const [message] = useMessage();
		const isPrivate = event.isPrivate ?? false;
		const bid = event.UserId;
		let lines;
		let keyboard;
		if (groupQQ) {
			lines = [
				"⚠️ 仅限群主可操作",
				"权限一、群内消息（单选）",
				"权限二、群内主动发言（开关）"
			];
			const [me] = useMe();
			const share = await me.share();
			if (share?.data?.url) {
				const botUin = new URL(share?.data?.url).searchParams.get("robot_uin");
				const baseURL = "https://club.vip.qq.com/transfer";
				const key = "open_kuikly_info";
				const botUid = getAppConfigValue()?.botUid ?? "u_mJL2pN6Q7SuYuDZ60wyi6w";
				keyboard = [[{
					label: "打开设置",
					command: `${baseURL}?${key}=${encodeURIComponent(JSON.stringify({
						page_name: "ai_group_service_agreement_pop_page",
						groupCode: groupQQ,
						botUin,
						botUid,
						screen: 1
					}))}`,
					type: "link"
				}]];
			}
		} else {
			lines = [
				"权限一、群内消息（单选）",
				"- 全部消息(推荐,完整版)",
				"- 仅@机器人(默认,单机版)",
				"权限二、群内主动发言（开关）",
				"> 请输入群号,获得当前群权限设置",
				"💡 @修仙模拟器 /设置 「群号」"
			];
			keyboard = [[{
				label: "点击输入群号",
				command: "设置 「群号」"
			}]];
		}
		message.send(buildBubble({
			isPrivate,
			bid,
			title: "「修仙模拟器」权限设置",
			sections: [{ lines }],
			keyboard,
			bar: false
		}));
	} else next();
};

//#endregion
export { res_default as default };