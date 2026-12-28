import { commandText } from "../../../utils/commandPrefix.js";
import { markdownButtonLabel } from "../../../utils/buttonLabel.js";
import { FormatGui, addOptions } from "../../../utils/messageHelper.js";
import { section } from "../../presentation/sections.js";
import { formatGameTime } from "../../../utils/gameTime.js";
import { BackendAPIError } from "../../../api/bot/client.js";
import "../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { appendMiddlewareAdvice, sendMiddlewareReply } from "../../middlewareReply.js";
import { sendCaveCommandFallback } from "../../../api/bot/cave-command.js";
import { caveActionCommand, parseRobotCaveAction } from "../../../api/bot/cave-robot-command.js";
import { caveAccelerationReceiptTips } from "../../caveRecovery.js";
import { withBusinessRecovery } from "../../businessRecovery.js";
import { selects } from "../../config.js";
import { adviceRenderer } from "../../feedbackRenderer.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { ownCaveInputError } from "../input.js";
import { caveActionLocation, cavePageForPlot } from "../pagination.js";
import { sendSelfCavePlotPage } from "../render.js";
import { presentBackendCavePlots } from "../info/res.js";
import { Format, logger, onResponse, useEvent } from "alemonjs";

//#region src/response/cavePlot/action/res.ts
const batchMethods = [
	{
		title: "灵石",
		accelerator: "spiritStone"
	},
	{
		title: "灵肥",
		accelerator: "lingfei"
	},
	{
		title: "小绿瓶",
		accelerator: "greenBottle"
	}
];
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const bid = e?.UserId;
	const isPrivate = e.isPrivate ?? e.name.startsWith("private.");
	const location = caveActionLocation(e.MessageText ?? "");
	const { operation, title, args } = caveActionCommand(location.text);
	const failure = adviceRenderer((reply) => sendMiddlewareReply(e, withBusinessRecovery(operation, {
		...reply,
		title: reply.title || title
	}), "footer"));
	const receiptAdvice = (text) => operation === "cave.accelerate" ? caveAccelerationReceiptTips(text, args.count, args.accelerator).map((tip) => ({
		command: tip.command,
		description: `${tip.label}：${tip.description}`
	})) : [];
	const fallback = (result) => {
		const tips = [...withBusinessRecovery(operation, {
			title: "",
			heading: "",
			text: result.message + "\n" + (result.snapshotError ?? ""),
			buttons: [],
			advice: []
		}).advice, ...receiptAdvice(result.message)];
		const advice = tips.filter((tip, index) => tips.findIndex((other) => other.command === tip.command && other.description === tip.description) === index);
		return sendCaveCommandFallback(result, bid, isPrivate, message, title, advice);
	};
	const inputError = ownCaveInputError("action", location.text);
	if (inputError) {
		await failure({
			title: "",
			heading: "",
			text: inputError,
			buttons: [],
			advice: []
		});
		return;
	}
	if (args.mode === "batch-options") {
		const methods = batchMethods.filter((method) => args.accelerator === null || args.accelerator === method.accelerator);
		const md = Format.createMarkdown().addBlockquote(section({ lines: ["说明：次数按每块灵田计算。选择快捷项填入指令，也可修改次数后发送。"] }));
		for (const method of methods) {
			md.addNewline().addBold(method.title).addNewline();
			addOptions(md, [
				1,
				2,
				3,
				4
			].map((count) => ({
				label: `${count}次`,
				command: `/一键加速 ${method.title} ${count}${location.suffix}`,
				autoEnter: false
			})));
		}
		await message.send(FormatGui({
			isPrivate,
			bid,
			title,
			content: md,
			footer: [{
				label: "返回灵田",
				command: "/灵田" + location.suffix,
				autoEnter: false
			}],
			bar: false
		}));
		return;
	}
	try {
		const [, next] = useEvent();
		const response = await runRobotBusiness(e, operation, args, parseRobotCaveAction, next, failure);
		if (response.handled) return;
		if (response.data.mode === "preview") {
			const preview = response.data.preview;
			const md = Format.createMarkdown();
			if (!preview.found) {
				md.addText(preview.message);
				appendMiddlewareAdvice(md, withBusinessRecovery("cave.accelerate", {
					title: "",
					heading: "",
					text: preview.message,
					buttons: [],
					advice: []
				}).advice);
			} else {
				const quote = Format.createMarkdown().addText(`${preview.message} `);
				quote.addNewline().addText(`灵肥 ${preview.lingfeiCount}份（可用 ${preview.maxLingfei}份） · 小绿瓶 ${preview.greenBottleCount}份（可用 ${preview.maxGreenBottle}份）`);
				if (preview.spiritStoneEnabled) {
					quote.addNewline().addText(`灵石：${preview.spiritStone}`);
					quote.addNewline().addText("人工加速后，本轮不触发变异");
					if (preview.stoneReason) quote.addNewline().addText(preview.stoneReason);
					if ((preview.maxSpiritStone ?? 0) > 0) {
						const hours = ((preview.stoneSecondsPerUse ?? 7200) / 3600).toLocaleString("zh-CN", { maximumFractionDigits: 2 });
						quote.addNewline().addButton(markdownButtonLabel(`加速最多${hours}小时 · ${preview.stoneCost}灵石`), { data: commandText(`灵田加速 ${preview.plotIndex} 灵石 1${location.suffix}`) });
					}
					if (preview.canRipen) quote.addNewline().addButton(markdownButtonLabel(`立即催熟 · ${preview.ripenCost}灵石`), { data: commandText(`灵田加速 ${preview.plotIndex} 催熟 1${location.suffix}`) });
					if (preview.ripenNextAt) quote.addNewline().addText(`超额催熟恢复：${formatGameTime(preview.ripenNextAt, "MM月DD日 HH:mm")}（北京时间）`);
				}
				for (const [item, maxCount] of [["灵肥", preview.maxLingfei ?? 0], ["小绿瓶", preview.maxGreenBottle ?? 0]]) if (maxCount > 0) {
					quote.addNewline().addButton(markdownButtonLabel(`使用${item}×1`), { data: commandText(`灵田加速 ${preview.plotIndex} ${item} 1${location.suffix}`) });
					if (maxCount > 1) quote.addText(" ").addButton(markdownButtonLabel(`使用${item}×${maxCount}`), { data: commandText(`灵田加速 ${preview.plotIndex} ${item} ${maxCount}${location.suffix}`) });
				}
				if (!preview.spiritStoneEnabled && (preview.maxLingfei ?? 0) <= 0 && (preview.maxGreenBottle ?? 0) <= 0) quote.addNewline().addText("暂无可用的加速道具");
				md.addBlockquote(quote);
				if (preview.stoneReason) appendMiddlewareAdvice(md, withBusinessRecovery("cave.accelerate", {
					title: "",
					heading: "",
					text: preview.stoneReason,
					buttons: [],
					advice: []
				}).advice);
			}
			await message.send(FormatGui({
				isPrivate,
				bid,
				title: "灵田加速",
				content: md,
				footer: [{
					label: "灵田",
					command: "/灵田" + location.suffix
				}, ...preview.found ? [{
					label: "万宝楼",
					command: "/商店 万宝楼"
				}] : []]
			}));
			return;
		}
		const result = response.data.result;
		const overview = result.overview;
		if (!overview || result.snapshotError) {
			await fallback({
				...result,
				snapshotError: result.snapshotError?.trim() ? result.snapshotError : "灵田状态未获完整确认，请先查看当前状态，不重复原操作。"
			});
			return;
		}
		sendSelfCavePlotPage({
			title,
			bid,
			isPrivate,
			message,
			plots: presentBackendCavePlots(overview.plots),
			petCareCapacity: overview.petCareCapacity,
			batchActions: overview.batchActions,
			cultivationCostText: overview.cultivationCostText,
			leadText: result.message,
			treasureEffects: result.treasureEffects,
			advice: receiptAdvice(result.message),
			stasisFormation: overview.stasisFormation ?? void 0,
			selectedPlotIndex: location.selectedPlotIndex,
			showOperations: location.showOperations,
			page: location.page ?? cavePageForPlot(overview.plots.filter((plot) => plot.plotState !== "locked"), Number(args.plotIndex))
		});
	} catch (error) {
		if (error instanceof BackendAPIError && error.code === "ROBOT_RECEIPT_UNAVAILABLE") {
			await sendCaveCommandFallback({
				message: error.message,
				snapshotError: null
			}, bid, isPrivate, message, title);
			return;
		}
		logger.error(title + "失败:", error);
		await fallback({
			message: title + "结果未获完整确认，请先核对当前灵田与原回执。",
			snapshotError: null
		});
	}
});

//#endregion
export { res_default as default };