import { getCommandErrorMessage } from "../../utils/commandError.js";
import { formatGameTime } from "../../utils/gameTime.js";
import { listBackendPublicTribulations, observeBackendPublicTribulation } from "../../api/bot/public-tribulation.js";

//#region src/response-apps/tribulation/public.ts
const pageSize = 5;
const viewLabels = {
	watch: "可观望",
	disrupt: "可捣乱"
};
const viewFilters = {
	全部: void 0,
	可观望: "watch",
	可捣乱: "disrupt"
};
const viewTitles = {
	watch: "劫云榜 · 可观望",
	disrupt: "劫云榜 · 可捣乱"
};
const viewEmptyTexts = {
	watch: "当前没有匹配的可观望渡劫事件。",
	disrupt: "当前没有匹配的可捣乱渡劫事件。"
};
const statuses = {
	opened: "已开启，准备中",
	preparing: "准备中",
	charging: "已确认，等待落雷",
	succeeded: "本次渡劫成功",
	failed: "本次渡劫失败",
	expired: "未开劫，确认已超时",
	evaded: "本次已主动暂避",
	cancelled: "本次已取消"
};
const time = (value) => formatGameTime(value);
const navigation = [{
	label: "劫云榜",
	command: "/劫云榜"
}, {
	label: "我的劫云",
	command: "/我的渡劫"
}];
function parsePublicTribulationCommand(text) {
	let command = text.trim().replace(/^[!！/#＃]/, "");
	if (/[\r\n]/.test(command)) return null;
	if (/^搜索劫云\s+/.test(command)) command = command.replace(/^搜索劫云\s+/, "劫云榜 1 ");
	const observed = command.match(/^观望渡劫\s+(\d+)$/);
	if (observed) {
		const eventId = Number(observed[1]);
		return Number.isSafeInteger(eventId) && eventId > 0 ? {
			kind: "observe",
			eventId
		} : null;
	}
	const list = command.match(/^劫云榜(?:\s+(\d+))?(?:\s+(全部|可观望|可捣乱))?(?:\s+(UID|道号)\s+(.+))?$/);
	if (!list) return null;
	const page = Number(list[1] ?? 1);
	if (!Number.isSafeInteger(page) || page <= 0 || !Number.isSafeInteger((page - 1) * pageSize + pageSize + 1)) return null;
	const filter = {};
	if (list[3] === "UID") {
		const playerId = Number(list[4]);
		if (!/^\d+$/.test(list[4]) || !Number.isSafeInteger(playerId) || playerId <= 0) return null;
		filter.playerId = playerId;
	} else if (list[3] === "道号") filter.name = list[4].trim();
	const view = list[2] ? viewFilters[list[2]] : void 0;
	return {
		kind: "list",
		page,
		filter,
		...view ? { view } : {}
	};
}
function listCommand(page, filter, view) {
	return `/劫云榜 ${page}${view ? ` ${viewLabels[view]}` : ""}${filter.playerId ? ` UID ${filter.playerId}` : filter.name ? ` 道号 ${filter.name}` : ""}`;
}
function eventSection(event, detail = false, viewerId) {
	const own = viewerId === event.playerId;
	const identifier = event.mid ? `MID ${event.mid}` : `UID ${event.playerId}`;
	const participationOpen = event.participationOpen && !own;
	const interactionOpen = event.interactionOpen && !own;
	return {
		lines: [
			...detail ? [
				`${event.name} · ${identifier}`,
				`${event.currentRealm} → ${event.targetRealm} · ${event.tribulationName}`,
				statuses[event.status]
			] : [`【${event.tribulationName}】${event.name}`, `${event.currentRealm} → ${event.targetRealm} · ${event.status === "charging" ? "待落雷" : event.status === "preparing" ? "待开劫" : statuses[event.status]}`],
			...event.strikeAt ? [`落雷：${time(event.strikeAt)}`] : [`开放：${time(event.opensAt)}`, ...event.deadline ? [`确认截止：${time(event.deadline)}`] : ["准备时间不限，尚未确认开始"]],
			...detail ? [
				`晋级需${event.requiredAttempts}次渡劫成功`,
				...event.disruption ? [`捣乱${event.disruption.count}人 · 捣乱来源增幅 +${event.disruption.attackBonusPercent}%（来源上限10%）`] : [],
				...participationOpen ? ["参与感悟可获修为，每日最多3场；实际到账受资格与存储上限限制，同场观望与捣乱共享奖励。"] : [],
				...interactionOpen ? ["捣乱：每人限一次，无物品或货币成本；每人贡献1%双攻击来源增幅，累计来源上限10%，品质奖励不变。最终攻击以落雷条件为准。"] : [],
				...interactionOpen && event.disruptionKarmaEnabled ? ["本次捣乱会计入本人后续渡劫因果，可能增加雷劫威力；具体增幅以本人开劫预览为准。"] : [],
				...own ? ["这是你的劫云，请前往我的劫云查看准备或结算。"] : []
			] : [...participationOpen ? ["观望或捣乱可获修为，每日最多3场，同场共享一次奖励；实际到账以参与回执为准。"] : [], ...interactionOpen ? ["捣乱会增强对方雷劫，并可能计入自身渡劫因果。"] : []]
		],
		buttons: detail ? [
			...own ? [{
				label: "查看我的劫云",
				command: "/我的渡劫"
			}] : [],
			...participationOpen ? [{
				label: "参与观望·即时感悟",
				command: `/参与观望 ${event.eventId}`
			}] : [],
			...interactionOpen ? [{
				label: "捣乱",
				command: `/捣乱渡劫 ${event.eventId}`
			}] : []
		] : [
			...own ? [{
				label: "我的劫云",
				command: "/我的渡劫"
			}] : [],
			...participationOpen ? [{
				label: "观望",
				command: `/参与观望 ${event.eventId}`
			}] : [],
			...interactionOpen ? [{
				label: "捣乱",
				command: `/捣乱渡劫 ${event.eventId}`
			}] : []
		]
	};
}
const dependencies = {
	list: listBackendPublicTribulations,
	observe: observeBackendPublicTribulation
};
async function runPublicTribulationCommand(text, bid, api = dependencies, viewerId) {
	const command = parsePublicTribulationCommand(text);
	if (!command) return {
		title: "劫云榜",
		sections: [{
			lines: ["劫云查询无效。"],
			buttons: navigation
		}]
	};
	try {
		if (command.kind === "observe") {
			const event = await api.observe(bid, command.eventId);
			return {
				title: `${event.name} · 渡劫观望`,
				sections: [eventSection(event, true, viewerId)],
				footer: [{
					label: "刷新",
					command: `/观望渡劫 ${event.eventId}`
				}, ...navigation]
			};
		}
		const events = await api.list(bid, {
			...command.filter,
			...command.view ? { filter: command.view } : {},
			offset: (command.page - 1) * pageSize,
			limit: 6
		});
		const sections = events.slice(0, pageSize).map((event) => eventSection(event, false, viewerId));
		return {
			title: command.view ? viewTitles[command.view] : "劫云榜",
			header: [
				{
					label: "全部劫云",
					command: listCommand(1, command.filter),
					selected: !command.view
				},
				{
					label: "可观望",
					command: listCommand(1, command.filter, "watch"),
					selected: command.view === "watch"
				},
				{
					label: "可捣乱",
					command: listCommand(1, command.filter, "disrupt"),
					selected: command.view === "disrupt"
				}
			],
			sections,
			emptyText: command.view ? viewEmptyTexts[command.view] : "当前没有匹配的可观望渡劫事件。",
			footer: [{
				label: "刷新",
				command: listCommand(command.page, command.filter, command.view)
			}, {
				label: "我的劫云",
				command: "/我的渡劫"
			}],
			...events.length || command.page > 1 ? { nav: {
				current: command.page,
				hasNext: events.length > pageSize,
				command: listCommand("{page}", command.filter, command.view)
			} } : {}
		};
	} catch (error) {
		return {
			title: "劫云查询未完成",
			sections: [{
				lines: [getCommandErrorMessage(error)],
				buttons: [{
					label: "重查原事件或列表",
					command: command.kind === "observe" ? `/观望渡劫 ${command.eventId}` : listCommand(command.page, command.filter, command.view)
				}, ...navigation]
			}]
		};
	}
}

//#endregion
export { parsePublicTribulationCommand, runPublicTribulationCommand };