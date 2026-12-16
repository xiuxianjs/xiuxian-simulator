import { internalCommandText } from "../../utils/commandPrefix.js";
import { isPrivateEvent } from "../../utils/privateEvent.js";
import { buildBubble } from "../presentation/bubble.js";
import { errorBubble } from "../presentation/presets.js";
import { createBackendRequestContext } from "../../api/bot/context.js";
import "../presentation/index.js";
import { useMessage as useMessage$1 } from "../../utils/useMessage.js";
import { selects } from "../config.js";
import { runRobotBusiness } from "../robotBusiness.js";
import { Format, ResultCode, onResponse, useEvent } from "alemonjs";

//#region src/response/lingxu/res.ts
const commandRoot = "/灵墟洞天";
const commandPrefix = commandRoot + " ";
const maxActionLength = 80 - [...commandPrefix].length;
const home = {
	label: "返回洞天",
	command: commandRoot,
	autoEnter: false
};
const plain = (value) => typeof value === "string" && value.length > 0 && !/[\p{Cc}<>[\]@]/u.test(value);
function nearbyRow(item) {
	const coordinate = (value) => Number.isInteger(value) && value >= 0 && value <= 896;
	const validCategory = /^(怪物|灵兽|玩家|NPC|资源|事件|地标|路标|足迹|眺望)$/u.test(item.kind);
	const validPlace = coordinate(item.x) && coordinate(item.y) && /^(东北|东南|西北|西南|东|南|西|北|同格)$/u.test(item.direction);
	const validAction = /^(?:目标 \d+ \d+|寻人 \d+ \d+ \d+ \d+|追踪 \d+ \d+ \d+)$/.test(item.command);
	if (!validCategory || !validPlace || !validAction || !Number.isInteger(item.number) || item.number < 1 || item.number > 5 || !coordinate(item.distance) || !plain(item.name) || !["查看", "前往"].includes(item.label) || item.command.length > maxActionLength) throw new Error("附近目标已失效");
	const name = item.kind === "玩家" && !/^[\p{Script=Han}A-Za-z0-9]{1,12}$/u.test(item.name) ? "道友" : item.name;
	const where = item.distance === 0 ? "同格" : item.direction + " " + item.distance + "格";
	return {
		line: item.number + "【" + item.kind + "】" + name + "  " + where + " (" + item.x + "," + item.y + ")",
		sameCell: item.distance === 0,
		action: {
			label: item.label,
			command: commandPrefix + item.command,
			autoEnter: false
		}
	};
}
function decode(payload) {
	const data = payload;
	if (!plain(data?.title) || !Array.isArray(data.lines) || !data.lines.every(plain) || !Array.isArray(data.buttons) || data.buttons.length > 9) throw new Error("洞天画面暂不可用");
	const buttons = data.buttons.map((item) => {
		const button = item;
		if (!plain(button?.label) || typeof button.command !== "string" || !/^[\p{Script=Han}0-9a-z_ ]+$/u.test(button.command) || [...button.command].length > maxActionLength) throw new Error("洞天入口已失效");
		return {
			label: button.label,
			command: commandPrefix + button.command,
			autoEnter: false
		};
	});
	if (data.targets !== void 0 && (!Array.isArray(data.targets) || data.targets.length > 5)) throw new Error("附近目标已变化");
	const nearby = (data.targets ?? []).map(nearbyRow);
	const image = typeof data.image === "string" && data.image.length < 18e4 && data.image.startsWith("iVBORw0KGgo") ? Buffer.from(data.image, "base64") : null;
	return {
		title: data.title,
		lines: data.lines,
		buttons,
		nearby,
		image
	};
}
var res_default = onResponse(selects, async (event) => {
	const [, next] = useEvent();
	const match = /^\/?灵墟洞天(?:\s+(.+))?$/u.exec(internalCommandText(event.MessageText ?? "").trim());
	if (!match) {
		next();
		return;
	}
	const [message] = useMessage$1();
	const target = {
		bid: event.UserId,
		isPrivate: isPrivateEvent(event)
	};
	const command = match[1]?.trim() ?? "";
	const recover = async () => {
		await message.send(errorBubble({
			...target,
			title: "灵墟洞天 · 请核对",
			reason: "说明：暂时没有收到结果。若刚才确认过行动，请先看行记，不要重复操作。",
			actions: [{
				label: "查看行记",
				command: "/灵墟洞天 行记",
				autoEnter: false
			}],
			footer: [home]
		}));
	};
	if ([...command].length > maxActionLength) {
		await message.send(errorBubble({
			...target,
			title: "灵墟洞天",
			reason: "说明：指令太长。点返回洞天，用按钮选地点或行动。",
			footer: [home]
		}));
		return;
	}
	try {
		const result = await runRobotBusiness(event, "lingxu.command", { command }, decode, next, void 0, createBackendRequestContext(event, "lingxu.command"), async () => {
			await recover();
			return true;
		});
		if (result.handled) return;
		const { title, lines, buttons, nearby, image } = result.data;
		let sentImage = false;
		if (image) try {
			const receipts = await message.send({ format: Format.create().addImage(image) });
			sentImage = receipts.length > 0 && receipts.every((receipt) => receipt.code === ResultCode.Ok);
		} catch {
			sentImage = false;
		}
		const sections = [{ lines: sentImage ? lines : lines.filter((line) => !line.includes("金星是你")) }, ...nearby.map((row) => ({
			lines: [row.line],
			lineActions: [[row.action]]
		}))];
		if (title.startsWith("当前地图 · ")) {
			const key = (label, action) => ({
				label,
				command: commandPrefix + action,
				autoEnter: false
			});
			const direction = (label) => key(label, "移动 " + label);
			const center = nearby.some((row) => row.sameCell) || buttons.some((button) => button.label === "行动") ? key("行动", "行动") : key("休息", "休息");
			const links = buttons.filter((button) => ![
				"自由移动",
				"大地图",
				"行动"
			].includes(button.label));
			links.push(home);
			const navigation = [];
			for (let index = 0; index < links.length; index += 3) navigation.push({
				lines: [],
				actions: links.slice(index, index + 3)
			});
			await message.send(buildBubble({
				...target,
				title,
				sections: [
					...sections,
					...navigation,
					{ lines: ["点击按键进行操作"] }
				],
				keyboard: [
					[
						key("自动", "托管"),
						direction("上"),
						key("地图", "地图")
					],
					[
						direction("左"),
						center,
						direction("右")
					],
					[
						key("设置", "托管设置"),
						direction("下"),
						key("行记", "行记")
					]
				],
				bar: false
			}));
			return;
		}
		const actions = buttons.filter((button) => !button.label.startsWith("返回"));
		const bottom = buttons.filter((button) => button.label.startsWith("返回"));
		if (!bottom.length && title !== "灵墟洞天") bottom.push(home);
		const rows = [
			actions.slice(0, 3),
			actions.slice(3, 6),
			actions.slice(6, 9),
			bottom
		].filter((row) => row.length);
		await message.send(buildBubble({
			...target,
			title,
			sections,
			keyboard: rows,
			bar: false
		}));
	} catch {
		await recover();
	}
});

//#endregion
export { res_default as default };