import { isPrivateEvent } from "../../../utils/privateEvent.js";
import { FormatGui, addOptions } from "../../../utils/messageHelper.js";
import { createBackendRequestContext } from "../../../api/bot/context.js";
import { activeFeatureText } from "../../retiredFeatures.js";
import { useMessage as useMessage$1 } from "../../../utils/useMessage.js";
import { parseRechargePeriodicPacks } from "../../../api/bot/recharge-periodic-packs.js";
import { parseSpiritVein, parseTreasureDailyPacks } from "../../../api/bot/treasures.js";
import { selects } from "../../config.js";
import { trackFeatureOutcome } from "../../mwFeatureTrack.js";
import { runRobotBusiness } from "../../robotBusiness.js";
import { parseRobotRechargeCatalog } from "../../../api/bot/recharge-info.js";
import { buildDailyPackProductPage, buildRechargeProductCard, buildSpiritVeinProductBlock, dailyPackSku } from "../productView.js";
import { buildPeriodicPackFeedback, buildPeriodicPackProductPage } from "../periodicPackView.js";
import { handlePeriodicPackReset } from "../periodicPackReset.js";
import { showFirstRecharge } from "../firstRechargeInfo/res.js";
import { Format, logger, onResponse, useEvent } from "alemonjs";

//#region src/response/recharge/info/res.ts
/**
* 充值信息指令
* 展示充值套餐、实际奖励与权益
* 数据从 DB 读取，保证与后台配置一致
*/
var res_default = onResponse(selects, async (e) => {
	const [message] = useMessage$1();
	const bid = e?.UserId;
	const isPrivate = isPrivateEvent(e);
	const [, parentNext] = useEvent();
	const category = e.MessageText.trim().replace(/^[/#＃!！]?(?:充值说明|充值信息|充值)\s*/, "");
	const dailyCategory = /^(?:日礼包|每日礼包)(?:\s|$)/.test(category);
	const periodicCategory = /^(周礼包|月礼包)(?:\s|$)/.exec(category)?.[1];
	const periodicInput = periodicCategory ? category.split(/\s+/).slice(1) : [];
	const resetCommand = periodicCategory && ["重置", "确认重置"].includes(periodicInput[0]);
	const productCategory = [
		"道晶套餐",
		"月卡",
		"金手指",
		"优惠礼包",
		"灵脉租契"
	].find((name) => name === category);
	const selected = periodicCategory ?? (dailyCategory ? "日礼包" : productCategory);
	const pageTitle = dailyCategory ? "每日礼包" : selected ?? "充值";
	if ((dailyCategory || periodicCategory) && !isPrivate) {
		await message.send(FormatGui({
			isPrivate,
			bid,
			title: pageTitle,
			content: Format.createMarkdown().addText(resetCommand ? "礼包额度重置仅支持私聊，请在私聊中打开我的特权。" : `${dailyCategory ? "日礼包" : periodicCategory}仅支持私聊，请在私聊中发送 /充值 ${dailyCategory ? "日礼包" : periodicCategory}。`),
			bar: false
		}));
		return;
	}
	if (resetCommand) {
		await handlePeriodicPackReset(e, periodicCategory === "周礼包" ? "weekly" : "monthly", periodicInput, parentNext);
		return;
	}
	const startedAt = performance.now();
	let success = false;
	try {
		if (/^首充礼包(?:\s+\d+)?$/.test(category)) {
			success = await showFirstRecharge(e);
			return;
		}
		const response = await runRobotBusiness(e, "recharge.catalog", { private: isPrivate }, parseRobotRechargeCatalog, parentNext, async (reply) => {
			await message.send(FormatGui({
				isPrivate,
				bid,
				title: pageTitle,
				content: Format.createMarkdown().addText(activeFeatureText(reply.text)),
				footer: [{
					label: "返回权益",
					command: "/我的权益",
					autoEnter: false
				}]
			}));
		}, void 0, void 0, false);
		if (response.handled) return;
		const result = response.data;
		const md = Format.createMarkdown();
		const addPackage = (pkg, rewards = pkg.rewardParts, benefits = [], intro) => {
			const card = buildRechargeProductCard({
				heading: `${pkg.name} · ¥${pkg.yuan.toFixed(2)}${pkg.limitText}`,
				emphasis: pkg.doubleText.replace(/^\s*·\s*/u, "").trim() || void 0,
				intro,
				lines: [
					...benefits,
					...pkg.description ? [pkg.description] : [],
					...rewards.length ? [`奖励：${rewards.join("、")}`] : []
				],
				buttons: [{
					label: "查看支付",
					command: `/充值购买 ${pkg.id}`
				}]
			});
			md.absorb(card);
		};
		if (!selected) {
			const categories = [
				...isPrivate && result.genesis ? [[{
					label: "我的钱包",
					command: "/我的钱包"
				}, {
					label: "我的优惠券",
					command: "/我的优惠券"
				}]] : [],
				[{
					label: "道晶套餐",
					command: "/充值 道晶套餐"
				}],
				[
					{
						label: "月卡",
						command: "/充值 月卡"
					},
					{
						label: "金手指",
						command: "/充值 金手指"
					},
					{
						label: "灵脉租契",
						command: "/充值 灵脉租契"
					}
				],
				[
					{
						label: "日礼包",
						command: "/充值 日礼包"
					},
					{
						label: "周礼包",
						command: "/充值 周礼包"
					},
					{
						label: "月礼包",
						command: "/充值 月礼包"
					}
				],
				[...result.firstChargePackages.length ? [{
					label: "优惠礼包",
					command: "/充值 优惠礼包"
				}] : [], {
					label: "垂钓礼包",
					command: "/垂钓 礼包"
				}]
			];
			for (const row of categories) {
				addOptions(md, row.map((button) => ({
					...button,
					autoEnter: false
				})), void 0, false);
				md.addNewline();
			}
			if (!isPrivate) md.addText("说明：日、周、月礼包详情请在私聊查看。");
		}
		if (selected === "道晶套餐") {
			if (result.normalPackages.length) result.normalPackages.forEach((pkg) => addPackage(pkg, pkg.rewardParts, [], "简介：充值道晶，即时到账"));
			else md.addText("暂无套餐上架");
		}
		if (selected === "月卡") {
			if (result.monthCard) addPackage(result.monthCard.package, result.monthCard.instantRewards, result.benefitView.monthCardPrivilegeLines, "简介：每日灵晶与多项便利特权，30 日有效");
			else md.addText("月卡暂未开放");
		}
		if (selected === "金手指") {
			if (result.seclusionPass) addPackage(result.seclusionPass.package, result.seclusionPass.instantRewards, result.benefitView.seclusionPassPrivilegeLines, "简介：闭关、探索等修为加成与额外权益");
			else md.addText(result.benefitView.seclusionPassFallbackLine);
		}
		if (selected === "优惠礼包") {
			if (!result.firstChargePackages.length) md.addText("状态：暂无优惠礼包上架");
			result.firstChargePackages.forEach((pkg) => addPackage(pkg, pkg.rewardParts, [], "简介：限时优惠礼包"));
		}
		if (periodicCategory) {
			const period = periodicCategory === "周礼包" ? "weekly" : "monthly";
			const renderFeedback = async (reply) => {
				await message.send(FormatGui({
					isPrivate,
					bid,
					title: pageTitle,
					content: buildPeriodicPackFeedback(reply),
					...reply.nav ? { nav: {
						...reply.nav,
						autoEnter: false
					} } : {},
					footer: reply.buttons.map((button) => ({
						...button,
						autoEnter: false
					}))
				}));
			};
			renderFeedback.preservesAdvice = true;
			const loaded = await runRobotBusiness(e, "recharge.periodic-packs", { period }, parseRechargePeriodicPacks, parentNext, renderFeedback, createBackendRequestContext(e, "recharge.periodic-packs"), void 0, false);
			if (loaded.handled) return;
			if (loaded.data.period !== period) throw new Error("礼包周期响应不一致");
			md.absorb(buildPeriodicPackProductPage(loaded.data, periodicInput));
		}
		if (selected === "灵脉租契" || selected === "日礼包") {
			const loaded = selected === "灵脉租契" ? await runRobotBusiness(e, "spirit-vein.overview", {}, parseSpiritVein, parentNext, void 0, createBackendRequestContext(e, "spirit-vein.overview"), void 0, false) : await runRobotBusiness(e, "treasures.daily-packs", {}, parseTreasureDailyPacks, parentNext, void 0, createBackendRequestContext(e, "treasures.daily-packs"), void 0, false);
			if (loaded.handled) return;
			if (selected === "灵脉租契") md.absorb(buildSpiritVeinProductBlock(loaded.data));
			else {
				const input = category.split(/\s+/).slice(1);
				md.absorb(buildDailyPackProductPage(loaded.data, input.length > 1 ? void 0 : dailyPackSku(input[0])));
			}
		}
		if (!isPrivate && selected) md.addNewline().addText("说明：购买请在私聊操作。");
		await message.send(FormatGui({
			isPrivate,
			bid,
			title: pageTitle,
			content: md,
			keyboard: selected === "月卡" || selected === "金手指" ? [{
				label: selected + "详情",
				command: "/我的权益 " + selected,
				autoEnter: false
			}] : void 0,
			footer: selected ? [
				{
					label: "返回充值",
					command: "/充值",
					autoEnter: false
				},
				{
					label: "返回权益",
					command: "/我的权益",
					autoEnter: false
				},
				{
					label: "我的订单",
					command: "/我的订单",
					autoEnter: false
				}
			] : [
				{
					label: "首充奖励",
					command: "/充值 首充礼包",
					autoEnter: false
				},
				{
					label: "我的权益",
					command: "/我的权益",
					autoEnter: false
				},
				{
					label: "我的订单",
					command: "/我的订单",
					autoEnter: false
				}
			],
			bar: selected ? void 0 : false
		}));
		success = true;
	} catch (err) {
		logger.error("充值信息渲染失败", err);
		await message.send(FormatGui({
			isPrivate,
			bid,
			title: pageTitle,
			content: Format.createMarkdown().addText("状态：读取充值信息失败，请稍后重试"),
			footer: [{
				label: "返回权益",
				command: "/我的权益",
				autoEnter: false
			}, {
				label: "重试",
				command: selected ? "/充值 " + selected : "/充值",
				autoEnter: false
			}]
		}));
	} finally {
		trackFeatureOutcome(e, success, startedAt);
	}
});

//#endregion
export { res_default as default };