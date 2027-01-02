import { observeChatContacts } from "../api/bot/chat.js";
import { logger } from "alemonjs";
import { debounce } from "lodash-es";

//#region src/notification/chatContacts.ts
const observationKey = (item) => JSON.stringify([
	item.botId,
	item.kind.startsWith("group") ? "group" : "friend",
	item.kind.startsWith("group") ? item.groupId ?? "" : "",
	["group_allow", "group_block"].includes(item.kind) ? "permission" : ["group_join", "group_exit"].includes(item.kind) ? "presence" : "member",
	[
		"group_join",
		"group_exit",
		"group_allow",
		"group_block"
	].includes(item.kind) ? "" : item.memberId ?? item.openId,
	item.aliasId ? item.openId : ""
]);
const negative = (item) => [
	"removed",
	"group_leave",
	"group_exit",
	"group_block"
].includes(item.kind);
const newerObservation = (a, b) => {
	return a.occurredAt > b.occurredAt || a.occurredAt === b.occurredAt && (negative(a) || !negative(b) && !!a.aliasId);
};
var ChatContactObserver = class {
	send;
	now;
	pending = /* @__PURE__ */ new Map();
	running;
	disposed = false;
	overflow = false;
	schedule = debounce(() => {
		this.flush();
	}, 250, { maxWait: 1e3 });
	constructor(send = observeChatContacts, now = Date.now) {
		this.send = send;
		this.now = now;
	}
	observe(event, gameAction = false) {
		if (event.name !== "message.create" && event.name !== "private.message.create" && event.name !== "private.interaction.create" && event.name !== "interaction.create" && event.name !== "private.friend.add" && event.name !== "private.friend.remove" && event.name !== "member.remove" && event.name !== "guild.join" && event.name !== "guild.exit" && event.name !== "private.notice.create" && event.name !== "notice.create") return;
		if (this.disposed || event.Platform !== "qq-bot" || event.IsBot) return;
		const botId = event.Target?.BotId ?? event.BotId;
		const raw = event.value && typeof event.value === "object" ? event.value : {};
		const permission = (event.name === "private.notice.create" || event.name === "notice.create") && event.Notice?.type === "message-permission" ? event.Notice.enabled : void 0;
		const friend = event.name === "private.friend.add" || event.name === "private.friend.remove" || typeof permission === "boolean";
		const message = event.name === "message.create" || event.name === "private.message.create" || event.name === "private.interaction.create" || event.name === "interaction.create";
		if (message && (!gameAction || !Number.isSafeInteger(event.uid) || !(event.uid > 0))) return;
		const groupMember = event.name === "member.remove";
		const groupLifecycle = event.name === "guild.join" || event.name === "guild.exit";
		if (!friend && !message && !groupMember && !groupLifecycle) return;
		const scope = event.Target?.scope;
		const groupPermission = scope === "group" && typeof permission === "boolean";
		let kind;
		let openId;
		if (groupPermission) {
			kind = permission ? "group_allow" : "group_block";
			openId = "";
		} else if (groupLifecycle && scope === "group") {
			kind = event.name === "guild.exit" ? "group_exit" : "group_join";
			openId = "";
		} else if (friend || message && scope === "c2c") {
			kind = event.name === "private.friend.remove" || permission === false ? "removed" : "private";
			openId = scope === "c2c" ? event.Target?.targetId : event.DirectUserId ?? (typeof raw.openid === "string" ? raw.openid : event.UserId);
		} else if (scope === "group" && (message || groupMember)) {
			kind = event.name === "member.remove" ? "group_leave" : "group";
			openId = groupMember ? event.MemberId : event.DirectUserId ?? event.UserId;
		} else return;
		if (!botId || !openId && !groupLifecycle && !groupPermission) return;
		const knownTime = Number.isSafeInteger(event.OccurredAt) && (event.OccurredAt ?? 0) > 0;
		const item = {
			botId,
			openId: openId ?? "",
			bid: kind === "group" && !groupMember ? event.UserId ?? openId ?? "" : openId ?? "",
			kind,
			occurredAt: knownTime ? event.OccurredAt : this.now(),
			groupSeen: kind === "group",
			timeUnknown: !knownTime,
			...scope === "group" ? {
				groupId: event.Target?.targetId,
				memberId: groupLifecycle || groupPermission ? "" : groupMember ? event.MemberId : event.UserId
			} : {},
			...kind === "group" && !groupMember && event.DirectUserId && event.UserId && event.DirectUserId !== event.UserId ? { aliasId: event.UserId } : {}
		};
		const key = observationKey(item);
		const previous = this.pending.get(key);
		if (previous && !newerObservation(item, previous)) return;
		if (!previous && this.pending.size >= 100) {
			if (!this.overflow) logger.warn("玩家关系同步繁忙，跳过超出本批容量的观测");
			this.overflow = true;
			return;
		}
		this.pending.set(key, item);
		if (this.pending.size === 100) this.flush();
		else this.schedule();
	}
	async flush() {
		if (this.running || !this.pending.size || this.disposed) return this.running;
		this.schedule.cancel();
		const batch = Array.from(this.pending.values());
		this.pending.clear();
		this.overflow = false;
		this.running = this.send(batch).then((result) => {
			if (result?.items?.length !== batch.length) throw new Error("玩家关系回执不完整");
		}).catch(() => {
			logger.warn("玩家关系同步失败，将在后续游戏互动时更新");
		}).finally(() => {
			this.running = void 0;
			if (this.pending.size && !this.disposed) this.schedule();
		});
		await this.running;
	}
	async dispose() {
		this.disposed = true;
		this.schedule.cancel();
		this.pending.clear();
		await this.running;
	}
};
let observer = new ChatContactObserver();
const observeChatContact = (event, gameAction = false) => observer.observe(event, gameAction);
const resetChatContactObserver = async () => {
	await observer.dispose();
	observer = new ChatContactObserver();
};
const stopChatContactObserver = () => observer.dispose();

//#endregion
export { ChatContactObserver, observeChatContact, resetChatContactObserver, stopChatContactObserver };