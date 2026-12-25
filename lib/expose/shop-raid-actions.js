import { boolean, fields, integer, list, object, text } from "./schema.js";
import { mutation, observation } from "./mutation.js";
import { choice, optionalFields, passthrough, positiveId } from "./gameplay-contract.js";
import { roundLines } from "../response/shopRaid/round.js";
import { ExposeError } from "alemonjs";

//#region src/expose/shop-raid-actions.ts
const cargo = list(object({
	category: text,
	quantity: integer,
	name: text,
	templateId: integer,
	currency: text,
	effectCode: text,
	returnBounty: boolean
}, [
	"name",
	"templateId",
	"currency",
	"effectCode",
	"returnBounty"
]));
const cardExtras = {
	...fields(boolean, "noPaidGuard canSoloRaid canClose canSupport myGuardMain nextNeedsMain autoReturn"),
	...fields(text, "raidPhase decisionUntil holdUntil closureAction"),
	...fields(integer, "returnBounty eligibleBounty holderId nextGuardSeat myGuardSeat nextGuardWage")
};
const card = object({
	id: integer,
	revision: integer,
	phase: text,
	grade: text,
	departureAt: text,
	arrivalAt: text,
	guardCount: integer,
	manifest: cargo,
	...cardExtras
}, [...Object.keys(cardExtras), "manifest"]);
const team = object({
	id: integer,
	crewId: integer,
	leaderId: integer,
	members: list(integer),
	revision: integer
}, ["crewId"]);
const crew = object({
	crew: team,
	crews: list(team),
	viewerId: integer
}, ["crew", "crews"]);
const boardExtras = {
	schedule: object({
		channel: boolean,
		windows: list(object({
			from: text,
			until: text
		}))
	}, ["windows"]),
	teams: list(team),
	...fields(text, "shopRaidBanUntil myParticipation participationStamp"),
	...fields(boolean, "teamsEnabled crewsEnabled myTeamLeader myTeamAutoReturn offeredAutoReturn"),
	...fields(integer, "myTeamId confirmedMembers pendingMembers myShare offeredShare")
};
const board = object({
	items: list(card),
	...boardExtras
}, Object.keys(boardExtras));
const attempt = object({
	attemptId: integer,
	convoyId: integer,
	state: text,
	actorId: integer,
	qiPaid: integer,
	currentConvoy: card,
	ordinary: optionalFields(fields(integer, "attackerId victimId experience victimExperience stoneReward crystalReward")),
	outcome: optionalFields({
		...fields(integer, "qiPaid cargoHolderId teamBattleId ordinaryLogId rounds"),
		rejectionReason: text,
		reportId: text,
		reversedLoot: boolean,
		attackWon: boolean
	})
}, [
	"outcome",
	"currentConvoy",
	"qiPaid",
	"ordinary"
]);
const guards = /* @__PURE__ */ new Map([["withdraw", "退出商运护卫"], ["opt-in", "递补商运主守"]]);
const crews = /* @__PURE__ */ new Map([
	["join", "加入"],
	["leave", "退出"],
	["disband", "解散"]
]);
const close = /* @__PURE__ */ new Map([
	["return", "归还"],
	["retain", "留用"],
	["abandon", "弃货"]
]);
const convoy = {
	convoyId: positiveId,
	revision: positiveId
};
const teamFields = {
	teamId: positiveId,
	teamRevision: positiveId
};
function checkTeam(i) {
	if (i.teamId === void 0 !== (i.teamRevision === void 0)) throw new ExposeError("INVALID_INPUT", "组队出战须同时提供原队伍编号和版本");
}
const teamArgs = (i) => i.teamId ? ` ${i.teamId} ${i.teamRevision}` : "";
const shopRaidActions = {
	get_status_effects: observation("查看我的状态及符箓剩余次数、额度与到期时间。", "status-effects.list", object({}), object({ items: list(object({
		code: text,
		id: integer,
		name: text,
		source: text,
		rateBps: integer,
		byUse: boolean,
		remainingUses: integer,
		remainingQuota: integer,
		expiresAt: text,
		startedAt: text,
		pending: boolean
	}, [
		"remainingUses",
		"remainingQuota",
		"byUse",
		"expiresAt",
		"pending"
	])) }), () => "/我的状态", passthrough),
	get_shop_raid_board: observation("万宝楼商运，查询商队、护卫、货物、分成、结案及原版本号。", "shop-raid.board", object({ convoyId: positiveId }, ["convoyId"]), board, (i) => "/商运" + (i.convoyId ? " " + i.convoyId : ""), passthrough, (i) => ({ convoyId: i.convoyId ?? 0 })),
	get_raid_crews: observation("查询打劫队及本人队伍。", "shop-raid.crew", object({}), crew, () => "/打劫队", passthrough, () => ({
		mode: "list",
		crewId: 0,
		memberId: 0
	})),
	create_raid_crew: mutation("创建打劫队。", "shop-raid.crew", object({}), crew, () => "/打劫队 创建", passthrough, () => ({
		mode: "create",
		crewId: 0,
		memberId: 0
	})),
	change_raid_crew: mutation("按明确指示加入、退出或解散打劫队，解散前须确认队伍。", "shop-raid.crew", object({
		mode: choice(...crews.keys()),
		crewId: positiveId
	}), crew, (i) => `/打劫队 ${crews.get(i.mode)} ${i.crewId}`, passthrough, (i) => ({
		...i,
		memberId: 0
	})),
	remove_raid_crew_member: mutation("玩家明确指定并确认移除打劫队成员。", "shop-raid.crew", object({
		crewId: positiveId,
		memberId: positiveId
	}), crew, (i) => `/打劫队 移除 ${i.crewId} ${i.memberId}`, passthrough, (i) => ({
		...i,
		mode: "kick"
	})),
	support_shop_raid_guard: mutation("使用原商队版本确认打劫队协守。", "shop-raid.crew", object(convoy), crew, (i) => `/打劫队 协守 ${i.convoyId} ${i.revision}`, passthrough, (i) => ({
		...i,
		mode: "support"
	})),
	prepare_shop_raid_crew: mutation("将打劫队准备为指定商运的临时队，随后刷新商运核对出战。", "shop-raid.crew", object({ convoyId: positiveId }), crew, (i) => `/组队抢商队 ${i.convoyId} 行动`, passthrough, (i) => ({
		...i,
		mode: "prepare"
	})),
	create_shop_raid_team: mutation("为指定商运创建临时队。", "shop-raid.team", object({ convoyId: positiveId }), optionalFields({
		team,
		card
	}), (i) => "/组队抢商队 " + i.convoyId, passthrough, (i) => ({
		...i,
		teamId: 0,
		mode: "create"
	})),
	change_shop_raid_team: mutation("加入或退出指定商运临时队。", "shop-raid.team", object({
		convoyId: positiveId,
		teamId: positiveId,
		mode: choice("join", "leave")
	}), optionalFields({
		team,
		card
	}), (i) => `/${i.mode === "join" ? "加入" : "退出"}商运临时队 ${i.convoyId} ${i.teamId}`, passthrough),
	confirm_shop_raid_participation: mutation("用原 participationStamp 确认玩家选择的只打或继续守。", "shop-raid.participation", object({
		convoyId: positiveId,
		teamId: positiveId,
		stamp: {
			type: "string",
			minLength: 32,
			maxLength: 32
		},
		mode: choice("hold", "fight")
	}), object({ mode: text }), (i) => `/确认商运出战 ${i.convoyId} ${i.teamId} ${i.stamp} ${i.mode === "hold" ? "继续守" : "只打"}`, passthrough, (i) => i, (i) => {
		if (!/^[0-9a-f]{32}$/.test(i.stamp)) throw new ExposeError("INVALID_INPUT", "请使用原出战凭据");
	}),
	shop_raid_team_share: mutation("提出商运归还分成，或在队员明确同意原方案后传 accept=true。不得代选自动归还。", "shop-raid.team-share", object({
		convoyId: positiveId,
		teamId: positiveId,
		memberId: positiveId,
		amount: positiveId,
		accept: boolean,
		autoReturn: boolean
	}, ["autoReturn"]), object({
		memberId: integer,
		amount: integer
	}), (i) => `/${i.accept ? "确认商运分成" : "商运归还分成"} ${i.convoyId} ${i.teamId} ${i.memberId} ${i.amount}${i.autoReturn ? " 自动归还" : ""}`, passthrough),
	confirm_shop_raid_guard: mutation("玩家确认商运席位、报酬和主守或助守后加入。", "shop-raid.guard", object({
		convoyId: positiveId,
		seat: {
			type: "integer",
			minimum: 1,
			maximum: 3
		},
		mainGuard: boolean
	}), board, (i) => `/确认商运护卫 ${i.convoyId} ${i.seat} ${i.mainGuard ? "主守" : "助守"}`, passthrough, (i) => ({
		...i,
		mode: "join"
	})),
	change_shop_raid_guard: mutation("退出商运护卫或递补主守。", "shop-raid.guard", object({
		convoyId: positiveId,
		mode: choice(...guards.keys())
	}), board, (i) => `/${guards.get(i.mode)} ${i.convoyId}`, passthrough, (i) => ({
		...i,
		seat: 0,
		mainGuard: false
	})),
	preview_shop_raid_fight: mutation("预览商运斗法的主守、阵容、真气与反夺风险。", "shop-raid.guard-preview", object(convoy), object({
		mainGuardId: integer,
		holderBattle: boolean,
		reverseEligible: boolean,
		defenders: list(integer),
		defenderStamp: text,
		baseQiCost: integer
	}, [
		"holderBattle",
		"defenders",
		"defenderStamp"
	]), (i) => `/预览商运斗法 ${i.convoyId} ${i.revision}`, passthrough),
	start_shop_raid: mutation("玩家明确指定后按商运原版本发起劫货。有玩家主守时先预览商运斗法。", "shop-raid.solo", object({
		...convoy,
		...teamFields
	}, ["teamId", "teamRevision"]), attempt, (i) => `/${i.teamId ? "组队抢商队" : "立即抢商队"} ${i.convoyId} ${i.revision}${teamArgs(i)}`, passthrough, (i) => i, checkTeam),
	confirm_shop_raid_fight: mutation("按原商运斗法预览和玩家明确确认的风险执行，保留原阵容凭据。", "shop-raid.solo", object({
		...convoy,
		...teamFields,
		mainGuardId: positiveId,
		defenderStamp: {
			type: "string",
			minLength: 16,
			maxLength: 16
		},
		reverseConfirmed: boolean
	}, [
		"teamId",
		"teamRevision",
		"defenderStamp"
	]), attempt, (i) => `/确认商运斗法 ${i.convoyId} ${i.revision} ${i.mainGuardId}${teamArgs(i)}${i.defenderStamp ? " 阵容" + i.defenderStamp : ""} ${i.reverseConfirmed ? "可反夺" : "仅保货"}`, passthrough, (i) => i, (i) => {
		checkTeam(i);
		if (i.defenderStamp !== void 0 && !/^[0-9a-f]{16}$/.test(i.defenderStamp)) throw new ExposeError("INVALID_INPUT", "阵容凭据无效");
	}),
	get_shop_raid_attempt: observation("按原尝试编号核对劫货进度及实际结算。", "shop-raid.solo-status", object({ attemptId: positiveId }), attempt, (i) => "/查看劫货进度 " + i.attemptId, passthrough),
	get_shop_raid_round: observation("查看指定商运战报回合。", "shop-raid.solo-status", object({
		attemptId: positiveId,
		round: positiveId
	}), object({
		round: integer,
		total: integer,
		lines: list(text)
	}), (i) => `/查看商运战报 ${i.attemptId} ${i.round}`, (data) => {
		const row = data;
		return {
			round: row.round,
			total: row.total,
			lines: roundLines(row)
		};
	}),
	confirm_shop_raid_close: mutation("展示原商队、货物及结案选项后按玩家确认的留用、归还或弃货执行。", "shop-raid.close", object({
		...convoy,
		action: choice(...close.keys())
	}), object({
		convoyId: integer,
		holderId: integer,
		action: text,
		settledAt: text,
		items: cargo,
		crystals: integer
	}, ["items"]), (i) => `/确认商运结案 ${i.convoyId} ${close.get(i.action)} ${i.revision}`, passthrough)
};

//#endregion
export { shopRaidActions };