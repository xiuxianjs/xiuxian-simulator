import { buildBubble } from "../../presentation/bubble.js";
import "../../presentation/index.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { parseMarketCredibilityPanel } from "../../../api/bot/market-credibility.js";
import { selects } from "../../config.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/market/credibility/res.ts
/**
* 信誉分查询指令
* 指令：#信誉分 / #我的信誉
*/
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const bid = e?.UserId;
	const isPrivate = e.isPrivate ?? false;
	const [, next] = useEvent();
	const frame = {
		isPrivate,
		bid,
		title: "交易信誉",
		footer: [{
			label: "刷新信誉分",
			command: "/信誉分"
		}, {
			label: "返回珍宝楼",
			command: "/珍宝楼"
		}]
	};
	const sendFailure = async (text) => {
		await message.send(buildBubble({
			...frame,
			sections: [{ lines: ["状态：加载失败", text] }]
		}));
	};
	let loaded;
	try {
		loaded = await runRobotBusiness(e, "market.credibility", { projection: "bubble" }, parseMarketCredibilityPanel, next, async (reply) => {
			await sendFailure(reply.text);
		});
	} catch {
		await sendFailure("查询信誉分失败，请稍后再试。");
		return;
	}
	if (loaded.handled) return;
	const info = loaded.data;
	const qualification = info.isAboveThreshold ? "已达标" : "未达标，暂不可上架";
	const gap = !info.isAboveThreshold && info.gap !== void 0 ? " · 还差" + info.gap + "分" : "";
	const history = info.hasHistory === void 0 ? "变动记录加载失败" : info.hasHistory ? "已有信誉变动记录" : "暂无信誉变动记录";
	const usage = info.used === void 0 ? "今日用量加载失败" : `已用：${info.used} 次  剩余：${info.remaining} 次`;
	const penalty = info.cancelPenalty === void 0 ? "超限扣分规则加载失败" : `超限后每次扣${info.cancelPenalty}分基础分，最低0分`;
	await message.send(buildBubble({
		...frame,
		sections: [
			{ lines: [
				`当前信誉分：${info.totalScore} / ${info.maxScore}`,
				`稀有道具上架：${qualification}${gap}`,
				`信誉门槛：${info.threshold} 分${info.rareGradeLevel ? " · 品级" + info.rareGradeLevel + "及以上" : ""}`
			] },
			{
				title: "分数明细",
				lines: [
					`基础分：${info.baseScore}  活跃分：+${info.activityScore}`,
					`月卡加成：+${info.monthCardBonus}  VIP加成：+${info.vipBonus}`,
					"记录：" + history
				]
			},
			{
				title: "每日下架",
				lines: [
					`每日免信誉扣分撤单：${info.dailyFreeCancelLimit} 次`,
					usage,
					penalty
				]
			},
			{
				title: "提升信誉",
				lines: [
					"正常成交可提升基础分和活跃分",
					"活跃分随未交易时间递减",
					"避免频繁撤单和互倒交易"
				],
				actions: [{
					label: "查看交易记录",
					command: "/我的交易记录"
				}]
			}
		]
	}));
});

//#endregion
export { res_default as default };