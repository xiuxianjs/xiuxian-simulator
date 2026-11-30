import { commandText } from "../../utils/commandPrefix.js";
import { FormatGui, createQuoteMarkdown } from "../../utils/messageHelper.js";
import { buildBubble } from "../presentation/bubble.js";
import { getCommandErrorMessage } from "../../utils/commandError.js";
import "../presentation/index.js";
import { useMessage as useMessage$1 } from "../../utils/useMessage.js";
import { parseBackendLoginWindow } from "../../api/bot/account.js";
import { createOnlineUrl } from "../../utils/onlineUrl.js";
import { selects } from "../config.js";
import { runRobotBusiness } from "../robotBusiness.js";
import { Format, onResponse, useEvent } from "alemonjs";

//#region src/response/emailSecurity/login.ts
function createLoginReply(result, isPrivate, bid) {
	if (result.code === "OK") {
		if (!isPrivate) return createLoginReply({
			code: "ERROR",
			message: "请私聊机器人发送 /登录。"
		}, isPrivate, bid);
		const url = createOnlineUrl("/login");
		url.searchParams.set("server", url.searchParams.get("server") ?? "official");
		url.hash = new URLSearchParams({
			UID: String(result.data.playerId),
			temporaryPassword: result.data.temporaryPassword
		}).toString();
		return buildBubble({
			isPrivate,
			bid,
			title: "网页登录",
			sections: [{
				title: "角色",
				id: result.data.playerId,
				lines: ["状态：打开网页后自动填入 UID 和临时密码", `有效期：${result.data.expiresIn / 60} 分钟`]
			}],
			keyboard: [{
				label: "打开登录页",
				command: url.toString(),
				type: "link"
			}]
		});
	}
	const md = Format.createMarkdown().addBlockquote(createQuoteMarkdown(result.message.split("\n")));
	const reply = FormatGui({
		isPrivate,
		bid,
		title: "网页登录",
		content: md
	});
	if (result.code === "PASSWORD_NOT_SET") {
		const buttons = Format.createButtonGroup();
		buttons.addButton("设置密码", commandText("设置密码 "), { type: "command" });
		reply.format.addButtonGroup(buttons);
	}
	return reply;
}
var login_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const isPrivate = e.isPrivate ?? false;
	const [, parentNext] = useEvent();
	try {
		const response = await runRobotBusiness(e, "account.login", {
			private: isPrivate,
			standalone: true
		}, (data, uid) => parseBackendLoginWindow(data, uid, void 0, true), parentNext, async (reply) => {
			if (!isPrivate) {
				await message.send(FormatGui({
					isPrivate,
					bid: e.UserId,
					title: "账号安全",
					content: Format.createMarkdown().addText(reply.text),
					bar: false
				}));
				return;
			}
			const code = reply.buttons.some((button) => button.command === "/设置密码 ") ? "PASSWORD_NOT_SET" : "ERROR";
			await message.send(createLoginReply({
				code,
				message: reply.text
			}, isPrivate, e.UserId));
		});
		if (response.handled) return;
		await message.send(createLoginReply({
			code: "OK",
			data: response.data
		}, isPrivate, e.UserId));
	} catch (error) {
		if (!isPrivate) await message.send(FormatGui({
			isPrivate,
			bid: e.UserId,
			title: "账号安全",
			content: Format.createMarkdown().addText("安全中心及账号安全操作仅限私聊，请私聊机器人发送指令。"),
			bar: false
		}));
		else await message.send(createLoginReply({
			code: "ERROR",
			message: getCommandErrorMessage(error)
		}, isPrivate, e.UserId));
	}
});

//#endregion
export { createLoginReply, login_default as default };