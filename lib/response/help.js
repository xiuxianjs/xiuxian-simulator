import { buildBubble } from "./presentation/bubble.js";
import { errorBubble } from "./presentation/presets.js";
import "./presentation/index.js";
import { useMessage as useMessage$1 } from "../utils/useMessage.js";
import { selects } from "./config.js";
import { runRobotBusiness } from "./robotBusiness.js";
import { backToHelp, helpDirectory, helpRealmName, helpRealmStage, realmHelpBubble, realmHelpDirectory } from "./help-realm.js";
import { helpNextStep, helpTopic, parsePersonalHelp, personalHelpBubble } from "./help-personal.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/help.ts
var help_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1(void 0, "navigation");
	const [, next] = useEvent();
	const context = {
		isPrivate: e.isPrivate ?? false,
		bid: e.UserId
	};
	const argument = e.MessageText.trim().match(/修仙帮助(?:\s+(.*))?$/u)?.[1]?.trim() ?? "";
	const realm = helpRealmName(argument);
	const directory = /^境界指引(?:\s+(\d+))?$/u.exec(argument);
	const topic = directory || /^\d+$/.test(argument) ? "overview" : helpTopic(argument);
	let access;
	try {
		const result = await runRobotBusiness(e, "navigation.help", { topic: realm || topic === "unknown" ? "overview" : topic }, parsePersonalHelp, next);
		if (result.handled) return;
		access = result.data;
	} catch {
		await message.send(errorBubble({
			...context,
			title: "修仙帮助",
			reason: "状态：帮助暂时无法打开，请稍后再试。",
			footer: [backToHelp]
		}));
		return;
	}
	if (directory) {
		const currentRealm = access.progress && helpRealmName(access.progress.realm);
		await message.send(realmHelpDirectory(context, Number(directory[1] ?? 1), currentRealm));
		return;
	}
	if (realm) {
		const progress = access.progress;
		const actualRealm = progress && helpRealmName(progress.realm);
		const ownRealm = actualRealm && (realm === actualRealm || realm === helpRealmStage(actualRealm));
		await message.send(realmHelpBubble(context, ownRealm ? actualRealm : realm, ownRealm && progress ? helpNextStep(progress) : void 0, ownRealm ? progress?.farm : void 0, !ownRealm || progress?.farmNeedsGuide === true));
		return;
	}
	await message.send(access.registered ? personalHelpBubble(context, topic, access.progress) : buildBubble({
		...context,
		title: "修仙帮助",
		bar: false,
		sections: [{
			title: "开始修仙",
			lines: ["状态：尚未踏入仙途。", "说明：创建角色后，可查看个人进度和下一步。"],
			actions: [{
				label: "踏入仙途",
				command: "/踏入仙途"
			}]
		}],
		footer: [helpDirectory]
	}));
});

//#endregion
export { help_default as default };