import { commandText } from "../../../utils/commandPrefix.js";
import { markdownButtonLabel } from "../../../utils/buttonLabel.js";
import { isPrivateEvent } from "../../../utils/privateEvent.js";
import { FormatGui } from "../../../utils/messageHelper.js";
import { section } from "../../presentation/sections.js";
import { buildBubble } from "../../presentation/bubble.js";
import "../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { parseCaveOverview, parseProfessionDashboard } from "../../../api/bot/profession-dashboard-query.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { herbalGardenTabs } from "../../cavePlot/tabs.js";
import { Format, logger, onResponse, useEvent } from "alemonjs";

//#region src/response/profession/myProfession/res.ts
function renderCaveHome(isPrivate, bid, { features, meditationAutoBoost }) {
	const rooms = Format.createMarkdown();
	const allowed = (id) => features[id]?.realmReached === true;
	const roomTitle = (title) => {
		if (rooms.value.value.length > 0) rooms.addNewline();
		rooms.addBold(title).addNewline();
	};
	const addRoom = (title, label, command) => {
		roomTitle(title);
		rooms.addButton(markdownButtonLabel(label), {
			data: commandText(command),
			autoEnter: false
		});
	};
	if (allowed("profile")) {
		roomTitle("修行静室");
		rooms.addText(`闭关自动加速：${meditationAutoBoost === void 0 ? "暂不可读取" : meditationAutoBoost ? "开启" : "关闭"}`);
		if (meditationAutoBoost !== void 0) {
			const nextBoostState = meditationAutoBoost ? "关闭" : "开启";
			rooms.addText("   ").addButton(markdownButtonLabel(nextBoostState), {
				data: commandText(`/配置闭关自动加速 ${nextBoostState}`),
				autoEnter: false
			});
		}
		rooms.addNewline().addButton(markdownButtonLabel("前往闭关"), {
			data: commandText("/打坐"),
			autoEnter: false
		});
	}
	if (allowed("alchemy")) addRoom("炼丹房", "前往炼丹", "/炼丹");
	if (allowed("herbalist")) addRoom("灵药园", "前往种田", "/灵田");
	if (allowed("forge")) addRoom("锻造坊", "前往炼器", "/我的锻造");
	if (allowed("fishing")) addRoom("灵塘", "前往垂钓", "/垂钓");
	if (allowed("spirit-pet")) addRoom("灵宠山", "进入灵宠山", "/灵宠山");
	if (allowed("cave-formations")) addRoom("护府阵法", "查看阵法", "/洞府阵法");
	if (isPrivate && features.pvp?.realmReached) addRoom("仓库", "查看仓库", "/洞府仓库");
	else if (isPrivate && features.pvp?.requiredRealm) {
		roomTitle("仓库");
		rooms.addText(`开放条件：${features.pvp.requiredRealm}`);
	}
	const md = Format.createMarkdown();
	if (rooms.value.value.length > 0) md.addBlockquote(rooms);
	return FormatGui({
		isPrivate,
		bid,
		title: "我的洞府",
		content: md
	});
}
/**
* 洞府总览与灵药师职业面板分别读取各自的准入与状态。
* 灵田地块经营由 /我的灵田 独立承载。
*/
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [, next] = useEvent();
	const bid = e?.UserId;
	const isPrivate = isPrivateEvent(e);
	const isCaveHome = /^\s*[/#＃]?(?:我的洞府|洞府)(?:\s|$)/.test(e.MessageText ?? "");
	const pane = /^\s*[/#＃]?\s*灵药师(?:\s+(指引))?\s*$/.exec(e.MessageText ?? "");
	if (!isCaveHome && !pane) {
		next();
		return;
	}
	const sendFeedback = async (reply) => {
		await message.send(FormatGui({
			isPrivate,
			bid,
			title: isCaveHome ? "我的洞府" : "我的洞府 · 灵药园",
			content: Format.createMarkdown().addText(reply.text),
			footer: reply.buttons.length ? reply.buttons : void 0
		}));
	};
	try {
		if (isCaveHome) {
			const response = await runRobotBusiness(e, "cave.overview", {}, parseCaveOverview, next, sendFeedback);
			if (!response.handled) await message.send(renderCaveHome(isPrivate, bid, response.data));
			return;
		}
		const response = await runRobotBusiness(e, "profession.dashboard", {}, parseProfessionDashboard, next, sendFeedback);
		if (response.handled) return;
		const result = { data: response.data };
		const md = Format.createMarkdown();
		const gates = result.data.access.features ?? {};
		const allowed = (id) => gates[id]?.realmReached === true;
		const locked = (id) => gates[id]?.lockedReason || "开放条件暂未提供，请稍后刷新。";
		const showHerbalist = allowed("herbalist");
		if (pane) {
			const title = "我的洞府 · 灵药园";
			if (!showHerbalist && !result.data.lingzhi.unlocked) {
				message.send(buildBubble({
					isPrivate,
					bid,
					title,
					sections: [{ lines: [locked("herbalist")] }],
					footer: [{
						label: "洞府",
						command: "/我的洞府"
					}]
				}));
				return;
			}
			const lingzhi = result.data.lingzhi;
			if (pane[1] === "指引") {
				md.addBlockquote(section({
					lines: [
						"使用灵锄和灵土开垦空地，然后选择灵种播种。",
						"按地块状态浇灌、除虫或除草，成熟后收割。",
						"照料与互动经验有每日上限，收获经验另计。",
						...lingzhi.cultivationCostText ? [lingzhi.cultivationCostText] : []
					],
					actions: lingzhi.unlocked ? void 0 : [{
						label: "查看灵药师",
						command: "/灵药师"
					}]
				}));
				if (lingzhi.unlocked) md.addNewline().addBlockquote(section({ lines: [
					`可开垦总上限：${lingzhi.maxPlots}块`,
					...lingzhi.cultivatedCount === void 0 ? [] : [`已开垦：${lingzhi.cultivatedCount}块`],
					...lingzhi.cultivatableCount === void 0 ? [] : [`当前可开垦：${lingzhi.cultivatableCount}块（需备齐材料）`]
				] }));
				message.send(FormatGui({
					isPrivate,
					bid,
					title,
					header: herbalGardenTabs("profession"),
					content: md,
					footer: [{
						label: "返回洞府",
						command: "/我的洞府"
					}]
				}));
				return;
			}
			const professionTitle = lingzhi.title.includes("灵药师") ? lingzhi.title : `${lingzhi.title}灵药师`;
			const lines = lingzhi.unlocked ? [`等级：${lingzhi.level}`, `经验：${lingzhi.nextExpRequired === null ? "--" : `${lingzhi.exp} / ${lingzhi.nextExpRequired}`}`] : ["状态：尚未加入"];
			md.addText("我的职业").addNewline();
			md.addBlockquote(section({
				title: lingzhi.unlocked ? professionTitle : "灵药师",
				lines,
				actions: lingzhi.unlocked ? void 0 : [{
					label: "查看灵药师",
					command: "/灵药师"
				}]
			}));
			if (lingzhi.unlocked) {
				md.addNewline().addText("当前等级效果").addNewline();
				md.addBlockquote(section({ lines: [
					`最多开垦：${lingzhi.maxPlots}块`,
					`品阶上限：${lingzhi.maxFieldGradeLabel}`,
					`产量加成：+${lingzhi.yieldBonus}株`,
					`照料与互动经验每日上限：${lingzhi.dailyExpGained}/${lingzhi.dailyExpCap}`
				] }));
			}
			message.send(FormatGui({
				isPrivate,
				bid,
				title,
				header: herbalGardenTabs("profession"),
				content: md,
				footer: [...lingzhi.unlocked ? [] : [{
					label: "返回灵田",
					command: "/我的灵田"
				}], {
					label: "返回洞府",
					command: "/我的洞府"
				}]
			}));
		}
	} catch (error) {
		logger.error(isCaveHome ? "获取洞府信息失败:" : "获取职业信息失败:", error);
		const md = Format.createMarkdown();
		md.addText(isCaveHome ? "获取洞府信息失败，请稍后重试" : "获取职业信息失败，请稍后重试");
		message.send(FormatGui({
			isPrivate,
			bid,
			title: "",
			content: md
		}));
	}
});

//#endregion
export { res_default as default };