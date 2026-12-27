import { commandText } from "../../utils/commandPrefix.js";
import { markdownButtonLabel } from "../../utils/buttonLabel.js";
import { buildBubble } from "../presentation/bubble.js";
import { useMessage as useMessage$1 } from "../../utils/useMessage.js";
import { parseItemDetail } from "../../api/bot/item-detail-queries.js";
import { detailRecoveryTips } from "../detailRecovery.js";
import { selects } from "../config.js";
import { loadFinalBusiness } from "../finalBusiness.js";
import App from "../../response-apps/itemDetail/app.js";
import { onResponse, useEvent } from "alemonjs";

//#region src/response/itemDetail/res.ts
/** 物品详情指令：通过名称查看物品/装备模板/功法模板信息 */
const COMMAND_PREFIX = /^(!|！|\/|#|＃)?物品详情\s*/;
function detailViewSections(facts) {
	const sections = [];
	let plainLines = [];
	const flush = () => {
		if (plainLines.length) {
			sections.push({
				plain: true,
				lines: [...plainLines]
			});
			plainLines = [];
		}
	};
	for (const block of facts.view) switch (block.kind) {
		case "text":
			plainLines.push(block.text ?? "");
			break;
		case "newline": break;
		case "quote":
			flush();
			sections.push({ lines: (block.text ?? "").split("\n") });
			break;
		case "source":
			flush();
			sections.push({
				lines: [block.text ?? ""],
				...block.command ? { actions: [{
					label: "前往",
					command: block.command
				}] } : {}
			});
	}
	flush();
	return sections;
}
var res_default = onResponse(selects, async (e) => {
	const [, next] = useEvent();
	const [message] = useMessage$1();
	const bid = e?.UserId;
	const isPrivate = e.isPrivate ?? false;
	const raw = (e.MessageText ?? "").trim().replace(COMMAND_PREFIX, "").trim();
	const input = raw;
	const match = input.match(/^(道具|材料|物品|装备|天工|功法)\s+(\d+)$/);
	const query = match ? {
		category: {
			道具: "item",
			材料: "item",
			物品: "item",
			装备: "equipment",
			天工: "profession_tool",
			功法: "skill_book"
		}[match[1]],
		entryId: Number(match[2])
	} : { name: input };
	const business = await loadFinalBusiness(e, next, "items.detail", query, (value) => parseItemDetail(value, query));
	if (business.handled) return;
	const uid = e.uid;
	const result = await App({
		load: business.load,
		bid,
		uid,
		rawInput: raw
	});
	const tipSections = (tips) => {
		return tips.map((tip) => ({
			lines: [tip.description],
			actions: [{
				label: tip.command.replace(/^\//, ""),
				command: tip.command
			}]
		}));
	};
	if (result.code === "NO_INPUT") {
		const sections = [{
			plain: true,
			lines: ["请输入物品名称"],
			actions: [{
				label: markdownButtonLabel("储物袋"),
				command: commandText("储物袋")
			}]
		}, ...tipSections(detailRecoveryTips("items.detail", "缺少参数"))];
		message.send(buildBubble({
			isPrivate,
			bid,
			title: "物品详情",
			sections
		}));
		return;
	}
	if (result.code === "LOAD_FAILED") {
		const sections = [{
			plain: true,
			lines: [result.data.message]
		}, ...tipSections(detailRecoveryTips("items.detail", "查询失败"))];
		message.send(buildBubble({
			isPrivate,
			bid,
			title: "物品详情",
			sections
		}));
		return;
	}
	const { itemRow, equipRow, professionToolRow, sbRow, facts } = result.data;
	let sections;
	if (itemRow) sections = detailViewSections(facts.item);
	else if (equipRow) sections = detailViewSections(facts.equipment);
	else if (professionToolRow) sections = detailViewSections(facts.profession_tool);
	else if (sbRow) sections = detailViewSections(facts.skill_book);
	else sections = [{
		plain: true,
		lines: [match ? `未找到${match[1]}模板（编号 ${match[2]}）` : "未找到匹配结果", "请检查名称是否正确"]
	}, ...tipSections(detailRecoveryTips("items.detail", "未找到模板"))];
	if (result.data.matches.length > 1) {
		const labels = {
			item: "物品",
			equipment: "装备",
			profession_tool: "天工",
			skill_book: "功法"
		};
		sections.push({
			plain: true,
			lines: ["存在跨分类同名模板，可按分类查看："]
		});
		for (const entry of result.data.matches) sections.push({
			lines: [`${labels[entry.category]}：${entry.name}（模板编号 ${entry.id}），此处查询模板信息，不代表本人持有该实例`],
			actions: [{
				label: `/物品详情 ${labels[entry.category]} ${entry.id}`.slice(1),
				command: `/物品详情 ${labels[entry.category]} ${entry.id}`
			}]
		});
	}
	message.send(buildBubble({
		isPrivate,
		bid,
		title: "物品详情",
		sections
	}));
});

//#endregion
export { res_default as default };