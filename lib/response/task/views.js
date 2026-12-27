import { commandText } from "../../utils/commandPrefix.js";
import { markdownButtonLabel } from "../../utils/buttonLabel.js";
import { FormatGui } from "../../utils/messageHelper.js";
import { buildBubble } from "../presentation/bubble.js";
import { useMessage } from "../../utils/useMessage.js";

//#region src/response/task/views.ts
function normalizeTaskAlias(input) {
	return String(input ?? "").trim().replace(/\s+/g, " ");
}
function sendPage(e, title, content) {
	const [message] = useMessage();
	const bid = e?.UserId;
	const isPrivate = e.isPrivate ?? false;
	message.send(FormatGui({
		isPrivate,
		bid,
		title,
		content
	}));
}
function sendTextBubble(e, title, text) {
	const [message] = useMessage();
	const bid = e?.UserId;
	const isPrivate = e.isPrivate ?? false;
	message.send(buildBubble({
		isPrivate,
		bid,
		title,
		sections: [{
			plain: true,
			lines: [text]
		}]
	}));
}
function renderOverview(e, slots, options) {
	const [message] = useMessage();
	const bid = e?.UserId;
	const isPrivate = e.isPrivate ?? false;
	const lines = [`你可以选择设置${options.slotCount}个连锁任务，`, `每个任务最多${options.maxSteps}个行为。`];
	const lineActions = [[], []];
	if (options.isMonthCard) {
		lines.push("✅月卡权益已生效。");
		lineActions.push([]);
	}
	lines.push("例：/任务设置 1 1 签到");
	lineActions.push([]);
	slots.slice(0, options.slotCount).forEach((slotData, index) => {
		const slot = index + 1;
		const title = normalizeTaskAlias(slotData.alias) || (slotData.steps.length > 0 ? `任务(${slotData.steps.length}个)` : "未设置");
		const actions = [];
		if (!slotData.alias || slotData.steps.length === 0) actions.push({
			label: markdownButtonLabel("设置"),
			command: commandText(`任务设置 ${slot}`)
		});
		if (slotData.steps.length > 0) actions.push({
			label: markdownButtonLabel("执行"),
			command: commandText(`任务执行 ${slot}`)
		});
		lines.push(`${slot}、${title}`);
		lineActions.push(actions);
	});
	message.send(buildBubble({
		isPrivate,
		bid,
		title: "任务设置",
		sections: [{
			lines,
			lineActions,
			actions: [{
				label: markdownButtonLabel("任务设置"),
				command: commandText("任务设置")
			}, {
				label: markdownButtonLabel("任务别名"),
				command: commandText("任务别名")
			}]
		}]
	}));
}
function renderAliasOverview(e, slots) {
	const [message] = useMessage();
	const bid = e?.UserId;
	const isPrivate = e.isPrivate ?? false;
	const lines = [
		"请发送：/任务别名 <位置> <名称>",
		"例：/任务别名 1 种田",
		"清空：/任务别名 1 清空",
		...slots.map((slot, index) => `${index + 1}、${slot.alias ? slot.alias : "未设置别名"}`)
	];
	message.send(buildBubble({
		isPrivate,
		bid,
		title: "任务别名",
		sections: [{ lines }]
	}));
}
function renderSlot(e, slot, steps, maxSteps, alias = "") {
	const [message] = useMessage();
	const bid = e?.UserId;
	const isPrivate = e.isPrivate ?? false;
	const nextStep = Math.min(steps.length + 1, maxSteps);
	const lines = [];
	if (alias) lines.push(`当前别名：${alias}`, `修改别名：/任务别名 ${slot} 新名称`);
	lines.push("请@机器人 并输入任务指令", "例：/任务设置 <位置> <任务> <指令>", `当前建议输入：/任务设置 ${slot} ${nextStep} 指令内容`);
	if (steps.length > 0) lines.push("当前任务：", ...steps.map((step, index) => `${index + 1}. ${step}`));
	else lines.push("当前未设置任何步骤");
	message.send(buildBubble({
		isPrivate,
		bid,
		title: `任务设置 ${slot}`,
		sections: [{
			lines,
			...steps.length < maxSteps ? { actions: [{
				label: markdownButtonLabel(`填写第${nextStep}步`),
				command: commandText(`任务设置 ${slot} ${nextStep} `)
			}] } : {}
		}]
	}));
}
function sendShortcut(e, command, leadText = "请点击以继续你的任务内容") {
	const [message] = useMessage();
	const taskCommand = `/任务 ${command}`;
	message.send(buildBubble({
		isPrivate: e.isPrivate ?? false,
		bid: e?.UserId,
		mention: false,
		title: "",
		sections: [{
			plain: true,
			lines: [leadText]
		}],
		keyboard: [[
			{
				label: "取消",
				command: commandText("任务取消")
			},
			{
				label: "跳过",
				command: commandText("/任务跳过")
			},
			{
				label: command,
				command: commandText(taskCommand)
			}
		]],
		bar: false
	}));
}

//#endregion
export { renderAliasOverview, renderOverview, renderSlot, sendPage, sendShortcut, sendTextBubble };