import { getAppConfig } from "../utils/appConfig.js";
import { assertChannelRobotEvent, getBackendConfig } from "../api/bot/config.js";
import { reviewProgress, reviewTarget, startReview } from "./cultivation-review.js";
import { harvestCycles, harvestRevision } from "./harvest-cycles.js";
import { deadlineReport, meditationReport } from "./follow-diagnosis.js";
import { realmSignals, realmTasks } from "./realm-tasks.js";
import { BackendAPIError, requestBackend } from "../api/bot/client.js";
import { fetchBackendRobotIdentity } from "../api/bot/identity.js";
import { isGameEventEnabled } from "../utils/eventPolicy.js";
import { authorizedCaller, authorizedEvent, currentPlayer } from "../expose/access.js";
import { requireCaveOverview } from "../api/bot/cave-command.js";
import { realmProgress } from "./goal-review.js";
import { getCurrentEvent } from "alemonjs";
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from "node:crypto";

//#region src/agent-play/follow.ts
function followScope() {
	const { scope, channelMode, channelBotId } = getBackendConfig();
	return JSON.stringify([
		scope,
		channelMode,
		channelMode ? channelBotId : ""
	]);
}
const digest = (value) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const key = () => {
	const secret = getBackendConfig().robotAuthToken;
	if (!secret) throw new Error("未配置后台授权");
	return createHmac("sha256", secret).update("xiuxian.follow-goal.v1").digest();
};
function seal(grant, purpose = "") {
	const iv = randomBytes(12);
	const cipher = createCipheriv("aes-256-gcm", key(), iv);
	if (purpose) cipher.setAAD(Buffer.from(purpose));
	return Buffer.concat([
		iv,
		cipher.update(JSON.stringify(grant)),
		cipher.final(),
		cipher.getAuthTag()
	]).toString("base64url");
}
function open(value, purpose = "") {
	if (value.length > 4096) throw new Error("授权无效");
	const bytes = Buffer.from(value, "base64url");
	const cipher = createDecipheriv("aes-256-gcm", key(), bytes.subarray(0, 12));
	if (purpose) cipher.setAAD(Buffer.from(purpose));
	cipher.setAuthTag(bytes.subarray(-16));
	return JSON.parse(Buffer.concat([cipher.update(bytes.subarray(12, -16)), cipher.final()]).toString("utf8"));
}
function target(message) {
	const requested = reviewTarget(message);
	if (requested) return {
		...requested,
		topic: "review",
		automatic: false
	};
	if (/^\/目标跟进 (开启|观察) 闭关诊断$/u.test(message)) return {
		topic: "meditation",
		automatic: false,
		title: "闭关收益与真气上限诊断"
	};
	if (/^\/目标跟进 (开启|观察) 活动到期$/u.test(message)) return {
		topic: "deadlines",
		automatic: false,
		title: "限时活动到期提醒"
	};
	if (message === "/目标跟进 开启 突破" || message === "/目标跟进 观察 突破") return {
		topic: "realm",
		automatic: false,
		title: "提升一次境界"
	};
	if (message === "/目标跟进 开启 洞府") return {
		topic: "cave",
		automatic: false,
		title: "洞府成熟提醒"
	};
	if (message === "/目标跟进 托管 洞府 24小时") return {
		topic: "cave",
		automatic: true,
		title: "24 小时自动采收本人全部成熟灵田"
	};
	const match = /^\/目标跟进 开启 采购 (材料|功法) ([\p{L}\p{N}·]{1,50}) 不超过 ([1-9]\d{0,14})$/u.exec(message);
	if (!match) throw new Error("跟进条件无效");
	return {
		topic: "market",
		category: match[1] === "材料" ? "material" : "skill_book",
		name: match[2],
		limit: Number(match[3]),
		automatic: false,
		title: match[1] + " " + match[2] + " 单价 ≤ " + match[3] + " 灵晶"
	};
}
function trusted(context) {
	authorizedCaller(context);
	const callers = getAppConfig().expose?.allowed_callers;
	return callers === void 0 ? context.callerApp === "alemonjs-agent-link" : Array.isArray(callers) && callers.includes(context.callerApp);
}
function scopedOrder(context, confirmation) {
	const e = authorizedEvent(context);
	const match = /^\/目标跟进 (预览(?: [a-f0-9]{16})?|确认托管 [a-f0-9]{16}) 来源 (\S+) (托管 [^\r\n]+)$/u.exec(e.MessageText?.trim() ?? "");
	if (!trusted(context) || e.name !== "private.message.create" || !e.IsPrivate || e.IsBot || !e.BotId || !e.MessageId || e.ReplyId || e.MessageContent?.replyReferenceId || e._ForwardIds?.length || e.MessageMedia?.length || match?.[2] !== context.provider || confirmation && !match[1].startsWith("确认托管 ")) throw new Error("请本人核对委托来源和指令");
	const spec = target("/目标跟进 " + match[3]);
	if (!spec.automatic) throw new Error("不支持该委托");
	return spec;
}
async function previewDelegation(context) {
	const spec = scopedOrder(context, false);
	const { binding } = await currentBinding(context);
	return {
		binding,
		title: spec.title,
		action: "harvest-mature",
		budget: 0,
		durationMinutes: 1440
	};
}
function beginObservation(input, context) {
	const event = authorizedEvent(context);
	const match = /^\/目标跟进 联合观察 [a-f0-9]{16} ([1-9]|[12]\d|30)天 来源 (\S+) 本批成熟灵田$/u.exec(event.MessageText?.trim() ?? "");
	if (!trusted(context) || match?.[2] !== context.provider || !event.IsPrivate || event.name !== "private.message.create" || event.IsBot || !event.BotId || !event.MessageId || event.ReplyId || event.MessageContent?.replyReferenceId || event._ForwardIds?.length || event.MessageMedia?.length || !/^[a-f0-9]{64}$/u.test(input.revision)) throw Error("仅允许本人确认本批观察");
	return issue(context, {
		topic: "cave",
		automatic: false,
		title: "本批成熟灵田",
		observationRevision: input.revision
	}, Date.now() + Number(match[1]) * 864e5);
}
function begin(context) {
	const event = authorizedEvent(context);
	if (!trusted(context) || event.name !== "private.message.create" || !event.IsPrivate || event.IsBot || !event.BotId || !event.MessageId) throw new Error("限本人私聊");
	const text = event.MessageText?.trim() ?? "";
	const spec = text.startsWith("/目标跟进 确认托管 ") ? scopedOrder(context, true) : target(text);
	if (spec.topic === "review" && (event.ReplyId || event.MessageContent?.replyReferenceId || event._ForwardIds?.length || event.MessageMedia?.length)) throw new Error("复盘必须本人单独发送观察指令");
	if (spec.automatic && (event.ReplyId || event.MessageContent?.replyReferenceId || event._ForwardIds?.length || event.MessageMedia?.length)) throw new Error("托管必须本人单独发送授权指令");
	return issue(context, spec, Date.now() + (spec.automatic ? 1 : 30) * 864e5);
}
function planOptions(context) {
	const text = authorizedEvent(context).MessageText ?? "";
	const topics = [];
	const market = /采购 (材料|功法) [\p{L}\p{N}·]{1,50} 不超过 [1-9]\d{0,14}(?![\d.])/u.exec(text);
	if (market) topics.push(market[0]);
	if (/洞府/u.test(text)) topics.push("洞府");
	return { topics };
}
async function beginPlan(context) {
	const e = authorizedEvent(context);
	const match = /^\/目标跟进 确认 ([a-f0-9]{12}) ([1-9]|[12]\d|30)天 (观察|提醒) (.+)$/u.exec(e.MessageText?.trim() ?? "");
	if (!match || !trusted(context) || e.name !== "private.message.create" || !e.IsPrivate || e.IsBot || !e.BotId || !e.MessageId || e.ReplyId || e.MessageContent?.replyReferenceId || e._ForwardIds?.length || e.MessageMedia?.length) throw new Error("限本人单独确认");
	const topics = match[4].split("＋");
	if (topics.length > 3 || new Set(topics).size !== topics.length) throw new Error("无效范围");
	const specs = topics.map((t) => target("/目标跟进 开启 " + t));
	if (specs.some((spec) => spec.automatic)) throw new Error("计划只允许观察");
	const expires = Date.now() + Number(match[2]) * 864e5;
	const inspect = specs.flatMap((spec) => spec.topic === "market" && spec.category === "material" && spec.name ? [spec.name] : []);
	return { grants: await Promise.all(specs.map((spec) => issue(context, spec, expires, inspect))) };
}
async function issue(context, spec, expires, inspect) {
	const event = authorizedEvent(context);
	if (!event.BotId || !event.MessageId) throw new Error("缺少身份");
	const { uid, bid } = await currentPlayer(context);
	const grant = {
		...spec,
		...inspect?.length ? { inspect } : {},
		uid,
		bid,
		bot: event.BotId,
		caller: context.callerApp,
		source: event.MessageId,
		backend: followScope(),
		expires,
		anchor: ""
	};
	const plan = await project(grant, context.signal, "");
	if (!plan) throw new Error("缺少初始状态");
	return {
		authorization: seal(grant),
		binding: roleScope(grant),
		...spec.automatic ? { delegation: {
			action: "harvest-mature",
			budget: 0,
			scope: roleScope(grant)
		} } : {},
		title: spec.title,
		slot: spec.observationRevision ? "observe-cave-batch" : spec.topic === "market" ? digest([spec.category, spec.name]) : spec.topic,
		expires: grant.expires,
		automatic: grant.automatic,
		plan
	};
}
function restore(value, context) {
	const g = open(value);
	if (!trusted(context) || getCurrentEvent() || g.caller !== context.callerApp || g.expires <= Date.now() || g.backend !== followScope() || !isGameEventEnabled({ name: "private.message.create" })) throw new Error("授权失效");
	assertChannelRobotEvent({
		Platform: "qq-bot",
		BotId: g.bot
	});
	return g;
}
var BindingChanged = class extends Error {};
async function verify(value, context) {
	const g = restore(value, context);
	const identity = await fetchBackendRobotIdentity(g.bid, {
		requestId: digest([value, Date.now()]),
		signal: context.signal
	});
	if (identity.account.status !== "registered" || identity.account.playerId !== g.uid) throw new BindingChanged("绑定已变化");
	return g;
}
const targetQuery = (g) => {
	if (g.topic === "meditation" || g.topic === "deadlines") throw new Error("该授权只支持定期核对");
	return g.topic === "market" ? {
		topic: g.topic,
		category: g.category,
		name: g.name
	} : { topic: g.topic };
};
const wakePattern = /^[a-f0-9]{64}$/u;
async function waitForState(input, context) {
	const g = restore(input.authorization, context);
	if (!wakePattern.test(input.after)) throw new Error("版本无效");
	const state = await requestBackend(g.bid, "get_players_id_state_events", {
		path: { id: g.uid },
		query: {
			...targetQuery(g),
			after: input.after
		},
		signal: context.signal
	});
	if (state?.playerId !== g.uid || !state.wake || !wakePattern.test(state.wake)) throw new Error("等待不可用");
	return { changed: state.wake !== input.after };
}
function roleScope(g) {
	return createHmac("sha256", key()).update(JSON.stringify([
		g.backend,
		g.bot,
		g.bid,
		g.uid
	])).digest("hex");
}
async function project(g, signal, previous, cycles) {
	const path = { id: g.uid };
	if (g.topic === "meditation" || g.topic === "deadlines") {
		const purpose = digest(["diagnosis", g]);
		const last = previous ? open(previous, purpose) : void 0;
		const read = async () => g.topic === "meditation" ? meditationReport(await requestBackend(g.bid, "get_players_id_meditation_progress", {
			path,
			signal
		}), last?.sample) : deadlineReport(await requestBackend(g.bid, "get_players_id_limited_events", {
			path,
			signal
		}), Date.now());
		let report = await read();
		const signature = () => digest([report.sample?.start, report.findings.map((f) => f.key)]);
		const candidate = signature();
		if (report.findings.length && candidate !== last?.signature) {
			report = await read();
			if (report.findings.length && candidate !== signature()) throw new Error("诊断依据已变化");
		}
		const findings = report.findings.map((f) => digest([
			g.topic,
			report.sample?.start,
			f.key
		]));
		return {
			cursor: seal({
				sample: report.sample,
				signature: signature()
			}, purpose),
			findings,
			summary: report.summary,
			next: report.next,
			...report.validUntil ? { validUntil: report.validUntil } : {},
			operation: "",
			opportunity: "",
			done: false
		};
	}
	const query = targetQuery(g);
	const state = await requestBackend(g.bid, "get_players_id_state_events", {
		path,
		query,
		signal
	});
	if (state?.playerId !== g.uid || !state.revisions || typeof state.revisions !== "object") throw new Error("状态身份无效");
	if (g.topic === "review") {
		const revision = state.revisions["cultivation.settled"] ?? "";
		if (!g.review) {
			if (previous || g.dungeon === void 0) throw Error("复盘基准缺失");
			const forecast = await requestBackend(g.bid, "get_players_id_meditation_forecast", {
				path,
				query: g.dungeon ? { dungeonId: g.dungeon } : {},
				signal
			});
			const check = await requestBackend(g.bid, "get_players_id_state_events", {
				path,
				query,
				signal
			});
			if (check.playerId !== g.uid || !check.revisions || (check.revisions["cultivation.settled"] ?? "") !== revision) throw Error("推演期间发生结算");
			g.review = startReview(forecast, g.dungeon, check.review, revision, Date.now());
			g.expires = g.review.start + 6912e5;
		}
		const report = reviewProgress(g.review, state.review, revision, Date.now());
		return {
			...report,
			cursor: digest(report),
			wake: state.wake,
			operation: "",
			opportunity: ""
		};
	}
	const revisions = Object.entries(state.revisions).filter(([name]) => g.topic !== "realm" || realmSignals.has(name));
	const cursor = digest(revisions.sort());
	const base = {
		cursor,
		done: false,
		operation: "",
		opportunity: ""
	};
	if (state.wake && wakePattern.test(state.wake)) base.wake = state.wake;
	const scope = roleScope(g);
	if (g.topic === "market") {
		const resources = {
			scope,
			items: g.category === "material" ? [g.name] : [],
			wallet: "灵晶"
		};
		const purchase = state.lastPurchase ?? 0;
		if (!Number.isSafeInteger(purchase) || purchase < 0) throw new Error("成交记录无效");
		if (!g.anchor) g.anchor = String(purchase);
		if (purchase > Number(g.anchor)) return {
			...base,
			done: true,
			summary: "已经购入同类同名物品「" + g.name + "」。",
			next: "采购跟进已结束。"
		};
		const deadline = state.offer?.expiresAt;
		if (deadline !== void 0 && (!Number.isSafeInteger(deadline) || deadline <= 0)) throw new Error("挂单有效期无效");
		const item = deadline !== void 0 && deadline <= Date.now() ? void 0 : state.offer;
		if (item && (![
			item.id,
			item.quantity,
			item.price
		].every((n) => Number.isSafeInteger(n) && n > 0) || typeof state.affordable !== "boolean")) throw new Error("挂单数据无效");
		const opened = state.openedPrice ?? 0;
		if (base.wake) {
			const missed = Number.isSafeInteger(opened) && opened > 0 && opened <= g.limit && (!item || item.price > g.limit);
			base.trace = {
				token: digest(state.revisions["market.opened"] ?? ""),
				note: missed ? "曾出现限价内的「" + g.name + "」挂单，当前已无符合条件的挂单。" : ""
			};
		}
		if (g.inspect?.includes(g.name) && g.category === "material") {
			if (!item) base.obstacle = {
				code: "absent",
				evidence: "本次未查到本人可见的同名材料挂单"
			};
			else if (item.price > g.limit) base.obstacle = {
				code: "limit",
				evidence: "可见最低单价 " + item.price + " 灵晶，高于限价 " + g.limit
			};
			else if (!state.affordable) base.obstacle = {
				code: "balance",
				evidence: "当前余额不足以购买一件，单价 " + item.price + " 灵晶"
			};
		}
		if (!item || item.price > g.limit) return {
			...base,
			resources,
			summary: "暂无符合条件的可购买挂单。",
			next: "继续留意新挂单及锁定期结束。"
		};
		return {
			...base,
			resources: {
				...resources,
				price: item.price,
				...state.balance === void 0 ? {} : { balance: state.balance }
			},
			summary: "挂单 #" + item.id + " · " + item.price + " 灵晶/件 · 剩余 " + item.quantity + " 件",
			next: state.affordable ? "/选购 " + item.id + " 查看并核对价格，未购买。" : "当前灵晶不足一件，等待余额变化。",
			...state.affordable ? { preview: {
				label: "预览挂单",
				command: "/选购 " + item.id
			} } : {},
			...state.affordable && deadline !== void 0 ? {
				validUntil: deadline,
				contested: true
			} : {},
			opportunity: state.affordable ? String(item.id) : ""
		};
	}
	if (previous === cursor && g.topic === "realm") return;
	if (g.topic === "realm") {
		const current = await requestBackend(g.bid, "get_players_id_realm_overview", {
			path,
			signal
		});
		if (current?.playerId !== g.uid || !Number.isSafeInteger(current.realm.level) || !Number.isSafeInteger(current.realm.stageLevel) || !Number.isFinite(current.experience)) throw new Error("境界无效");
		const { level, stageLevel, name } = current.realm;
		if (!g.anchor) g.anchor = JSON.stringify([level, stageLevel]);
		const [start, stage] = JSON.parse(g.anchor);
		if (stageLevel > stage || stageLevel === stage && level > start) return {
			...base,
			tasks: [],
			done: true,
			summary: "已提升至" + name + "。",
			next: "本次提升目标已完成。"
		};
		const tasks = realmTasks(current);
		const progress = realmProgress(current);
		const pathInfo = current.breakthrough.nextRealm ? current.breakthrough : current.promotion;
		const items = !tasks.length || pathInfo.materialsHidden ? [] : (pathInfo.materials ?? []).filter((row) => !row.sufficient).map((row) => row.itemName);
		return {
			...base,
			...progress,
			resources: {
				scope,
				items
			},
			summary: tasks.length ? "当前" + name + "，修为 " + current.experience + "。" + tasks.slice(0, 3).map((t) => t.label + " · " + t.detail).join("，") : progress.summary,
			tasks,
			preview: {
				label: "查看境界",
				command: "/我的境界"
			},
			opportunity: current.breakthrough.canBreak ? "breakthrough" : current.promotion.canPromote ? "promotion" : ""
		};
	}
	const cave = requireCaveOverview(await requestBackend(g.bid, "get_players_id_cave_view", {
		path,
		signal
	}));
	const crops = harvestCycles(cave);
	if (g.observationRevision) {
		const revision = harvestRevision(crops);
		const current = crops.map((c) => digest(c));
		if (!g.anchor) {
			if (!revision || revision !== g.observationRevision) throw Error("原批次已变化");
			g.anchor = JSON.stringify(current);
		}
		if (crops.length && !revision) throw Error("批次信息不完整");
		const remaining = JSON.parse(g.anchor).filter((id) => current.includes(id)).length;
		return {
			...base,
			cursor: digest([cursor, remaining]),
			done: remaining === 0,
			summary: remaining ? "本批仍可采收 " + remaining + " 块。" : "原批次已不再可采收，未核实采收收益。",
			next: remaining ? "请查看灵田，自行决定是否采收。" : "本批观察已结束。"
		};
	}
	let nativeCovered = false;
	if (!g.automatic && crops.length) {
		const latest = await requestBackend(g.bid, "get_players_id_state_events", {
			path,
			query,
			signal
		});
		if (latest?.playerId !== g.uid) throw new Error("通知归属无效");
		const cycles = new Set(Array.isArray(latest.nativeCycles) ? latest.nativeCycles : []);
		nativeCovered = crops.every(([index, planted]) => typeof planted === "string" && cycles.has(index + ":" + Date.parse(planted)));
	}
	if (cycles) for (const [index, planted, mature] of crops) {
		if (typeof planted !== "string" || typeof mature !== "string" || !Number.isFinite(Date.parse(planted)) || !Number.isFinite(Date.parse(mature))) throw new Error("地块时间待核对");
		cycles.push(index + ":" + Date.parse(planted) + ":" + Date.parse(mature));
	}
	const operation = g.automatic && crops.length ? digest([g.source, crops]) : "";
	const alternatives = g.inspect?.flatMap((item) => {
		const matches = cave.plots.filter((p) => p.cropName === item && p.plotState === "cultivated");
		const ready = matches.find((p) => p.isMature && p.capabilities.some((a) => a.kind === "harvest"));
		const plot = ready ?? matches.find((p) => !p.isMature && p.remainingSeconds > 0 && !p.abnormalFlags);
		if (!plot) return [];
		return [{
			item,
			ready: !!ready,
			evidence: "灵田第 " + plot.plotIndex + " 块有同名作物「" + item + (ready ? "」，当前可采收" : "」，尚未成熟"),
			next: ready ? "先查看灵田并自行确认是否采收，到账后复核缺口。" : "先等已有作物成熟，同时保留限价观察。"
		}];
	});
	return {
		...base,
		...alternatives ? { alternatives } : {},
		nativeCovered,
		preview: {
			label: "查看灵田",
			command: "/灵田"
		},
		opportunity: !g.automatic && crops.length ? digest(crops) : "",
		summary: "已种植 " + cave.plantedCount + "，成熟 " + cave.matureCount + "，异常 " + cave.abnormalCount + "。",
		next: operation ? "按授权采收全部成熟灵田。" : cave.matureCount ? "请用 /灵田 查看成熟地块。" : cave.abnormalCount ? "请用 /灵田 查看异常。" : "继续等待成熟。",
		operation
	};
}
async function evaluate(input, context) {
	const grant = await verify(input.authorization, context).catch((error) => {
		if (error instanceof BindingChanged) return;
		throw error;
	});
	if (!grant) return { revoked: true };
	const plan = await project(grant, context.signal, input.cursor);
	return plan ? { plan } : {};
}
async function settlement(bid, uid, operation, signal) {
	const r = (await requestBackend(bid, "get_players_id_cave_plots_delegated_harvest_operation", {
		path: {
			id: uid,
			operation
		},
		signal
	}))?.receipt;
	if (r?.operation === operation && r.spent === 0 && Number.isSafeInteger(r.count) && r.count > 0 && Number.isSafeInteger(r.at) && r.at > 0 && typeof r.message === "string") return {
		operation,
		outcome: "completed",
		text: "已采收 " + r.count + " 块 · " + r.message,
		spent: r.spent
	};
	return {
		operation,
		outcome: "unknown",
		text: "未查到匹配的采收结算，禁止重做。"
	};
}
async function currentBinding(context) {
	const event = authorizedEvent(context);
	if (!event.IsPrivate || !event.BotId) throw new Error("限本人私聊");
	const { bid, uid } = await currentPlayer(context);
	return { binding: roleScope({
		backend: followScope(),
		bot: event.BotId,
		bid,
		uid
	}) };
}
async function reconcileHarvest(input, context) {
	const event = authorizedEvent(context);
	if (!event.IsPrivate || !event.BotId || !wakePattern.test(input.operation)) throw new Error("限本人私聊");
	const { bid, uid } = await currentPlayer(context);
	if (roleScope({
		backend: followScope(),
		bot: event.BotId,
		bid,
		uid
	}) !== input.scope) throw new Error("绑定已变化");
	return settlement(bid, uid, input.operation, context.signal);
}
async function execute(input, context) {
	const grant = await verify(input.authorization, context);
	const operation = input.operation;
	if (input.action !== "harvest-mature" || input.budget !== 0 || !grant.automatic || grant.topic !== "cave" || !wakePattern.test(operation)) throw new Error("未授权");
	const cycles = [];
	const plan = await project(grant, context.signal, "", cycles);
	const skipped = {
		operation,
		outcome: "skipped",
		text: "成熟地块已变化，本轮未采收。"
	};
	if (plan?.operation !== operation || Date.now() >= grant.expires) return skipped;
	context.signal.throwIfAborted();
	try {
		await requestBackend(grant.bid, "post_players_id_cave_plots_delegated_harvest", {
			path: { id: grant.uid },
			body: {
				operation,
				cycles,
				expires: grant.expires,
				budget: 0
			},
			requestId: operation,
			idempotencyKey: operation,
			signal: context.signal
		});
	} catch (e) {
		if (e instanceof BackendAPIError && e.status === 409 && e.message === "成熟地块已变化，请重新核对灵田") return skipped;
	}
	return settlement(grant.bid, grant.uid, operation, context.signal);
}

//#endregion
export { begin, beginObservation, beginPlan, currentBinding, evaluate, execute, planOptions, previewDelegation, reconcileHarvest, trusted, waitForState };