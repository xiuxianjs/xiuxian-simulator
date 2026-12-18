import { buildBubble } from "../../presentation/bubble.js";
import { withNotificationTimeout } from "../../../notification/channel.js";
import "../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { Ok, onResponse, useEvent, useGuild, useMember } from "alemonjs";

//#region src/response/notification/benefit/res.ts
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
	].every((n) => Number.isSafeInteger(n) && n >= 0) || !Array.isArray(v.dates) || v.dates.length !== 7 || !v.dates.every((d) => /^\d\d-\d\d$/.test(d)) || !Array.isArray(v.active) || v.active.length !== 7 || !v.active.every(Number.isSafeInteger) || v.players !== void 0 && (!Array.isArray(v.players) || v.players.length > 5 || !v.players.every((p) => Number.isSafeInteger(p.id) && typeof p.name === "string" && Array.isArray(p.active) && p.active.length === 7 && p.active.every((a) => typeof a === "boolean") && (!p.date || /^\d{4}-\d{2}-\d{2}$/.test(p.date)))) || v.reference !== void 0 && !/^r1_[a-z0-9]+_qb_[a-z0-9]+_[0-9a-f]{24}$/.test(v.reference)) throw new Error("群主福利数据无效");
	return v;
}
const groups = /* @__PURE__ */ new Map();
const home = {
	label: "返回福利",
	command: "/群主福利"
};
const players = {
	label: "注册玩家",
	command: "/群主福利 玩家 1"
};
const history = {
	label: "发放记录",
	command: "/群主福利 记录 1"
};
const displayName = (value) => value.replace(/[^\p{L}\p{N}·]/gu, "").slice(0, 16) || "道友";
function parse(text) {
	const parts = text.trim().replace(/^[/#＃!！]/, "").split(/\s+/);
	if (parts.length === 1) return { action: "home" };
	const [, cmd, arg] = parts;
	if (parts.length <= 3 && (cmd === "玩家" || cmd === "记录") && (!arg || /^[1-9]\d{0,7}$/.test(arg))) return {
		action: cmd === "玩家" ? "players" : "history",
		page: Number(arg || 1)
	};
	if (parts.length === 3 && cmd === "指定" && /^[1-9]\d{0,14}$/.test(arg)) return {
		action: "preview",
		userId: Number(arg)
	};
	if (parts.length === 3 && cmd === "确认" && /^r1_[a-z0-9]+_qb_[a-z0-9]+_[0-9a-f]{24}$/.test(arg)) return {
		action: "confirm",
		reference: arg
	};
}
function render(v, action, privateChat) {
	const common = {
		isPrivate: privateChat,
		bar: false
	};
	if (action === "players" || action === "history") {
		const roster = action === "players";
		const sections = (v.players ?? []).map((p) => roster ? {
			title: displayName(p.name),
			id: p.id,
			lines: [`活跃：${p.active.filter(Boolean).length}天 · ${p.active.flatMap((active, i) => active ? [v.dates[i].slice(3) + "日"] : []).join(" ") || "近7天未活跃"}`],
			actions: v.remaining ? [{
				label: "指定月卡",
				command: `/群主福利 指定 ${p.id}`
			}] : []
		} : {
			title: "月卡",
			id: p.id,
			lines: [`时间：${p.date}`]
		});
		return {
			...common,
			title: roster ? `本群注册 · ${v.dates[0]} 至 ${v.dates[6]}` : "月卡发放记录",
			sections: sections.length ? sections : [{ lines: [roster ? "状态：暂无本群注册玩家" : "状态：暂无发放记录"] }],
			nav: v.pages > 1 ? {
				current: v.page,
				total: v.pages,
				command: `/群主福利 ${roster ? "玩家" : "记录"} {page}`
			} : void 0,
			footer: [home]
		};
	}
	if (action === "preview" || action === "confirm") {
		if (!Number.isSafeInteger(v.recipient) || !Number.isSafeInteger(v.days) || (action === "preview" ? !v.reference || !v.name : !v.granted)) throw new Error("月卡结果无效");
		return {
			...common,
			title: v.granted ? "月卡已发放" : "确认赠送月卡",
			sections: [{
				title: displayName(v.name ?? "道友"),
				id: v.recipient,
				lines: [
					`权益：月卡 × ${v.days}天`,
					`本月剩余：${v.remaining}人`,
					v.granted ? "结果：已到账，重复确认不会再次发放" : "说明：占用本群1个名额，确认后不可撤回"
				]
			}],
			footer: v.granted ? [history, home] : [
				{
					label: "确认赠送",
					command: `/群主福利 确认 ${v.reference}`
				},
				players,
				home
			]
		};
	}
	const lines = [
		`群人数：${v.members}人 · 本群注册：${v.registered}人`,
		`今日活跃：${v.active[6]}人`,
		`本月名额：${v.limit}人 · 已发${v.used}人 · 剩余${v.remaining}人`
	];
	if (v.nextLimit) lines.push(`下一档：${v.nextLimit}人 · 群人数需${v.nextMembers}人，还差${v.missingMembers}人 · 日活需${v.nextActive}人，还差${v.missingActive}人`);
	lines.push("", "近7日活跃（含今天）", ...v.dates.map((d, i) => `${d}：${v.active[i]}人`), "", "统计：本群注册玩家每日成功使用游戏指令，每人计一次。每月1日重置名额。");
	if (!privateChat) lines.push("请在15分钟内私聊本机器人发送 /群主福利，选择玩家并确认赠送月卡。");
	return {
		...common,
		title: "群主福利",
		sections: [{ lines }],
		footer: privateChat ? [players, history] : void 0
	};
}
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
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const [, next] = useEvent();
	const privateChat = e.Target?.scope === "c2c";
	const botId = e.Target?.BotId ?? e.BotId;
	const tip = (text) => message.send(buildBubble({
		isPrivate: privateChat,
		bid: e.UserId,
		title: "群主福利",
		sections: [{ lines: [text] }],
		bar: false,
		footer: privateChat ? [home] : void 0
	}));
	const input = parse(e.MessageText ?? "");
	if (e.Platform !== "qq-bot" || !botId || !e.UserId || !privateChat && e.Target?.scope !== "group") {
		await tip("请先在 QQ 群内发送 /群主福利。");
		return;
	}
	if (!input) {
		await tip("请发送 /群主福利，从注册玩家中选择月卡领取人。");
		return;
	}
	const group = await currentGroup(e, botId, privateChat).catch(() => null);
	if (!group) {
		await tip(group === false ? "仅当前群主可以使用。" : group === null ? "暂时无法核实群身份或人数，请稍后重试。" : "请先在要管理的 QQ 群内发送 /群主福利，再回到私聊。");
		return;
	}
	if (!privateChat && input.action !== "home") {
		await tip("请私聊本机器人发送 /群主福利，查看名单或指定月卡。");
		return;
	}
	try {
		const result = await runRobotBusiness(e, "account.group-benefit", {
			...group,
			...input
		}, decode, next);
		if (!result.handled) await message.send(buildBubble({
			...render(result.data, input.action, privateChat),
			bid: e.UserId
		}));
	} catch {
		await tip(input.action === "confirm" ? "发放结果暂未确认，请先查看发放记录。" : "暂时无法查看群主福利，请稍后重试。");
	}
});

//#endregion
export { res_default as default };