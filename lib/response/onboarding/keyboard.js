import { commandText } from "../../utils/commandPrefix.js";
import { Format } from "alemonjs";

//#region src/response/onboarding/keyboard.ts
const protectedCommand = (command) => /^\/主线扫荡\s/.test(command) || /^\/服用 精力丹 [1-9]\d*$/.test(command) || [
	"/突破",
	"/出关",
	"/闭关"
].includes(command);
const hasBoundReturnChoices = (view) => view.status === "completed" && view.choiceBound === true && view.actions.some((button) => protectedCommand(button.command));
const immediateCommands = /* @__PURE__ */ new Set([
	"/签到",
	"/查看主线 1",
	"/我的境界",
	"/我",
	"/任务面板",
	"/继续引导",
	"/退出引导",
	"/普攻",
	"/自动"
]);
function onboardingKeyboard(buttons) {
	const group = Format.createButtonGroup();
	buttons.flat().forEach((button) => {
		group.addRow().addButton(button.label, commandText(button.command), {
			type: "command",
			autoEnter: immediateCommands.has(button.command)
		});
	});
	return group;
}

//#endregion
export { hasBoundReturnChoices, onboardingKeyboard };