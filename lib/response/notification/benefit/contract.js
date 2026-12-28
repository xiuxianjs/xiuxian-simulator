import { withNotificationTimeout } from "../../../notification/channel.js";
import { Ok, useGuild, useMember } from "alemonjs";

//#region src/response/notification/benefit/contract.ts
const validDates = (dates) => Array.isArray(dates) && dates.length === 7 && dates.every((d) => /^\d\d-\d\d$/.test(d));
const validPlayer = (p) => Number.isSafeInteger(p?.id) && typeof p.name === "string" && Array.isArray(p.active) && p.active.length === 7 && p.active.every((a) => typeof a === "boolean") && (!p.date || /^\d{4}-\d{2}-\d{2}$/.test(p.date));
function decodeBenefitPage(raw, kind) {
	const v = raw;
	if (!v || !Number.isSafeInteger(v.page) || !Number.isSafeInteger(v.pages) || v.page < 1 || v.page > v.pages) throw new Error("群主福利页码无效");
	const players = v.players ?? decode(raw).players ?? [];
	if (!Array.isArray(players) || players.length > 5) throw new Error("群主福利列表无效");
	const page = {
		page: v.page,
		pages: v.pages
	};
	if (kind === "players") {
		if (!validDates(v.dates) || !Number.isSafeInteger(v.remaining) || v.remaining < 0 || !players.every(validPlayer)) throw new Error("群主福利名单无效");
		return {
			...page,
			kind,
			players,
			dates: v.dates,
			remaining: v.remaining
		};
	}
	return {
		...page,
		kind,
		players: players.map((p) => {
			if (!Number.isSafeInteger(p?.id) || typeof p.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(p.date)) throw new Error("群主福利记录无效");
			return {
				id: p.id,
				date: p.date
			};
		})
	};
}
function decode(raw) {
	const v = raw;
	if (!v || ![
		v.members,
		v.registered,
		v.limit,
		v.used,
		v.remaining,
		v.nextLimit,
		v.nextActive,
		v.nextMembers,
		v.missingActive,
		v.missingMembers,
		v.page,
		v.pages
	].every((n) => Number.isSafeInteger(n) && n >= 0) || !validDates(v.dates) || !Array.isArray(v.active) || v.active.length !== 7 || !v.active.every(Number.isSafeInteger) || v.players !== void 0 && (!Array.isArray(v.players) || v.players.length > 5 || !v.players.every(validPlayer)) || v.reference !== void 0 && !/^r1_[a-z0-9]+_qb_[a-z0-9]+_[0-9a-f]{24}$/.test(v.reference)) throw new Error("群主福利数据无效");
	return v;
}
const groups = /* @__PURE__ */ new Map();
async function currentGroup(e, botId, privateChat) {
	const cacheKey = JSON.stringify([botId, privateChat ? e.UserId : e.DirectUserId ?? e.UserId]);
	const session = groups.get(cacheKey);
	const groupId = privateChat ? session?.id : e.Target?.scope === "group" ? e.Target.targetId : void 0;
	if (!groupId || privateChat && (!session || session.expires <= Date.now())) {
		groups.delete(cacheKey);
		return;
	}
	const context = {
		Platform: e.Platform,
		BotId: botId,
		Target: {
			platform: e.Platform,
			BotId: botId,
			scope: "group",
			targetId: groupId
		}
	};
	let role = privateChat ? session?.role : e.Role;
	if (!privateChat && !role) {
		const [member] = useMember(context);
		const info = await withNotificationTimeout(() => member.info({ userId: e.UserId }), 1e4);
		if (info.code !== Ok || !info.data?.Role || info.data.UserId !== e.UserId) throw new Error("群身份查询失败");
		role = info.data.Role;
	}
	if (role !== "owner") {
		if (session?.id === groupId) groups.delete(cacheKey);
		return false;
	}
	const [guild] = useGuild(context);
	const result = await withNotificationTimeout(() => guild.info(), 1e4);
	const members = result.data?.MemberCount;
	if (result.code !== Ok || result.data?.GuildId !== groupId || !members || !Number.isSafeInteger(members) || members < 1) throw new Error("群人数查询失败");
	if (privateChat) {
		if (!session || groups.get(cacheKey) !== session || session.expires <= Date.now()) return;
	} else {
		for (const [k, r] of groups) if (r.expires <= Date.now() || r.botId === botId && r.id === groupId) groups.delete(k);
		groups.set(cacheKey, {
			botId,
			id: groupId,
			role,
			expires: Date.now() + 9e5
		});
	}
	return {
		groupId,
		role,
		members
	};
}

//#endregion
export { currentGroup, decode, decodeBenefitPage };