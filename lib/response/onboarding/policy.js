import { getCommandPrefix, hasCommandPrefix, internalCommandText } from "../../utils/commandPrefix.js";
import { mentionsRetiredFeature } from "../retiredFeatures.js";

//#region src/response/onboarding/policy.ts
const canonicalOnboardingCommand = (value, prefix = "/") => internalCommandText(value, prefix).trim().replace(/^[/#＃!！]\s*/, "").split(/\s+/).join(" ");
const isOnboardingHelp = (command) => ["修仙帮助", "我的天赋"].includes(command);
const isOnboardingResolution = (command, view) => view.phase.startsWith("milestone.") && [
	"出关",
	"打坐结束",
	"结束打坐",
	"返程",
	"融臣结束",
	"确认培元丹",
	"取消培元丹",
	"确认明悟丹",
	"确认本命物洗涤",
	"取消本命物洗涤",
	"确认神魂",
	"普攻",
	"普通攻击",
	"战技",
	"神通",
	"自动",
	"切换自动",
	"逃跑"
].includes(command.split(" ")[0]);
const onboardingDisplayLines = (view) => view.lines.flatMap((line) => line.split("\n")).filter((line) => !view.phase.startsWith("milestone.") || !mentionsRetiredFeature(line));
const onboardingButtonId = (version, index) => `ob${version.toString(36)}.${index}`;
function onboardingButtonVersion(event, prefix = "/") {
	const inline = /^继续引导 ([1-9]\d{0,15}) ([a-z][a-z0-9-]{0,63})$/.exec(canonicalOnboardingCommand(event.MessageText ?? "", prefix));
	if (inline) {
		const version = Number(inline[1]);
		return Number.isSafeInteger(version) && version > 0 ? version : null;
	}
	if (!event.name?.includes("interaction") || !event.InteractionData) return;
	let data;
	try {
		data = JSON.parse(event.InteractionData);
	} catch {
		return;
	}
	if (!data || typeof data.button_id !== "string" || !/^ob.*\./.test(data.button_id)) return;
	const match = /^ob([0-9a-z]{1,11})\.([0-2])$/.exec(data.button_id);
	const version = match ? Number.parseInt(match[1], 36) : 0;
	if (!match || !Number.isSafeInteger(version) || version < 1 || onboardingButtonId(version, Number(match[2])) !== data.button_id || typeof data.button_data !== "string" || canonicalOnboardingCommand(data.button_data, prefix) !== canonicalOnboardingCommand(event.MessageText ?? "", prefix)) return null;
	return version;
}
let matchesGameCommand;
function configureOnboardingCommandMatcher(matcher) {
	matchesGameCommand = matcher;
}
function isOnboardingAddressed(event, view) {
	const text = String(event.MessageText ?? "").trimStart();
	if (!hasCommandPrefix(text)) return false;
	if (onboardingButtonVersion(event, getCommandPrefix()) !== void 0) return true;
	const command = canonicalOnboardingCommand(text, getCommandPrefix());
	return command === "教学详情" && Boolean(view.summary?.length) || command === "继续引导" || command === "退出引导" || isOnboardingHelp(command) || onboardingChoices(view).some((action) => canonicalOnboardingCommand(action.command) === command) || matchesGameCommand?.(event) === true;
}
const onboardingChoices = (view) => [
	...view.actions,
	...view.entries ?? [],
	...(view.branchMenu?.items ?? []).filter((item) => !mentionsRetiredFeature(item.name))
];
function onboardingFooter(view) {
	const label = view.screen === "breakthrough_done" ? "查看新玩法" : view.phase === "chapter" ? "签到明细" : "查看战报";
	const details = view.summary?.length && view.feedback.length ? [[{
		label,
		command: "/教学详情"
	}]] : [];
	if (view.status === "soft" && view.phase === "rest" && view.outcome === "success" && view.screen === "breakthrough_done") return [
		[{
			label: details.length ? "学习闭关 · 修行指引" : "查看修行指引",
			command: "/继续引导"
		}],
		...details,
		[{
			label: "查看角色",
			command: "/我"
		}]
	];
	if (view.branchMenu) return [...view.actions.map((button) => [{
		...button,
		autoEnter: false
	}]), [{
		label: "暂离引导",
		command: "/退出引导"
	}]];
	if (view.status === "active" || view.status === "soft") return [
		...(view.actions.length || !view.blockReason ? view.actions : [{
			label: "核对进度",
			command: "/继续引导"
		}]).map((button) => [button]),
		...details,
		[{
			label: view.phase === "break" ? "稍后再说" : "暂离引导",
			command: "/退出引导"
		}]
	];
	if (view.status === "completed") {
		if (view.actions.length) return view.actions.slice(0, 2).map((button) => [button]);
		return [[{
			label: "出关结算 · /出关",
			command: "/出关"
		}], [{
			label: "任务面板 · /任务面板",
			command: "/任务面板"
		}]];
	}
	if (view.status === "exited") return [[{
		label: "继续引导",
		command: "/继续引导"
	}], [[
		"checkin",
		"chapter",
		"explore",
		"farm",
		"realm",
		"break",
		"battle",
		"rest"
	].includes(view.phase) ? {
		label: "查看角色",
		command: "/我"
	} : {
		label: "任务面板",
		command: "/任务面板"
	}]];
	return [[{
		label: "任务面板 · /任务面板",
		command: "/任务面板"
	}]];
}

//#endregion
export { canonicalOnboardingCommand, configureOnboardingCommandMatcher, isOnboardingAddressed, isOnboardingHelp, isOnboardingResolution, onboardingButtonId, onboardingButtonVersion, onboardingChoices, onboardingDisplayLines, onboardingFooter };