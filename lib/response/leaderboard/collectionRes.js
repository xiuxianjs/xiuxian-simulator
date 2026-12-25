import { FormatGui } from "../../utils/messageHelper.js";
import { formatNumber } from "../../utils/formatHelper.js";
import { listBubble } from "../presentation/presets.js";
import "../presentation/index.js";
import { useMessage as useMessage$1 } from "../../utils/useMessage.js";
import { parseCollectionLeaderboard } from "../../api/schemas/collection-leaderboard-query.js";
import { selects } from "../config.js";
import { adviceRenderer } from "../feedbackRenderer.js";
import { runRobotBusiness } from "../robotBusiness.js";
import { backToRankings, rankingFeedbackMarkdown } from "./view.js";
import { logger, onResponse, useEvent } from "alemonjs";

//#region src/response/leaderboard/collectionRes.ts
const profession = (name) => (row) => [`等级：${name} ${row.level} 级`, `经验：${formatNumber(row.exp)}`];
const balanceFormat = new Intl.NumberFormat("zh-CN");
const wealth = (currency) => (row) => {
	if (row.hidden) return ["状态：余额已隐藏"];
	if (row.balance === void 0) throw new Error("排行榜缺少余额");
	return [`余额：${balanceFormat.format(BigInt(row.balance))} ${currency}`];
};
const guildMetric = (name, level = false) => (row) => [(level ? row.level + " 级 · " : "") + name + "：" + balanceFormat.format(BigInt(row.metric))];
const change = (row) => row.rankChange ? " · 较昨日" + (row.rankChange > 0 ? "↑" : "↓") + Math.abs(row.rankChange) : "";
const boards = {
	宗门实力榜: {
		operation: "leaderboard.guild-power",
		guild: true,
		score: guildMetric("总战力")
	},
	宗门天骄榜: {
		operation: "leaderboard.guild-elite",
		guild: true,
		score: guildMetric("前十战力")
	},
	宗门等级榜: {
		operation: "leaderboard.guild-level",
		guild: true,
		score: guildMetric("声望", true)
	},
	宗门声望榜: {
		operation: "leaderboard.guild-prestige",
		guild: true,
		score: guildMetric("声望")
	},
	宗门财富榜: {
		operation: "leaderboard.guild-wealth",
		guild: true,
		score: guildMetric("公共灵石")
	},
	宗门灵脉榜: {
		operation: "leaderboard.guild-vein",
		guild: true,
		score: guildMetric("灵脉等级")
	},
	宗门活跃榜: {
		operation: "leaderboard.guild-activity",
		guild: true,
		score: guildMetric("本周活跃")
	},
	宗门成长榜: {
		operation: "leaderboard.guild-growth",
		guild: true,
		score: guildMetric("战力净增长")
	},
	灵石榜: {
		operation: "leaderboard.spirit-stone",
		score: wealth("灵石")
	},
	灵晶榜: {
		operation: "leaderboard.spirit-crystal",
		score: wealth("灵晶")
	},
	锻造师榜: {
		operation: "leaderboard.forge",
		home: {
			label: "我的锻造",
			command: "/我的锻造"
		},
		score: profession("锻造")
	},
	宝录收藏榜: {
		operation: "leaderboard.baolu",
		home: {
			label: "天师宝录",
			command: "/天师宝录"
		},
		score: (row) => [`数量：已解锁 ${row.unlocked} 项`]
	},
	灵植师榜: {
		operation: "leaderboard.herbalist",
		home: {
			label: "灵药师",
			command: "/灵药师"
		},
		score: profession("灵植")
	},
	同届新秀榜: {
		operation: "leaderboard.newcomers",
		home: {
			label: "查看主线",
			command: "/查看主线"
		},
		score: (row) => [`星数：${row.score} 星`]
	},
	灵脉宗门榜: {
		operation: "leaderboard.spirit-war",
		home: {
			label: "选择战场",
			command: "/灵脉攻防战列表 1"
		},
		guild: true,
		score: (row) => [`积分：${row.score} 分`]
	},
	宗门主线榜: {
		operation: "leaderboard.guild-story",
		home: {
			label: "宗门主线",
			command: "/宗门主线"
		},
		guild: true,
		score: (row) => [row.level > 0 ? `今日通关：${row.score} 关 · 累计 ${row.level}/36` : `通关：${row.score} 关`, `进度：${row.progress / 100}%`]
	},
	竞技周榜: {
		operation: "leaderboard.spar",
		home: {
			label: "登天梯",
			command: "/登天梯"
		},
		score: (row) => [`战绩：独立胜场 ${row.score}`]
	},
	珍宝楼商誉榜: {
		operation: "leaderboard.merchants",
		home: {
			label: "珍宝楼",
			command: "/珍宝楼"
		},
		score: (row) => [`成交：${row.score} 位独立买家`]
	}
};
var collectionRes_default = onResponse(selects, async (e) => {
	const [, title = "", requestedPage, requestedBattlefield] = (e.MessageText?.trim().replace(/^[!！/#＃]\s*/u, "") ?? "").match(/^([^\s\d]+)(?:\s*(\d+|我的))?(?:\s+(\d+))?$/u) ?? [];
	const board = Object.hasOwn(boards, title) ? boards[title] : void 0;
	const [, next] = useEvent();
	if (!board || requestedPage === "我的" && !board.guild || requestedBattlefield && board.operation !== "leaderboard.spirit-war") {
		next();
		return;
	}
	const command = `/${title}`;
	const mine = requestedPage === "我的";
	const page = mine ? 1 : Math.min(board.guild ? 10 : 5, Math.max(1, Number(requestedPage ?? 1)));
	const battlefield = requestedBattlefield === void 0 ? void 0 : Math.min(32768, Math.max(1, Number(requestedBattlefield)));
	const [message] = useMessage$1();
	const frame = {
		isPrivate: e.isPrivate ?? false,
		bid: e.UserId,
		title,
		footer: [...board.home ? [[board.home]] : [], [...board.guild ? [{
			label: "宗门榜",
			command: "/排行榜 宗门榜"
		}] : [], backToRankings]]
	};
	try {
		const result = await runRobotBusiness(e, board.operation, {
			page,
			...battlefield === void 0 ? {} : { battlefield }
		}, (value) => parseCollectionLeaderboard(value, board.guild), next, adviceRenderer(async (reply) => {
			await message.send(FormatGui({
				...frame,
				content: rankingFeedbackMarkdown(reply),
				footer: [...reply.buttons.length ? [reply.buttons] : [], ...frame.footer]
			}));
		}));
		if (result.handled) return;
		const { items, gap, self, page: current, total, totalPages, scope, battlefield: field } = result.data;
		const mineCommand = command + (mine ? " 1" : " 我的") + (field ? " " + field : "");
		const selfItem = self ? {
			title: board.guild ? "我的宗门 · " + self.name : void 0,
			lines: [
				`${board.guild ? "本宗排名" : "我的排名"}：第 ${self.rank} 名${change(self)}`,
				...board.score(self),
				...gap ? ["距上一名：" + gap] : []
			]
		} : { lines: [board.guild ? "本宗暂未上榜" : "状态：当前未上榜"] };
		await message.send(listBubble({
			...frame,
			items: [
				...scope ? [{ lines: [`范围：${scope}`] }] : [],
				...!board.guild ? [selfItem] : [],
				...(mine ? [] : items).map((row) => {
					if (board.guild) return {
						title: ([
							"🥇",
							"🥈",
							"🥉"
						][row.rank - 1] ?? "第 " + row.rank + " 名") + " " + (row.name || "未知宗门"),
						suffix: board.score(row).join(" · ") + change(row),
						lines: []
					};
					return {
						title: row.name || (row.hidden ? "匿名道友" : "未知道友"),
						id: row.hidden ? void 0 : row.playerId,
						lines: [`排名：第 ${row.rank} 名`, ...board.score(row)]
					};
				}),
				...board.guild ? [selfItem] : [],
				...!mine && items.length === 0 ? [{ lines: ["状态：暂无排行数据"] }] : []
			],
			footer: board.guild ? [[
				{
					label: mine ? "查看榜单" : "我的排名",
					command: mineCommand
				},
				{
					label: "宗门榜",
					command: "/排行榜 宗门榜"
				},
				...board.home ? [board.home] : [],
				backToRankings
			]] : frame.footer,
			nav: !mine && totalPages > 1 ? {
				current,
				total: totalPages,
				count: total,
				command: `${command} {page}${field ? ` ${field}` : ""}`
			} : void 0
		}));
	} catch (error) {
		logger.error(`查询${title}失败`, error);
		await message.send(listBubble({
			...frame,
			items: [{ lines: ["状态：排行榜暂不可用，请稍后再试"] }]
		}));
	}
});

//#endregion
export { collectionRes_default as default };