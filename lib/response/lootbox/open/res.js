import { buildBubble } from "../../presentation/bubble.js";
import { createBackendRequestContext } from "../../../api/bot/context.js";
import "../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { lootboxTreasureArgument, parseLootboxOpen } from "../../../api/bot/lootbox-open.js";
import { lootboxRecoveryTips } from "../../lootboxRecovery.js";
import { selects } from "../../config.js";
import { loadFinalBusiness } from "../../finalBusiness.js";
import App from "../../../response-apps/lootbox/open/app.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/lootbox/open/res.ts
/**
* 开启礼盒指令处理器
* 路由: /开启礼盒 {礼盒ID或名称} {数量?} {自选宝物ID?}
*
* 从玩家的 userLootboxes 中查找对应礼盒并开启
*/
const myBoxes = {
	label: "我的礼盒",
	command: "储物袋 礼盒",
	autoEnter: false
};
const response = onResponse(selects, async (e) => {
	const [, next] = useEvent();
	const [message] = useMessage$1();
	const bid = e?.UserId;
	const isPrivate = e.isPrivate ?? false;
	const uid = e.uid;
	const rawText = e.MessageText || "";
	const parts = rawText.replace(/^(!|！|\/|#|＃)?开启礼盒\s*/, "").trim().split(/\s+/);
	const count = parts[1] === void 0 ? void 0 : Number(parts[1]);
	let treasureId;
	function adviceSections(tips) {
		return tips.map((tip) => ({
			lines: [tip.description],
			actions: [{
				label: tip.command.replace(/^\//, ""),
				command: tip.command
			}]
		}));
	}
	if (parts[1] !== void 0 && !Number.isFinite(count)) {
		await message.send(buildBubble({
			isPrivate,
			bid,
			title: "开启礼盒",
			status: "fail",
			sections: [{
				lines: ["开启数量无法解析，请核对数量后再操作"],
				actions: [myBoxes]
			}, ...adviceSections(lootboxRecoveryTips("lootboxes.open", "数量无法解析"))]
		}));
		return;
	}
	try {
		treasureId = lootboxTreasureArgument(parts);
	} catch (error) {
		await message.send(buildBubble({
			isPrivate,
			bid,
			title: "开启礼盒",
			status: "fail",
			sections: [{
				lines: [error instanceof Error ? error.message : "自选宝物参数无效"],
				actions: [myBoxes]
			}]
		}));
		return;
	}
	const business = await loadFinalBusiness(e, next, "lootboxes.open", {
		lootboxName: parts[0],
		openCount: Number.isFinite(count) ? count : void 0,
		...treasureId === void 0 ? {} : { treasureId }
	}, parseLootboxOpen);
	if (business.handled) return;
	const result = await App({
		load: business.load,
		bid,
		uid,
		messageText: rawText,
		request: createBackendRequestContext(e)
	});
	if (result.code === "SELECT_TREASURE") {
		const batch = result.data.selection.kind === "treasure" ? 1 : Math.min(10, Math.max(1, Math.trunc(count ?? 1)));
		const artifact = result.data.selection.kind === "soul_artifact";
		const sections = [{
			title: result.data.lootboxName,
			lines: artifact ? [`五选一，预览不消耗。发送所选指令后消耗${batch}个礼盒，获得${batch}件同名法器。`] : result.data.selection.kind !== "treasure" ? [`选择同一种奖励，发送命令后消耗${batch}个礼盒。以下为本次合计。`] : ["自选一件完整宝物；已拥有的宝物也可选择。", "当前仅预览，尚未消耗宝盒。发送所选命令后消耗1个宝盒；不计入探索次数与保底。"]
		}];
		for (const choice of result.data.selection.choices) sections.push({
			lines: [choice.quantity ? `${choice.name} ×${choice.quantity * batch}` : choice.name],
			actions: [{
				label: artifact ? `选${choice.name}` : "选择",
				command: `开启礼盒 ${result.data.lootboxId} ${batch} ${choice.treasureId}`,
				autoEnter: false
			}]
		});
		await message.send(buildBubble({
			isPrivate,
			bid,
			title: artifact ? "自选本命物" : "宝盒自选",
			sections,
			footer: [{
				label: "返回礼盒",
				command: "/储物袋 礼盒",
				autoEnter: false
			}]
		}));
		return;
	}
	if (result.code === "NO_INPUT") {
		message.send(buildBubble({
			isPrivate,
			bid,
			title: "开启礼盒",
			sections: [{
				lines: ["请选择要开启的礼盒"],
				actions: [myBoxes]
			}]
		}));
		return;
	}
	if (result.code === "NOT_FOUND") {
		message.send(buildBubble({
			isPrivate,
			bid,
			title: "开启礼盒",
			status: "fail",
			sections: [{
				lines: ["未找到匹配礼盒"],
				actions: [myBoxes]
			}]
		}));
		return;
	}
	if (result.code === "NOT_OWNED") {
		message.send(buildBubble({
			isPrivate,
			bid,
			title: "开启礼盒",
			status: "fail",
			sections: [{
				lines: [`你没有【${result.data.lootboxName}】`],
				actions: [myBoxes]
			}]
		}));
		return;
	}
	if (result.code === "LOAD_FAILED") {
		message.send(buildBubble({
			isPrivate,
			bid,
			title: "开启失败",
			status: "fail",
			sections: [{
				lines: [result.data.message],
				actions: [myBoxes]
			}, ...adviceSections(lootboxRecoveryTips("lootboxes.open", result.data.message))]
		}));
		return;
	}
	message.send(buildBubble({
		isPrivate,
		bid,
		title: result.data.success ? "开启礼盒" : "开启失败",
		status: result.data.success ? "done" : "fail",
		sections: [{
			lines: [result.data.message],
			actions: [myBoxes]
		}]
	}));
});

//#endregion
export { response as default };