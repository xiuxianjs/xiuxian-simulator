import { trackAlchemy } from "../../../analytics/index.js";
import { getCommandErrorMessage } from "../../../utils/commandError.js";
import { appendCompactTreasureEffects } from "../../treasureEffects.js";
import { sendMiddlewareReply } from "../../middlewareReply.js";
import { parseAlchemyV2Reply } from "../../../api/bot/alchemy-v2.js";
import { alchemyRetryCommand, normalizeAlchemyCommand } from "./commands.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { encyclopediaUrl, parseEncyclopediaLinkCommand } from "../../../utils/encyclopediaMessage.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/alchemy/v2/res.ts
const previewTargets = /* @__PURE__ */ new Map();
var res_default = onResponse(selects, async (event) => {
	const [, next] = useEvent();
	const originalText = event.MessageText;
	event.MessageText = normalizeAlchemyCommand(originalText ?? "");
	try {
		const result = await runRobotBusiness(event, "alchemy.v2", {}, parseAlchemyV2Reply, next);
		if (!result.handled) {
			const settlement = result.data.alchemySettlement;
			if (settlement && !settlement.replayed) {
				const { count, successCount, failedCount, exp } = settlement;
				trackAlchemy(event.uid, successCount > 0, {
					count,
					successCount,
					failedCount,
					exp
				});
			}
			const key = JSON.stringify([
				event.Platform,
				event.BotId,
				event.UserId,
				event.uid
			]);
			const command = event.MessageText ?? "";
			const panel = /^\/炼丹(?:\s+(丹方|记录|指引)(?:\s|$)|$)/.exec(command);
			const header = panel ? [
				{
					label: "职业",
					command: "/炼丹",
					selected: !panel[1],
					autoEnter: false
				},
				{
					label: "丹方",
					command: "/炼丹 丹方",
					selected: panel[1] === "丹方",
					autoEnter: false
				},
				{
					label: "记录",
					command: "/炼丹 记录",
					selected: panel[1] === "记录",
					autoEnter: false
				}
			] : void 0;
			if (header) {
				const guideTab = {
					label: "指引",
					command: "/炼丹 指引",
					selected: panel?.[1] === "指引",
					autoEnter: false
				};
				result.data.buttons = [guideTab, ...result.data.buttons.filter((button) => !header.some((tab) => tab.command === button.command) && button.command !== "/炼丹 指引")];
			}
			const preview = /^\/炼丹 预览 ([1-9]\d*) ([1-9]\d*)$/.exec(command);
			if (preview && Number(preview[2]) <= 1e3) {
				previewTargets.delete(key);
				previewTargets.set(key, {
					command,
					expires: Date.now() + 18e5
				});
				if (previewTargets.size > 256) previewTargets.delete(previewTargets.keys().next().value);
			}
			const target = previewTargets.get(key);
			if (target && target.expires <= Date.now()) previewTargets.delete(key);
			else if (target && /^\/炼丹 (?:天工|装备|卸下|补领天工|确认)(?:\s|$)/.test(command)) {
				if (!result.data.buttons.some((button) => button.label === "再次预览")) result.data.buttons = [{
					label: "返回原丹方预览",
					command: target.command
				}, ...result.data.buttons.filter((button) => button.label !== "返回丹方预览" && button.command !== target.command)];
			}
			await sendMiddlewareReply(event, result.data, "footer", false, (command) => {
				if (!command.startsWith("/图鉴详情 材料 ")) return;
				const target = parseEncyclopediaLinkCommand(command, true);
				return typeof target === "string" ? void 0 : encyclopediaUrl(target);
			}, header, appendCompactTreasureEffects);
		}
	} catch (error) {
		const confirmation = /^\/炼丹 确认 \S+$/.test(event.MessageText ?? "");
		const retry = alchemyRetryCommand(event.MessageText ?? "");
		await sendMiddlewareReply(event, {
			title: "炼丹",
			heading: "",
			text: confirmation ? "本次操作结果暂未确认。请重试原操作核对结果；若已完成，将返回原回执，不会重复扣料或扣款。" : getCommandErrorMessage(error),
			buttons: retry ? [{
				label: "重试原操作",
				command: retry
			}] : confirmation ? [] : [{
				label: "返回炼丹",
				command: "/炼丹"
			}],
			advice: []
		}, "footer");
	} finally {
		event.MessageText = originalText;
	}
});

//#endregion
export { res_default as default };