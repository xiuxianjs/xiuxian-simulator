import { commandText } from "../../../utils/commandPrefix.js";
import { markdownButtonLabel } from "../../../utils/buttonLabel.js";
import { buildBubble } from "../../presentation/bubble.js";
import { formatGameTime } from "../../../utils/gameTime.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { sendMiddlewareReply } from "../../middlewareReply.js";
import { parseSoulPaths } from "../../../api/bot/soul-path.js";
import { withoutSoulConfirmationActions } from "../../soulPathRecovery.js";
import { withBusinessRecovery } from "../../businessRecovery.js";
import { selects } from "../../config.js";
import { adviceRenderer } from "../../feedbackRenderer.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { getCommandArgument } from "../shared.js";
import { parseSoulPathInput } from "../../../response-apps/soulPath/app.js";
import { logger, onResponse, useEvent } from "alemonjs";

//#region src/response/soulPath/path/res.ts
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [, parentNext] = useEvent();
	const sendFailure = adviceRenderer((reply) => {
		return sendMiddlewareReply(e, withBusinessRecovery("soul-path.state", withoutSoulConfirmationActions({
			...reply,
			title: reply.title || "元婴道途"
		})), "footer");
	});
	const input = getCommandArgument(e.MessageText, "元婴道途") || getCommandArgument(e.MessageText, "道途详情");
	const requested = parseSoulPathInput(input);
	if (input && !requested) {
		await sendFailure({
			title: "",
			heading: "",
			text: "道途名称无效。用法：/元婴道途 <玄法|炼体|御器>；不附名称则查看当前道途。",
			buttons: [],
			advice: []
		});
		return;
	}
	const result = await runRobotBusiness(e, "soul-path.state", {
		view: "path",
		...requested ? { pathKey: requested } : {}
	}, (value) => parseSoulPaths(value, requested), parentNext, sendFailure).catch(async (error) => {
		logger.error("[元婴神魂] 面板加载失败:", error);
		await sendFailure({
			title: "",
			heading: "",
			text: "神魂查询结果未获完整确认，请核对当前状态，稍后重新查看；不据此判断道途或材料已消失。",
			buttons: [],
			advice: []
		});
		return { handled: true };
	});
	if (result.handled) return;
	const sections = [];
	const state = result.data;
	const selected = requested ?? state.pathKey;
	const selectedPath = selected ? state.paths.find((entry) => entry.key === selected)?.detail : null;
	if (state.paths.length !== 3 || new Set(state.paths.map((path) => path.key)).size !== 3 || selected && !selectedPath) {
		await sendFailure({
			title: "",
			heading: "",
			text: "神魂状态响应不完整，请重新查看当前面板，不据此判断节点已解锁或道途已变更。",
			buttons: [],
			advice: []
		});
		return;
	}
	const pathTabs = state.paths.map((path) => ({
		label: path.name,
		selected: Boolean(state.pathKey) && path.key === selected,
		command: state.pathKey ? `/元婴道途 ${path.name.replace("道", "")}` : `/选择道途 ${path.name.replace("道", "")}`
	}));
	sections.push({
		plain: true,
		lines: [],
		actions: pathTabs.map((tab) => ({
			label: markdownButtonLabel(tab.label, tab.selected),
			command: commandText(tab.command ?? "")
		}))
	});
	if (state.panel.allComplete) sections.push({
		plain: true,
		lines: [{ bold: "三道圆融" }]
	});
	if (state.effectsMaintenance) sections.push({ lines: ["维护中：战斗加成暂停，养成进度保留。"] });
	if (!selected) {
		sections.push({ lines: ["首次立道免费 · 切换冷却7天"] });
		for (const path of state.paths) sections.push({ lines: [
			{ bold: path.name },
			path.intro.entry,
			`圆融：${path.intro.complete}`
		] });
	} else {
		const path = selectedPath;
		const next = path.nodes.find((node) => !node.unlocked);
		sections.push({
			lines: [{ bold: `${path.name} · ${path.stage}${path.active ? "（当前）" : ""}` }],
			...!path.active ? { lineActions: [[{
				label: markdownButtonLabel("转修"),
				command: commandText(`切换道途 ${path.name.replace("道", "")}`)
			}]] } : {}
		});
		sections.push({
			plain: true,
			lines: [`熟练 ${path.proficiency}`]
		});
		for (const node of path.nodes) sections.push({
			lines: [
				{ bold: `${node.unlocked ? "✓" : "○"} ${node.name}` },
				node.description,
				...!node.unlocked ? [node.requirementText] : []
			],
			...node.canAdvance && node.key === next?.key ? { lineActions: [[{
				label: markdownButtonLabel("道途突破"),
				command: commandText("道途突破")
			}]] } : {}
		});
		if (state.panel.switchCooldownActive && state.pathSwitchAvailableAt) sections.push({ lines: [`转修冷却至 ${formatGameTime(state.pathSwitchAvailableAt)}`] });
		sections.push({ lines: ["感悟、熟练不扣除；仅当前道途生效。"] });
	}
	await message.send(buildBubble({
		isPrivate: e.isPrivate ?? e.name?.startsWith("private.") ?? false,
		bid: e.UserId,
		title: "元婴道途",
		sections,
		footer: [{
			label: "元婴神魂",
			command: "/元婴神魂"
		}, {
			label: "道途印证",
			command: "/道途印证"
		}]
	}));
});

//#endregion
export { res_default as default };