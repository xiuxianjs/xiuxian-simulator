import { buildBubble } from "../../presentation/bubble.js";
import { createBackendRequestContext } from "../../../api/bot/context.js";
import "../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { parseMeridianView } from "../../../api/bot/meridian.js";
import "../../../api/index.js";
import { selects } from "../../config.js";
import { loadFinalBusiness } from "../../finalBusiness.js";
import App from "../../../response-apps/meditation/meridian/app.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/meditation/meridian/res.ts
/**
* 经络查看指令处理器
* 指令：/经络
*
* 查看 20 条经络的进度及加成效果
*/
var res_default = onResponse(selects, async (e) => {
	const [, next] = useEvent();
	const [message] = useMessage$1();
	const bid = e?.UserId;
	const isPrivate = e.isPrivate ?? false;
	const sendText = (text) => {
		message.send(buildBubble({
			isPrivate,
			bid,
			title: "经络",
			status: "fail",
			sections: [{ lines: [text] }]
		}));
	};
	const business = await loadFinalBusiness(e, next, "meridians.view", {}, parseMeridianView);
	if (business.handled) return;
	const uid = e.uid;
	const result = await App({
		load: business.load,
		uid,
		bid,
		request: createBackendRequestContext(e)
	});
	if (result.code === "LOAD_FAILED") {
		sendText(result.data.message);
		return;
	}
	const { data } = result;
	if (!data.success) {
		sendText(data.message);
		return;
	}
	const config = data.config;
	const sections = [];
	if (!data.allCompleted) {
		const lines = [
			`真气：${data.trueQi}`,
			`今日冲脉：${data.dailyPulseRemaining}次`,
			`基础 ${data.basePulseRemaining}/${config.DAILY_PULSE_MAX} · 额外 ${data.extraPulseRemaining}/${config.DAILY_EXTRA_PULSE_MAX}`
		];
		if (data.extraPulseBalance !== void 0) lines.push(`额外冲脉余额：${data.extraPulseBalance} 次`);
		sections.push({
			lines,
			actions: [{
				label: "服丹",
				command: "服用 真灵丹 1"
			}]
		});
	}
	if (data.allCompleted) sections.push({ lines: ["状态：已开放经脉全部圆满", `累计完成：${data.completedCount}/${config.TOTAL_COUNT}`] });
	else {
		const current = data.current;
		const phase = data.phases.find((item) => item.phase === current.phase);
		const lines = [
			`当前：${current.name}${current.category ? ` · ${current.category}` : ""} ${current.phaseIndex}/${phase?.totalCount}`,
			...current.description ? [`${current.phaseName}加成：${current.description}`] : [],
			`${data.progressBar} ${current.progress}/${current.requiredProgress}`,
			`消耗：${config.PULSE_QI_COST} 真气`,
			...!data.canPulse && data.pulseBlockedReason ? [data.pulseBlockedReason] : []
		];
		sections.push({
			lines,
			actions: data.showPulseButton ? [{
				label: "冲脉",
				command: "/冲脉"
			}] : void 0
		});
		if (data.next) sections.push({ lines: [`下一脉：${data.next.name} · ${data.next.phaseName}`, ...data.next.description ? [data.next.description] : []] });
		sections.push({ lines: data.phases.map((item) => {
			return `${item.unlocked ? item.completed ? "已完成" : "进行中" : "🔒 未解锁"} 第${item.phase}期 ${item.name} ${item.completedCount}/${item.totalCount}`;
		}) });
	}
	message.send(buildBubble({
		isPrivate,
		bid,
		title: data.allCompleted ? "经络 · 圆满" : `经络 · 第${data.currentPhase}期 ${data.currentPhaseName}`,
		sections,
		footer: [{
			label: "闭关",
			command: "/闭关"
		}]
	}));
});

//#endregion
export { res_default as default };