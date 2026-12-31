import { buildBubble } from "../presentation/bubble.js";
import "../presentation/index.js";
import { useMessage } from "../../utils/useMessage.js";

//#region src/response/guildCompetition/teamDecision.ts
const referencePattern = /^r1_[a-z0-9]+_ct_[a-z0-9]+_[a-f0-9]{24}$/;
function decisionArgs(text, command, args) {
	const input = text.trim().replace(/^[!！/#＃]?/, "");
	const ref = input.slice(command.length).trim().match(/^确认\s+(\S+)$/)?.[1];
	if (ref && referencePattern.test(ref)) return { reference: ref };
	if (input.slice(command.length).trim().startsWith("确认")) return { reference: "invalid" };
	return {
		...args,
		preview: true
	};
}
function changes(value) {
	if (!Array.isArray(value) || !value.length || value.length > 6 || !value.every((row) => row && typeof row.name === "string" && Number.isSafeInteger(row.userId) && row.userId > 0 && [row.from, row.to].every((n) => Number.isInteger(n) && n >= 0 && n <= 6) && (row.from !== 0 || row.to !== 0))) throw new Error("队伍变化不完整");
	return value;
}
function teamPreview(value) {
	if (!value || typeof value !== "object" || !("outcome" in value) || value.outcome !== "preview") return;
	const quote = value.quote;
	if (!quote || typeof quote.reference !== "string" || !referencePattern.test(quote.reference) || !Number.isInteger(quote.size) || quote.size < 0 || quote.size > 6 || typeof quote.role !== "string" || !quote.role) throw new Error("队伍预览不完整");
	return {
		...quote,
		changes: changes(quote.changes)
	};
}
function lines(rows) {
	return rows.map((row) => {
		const name = (row.name.trim() ? row.name : "成员") + " #" + row.userId;
		const position = row.from && row.to ? `${row.from}号位 → ${row.to}号位` : row.from ? `移出${row.from}号位` : `加入${row.to}号位`;
		return name + " · " + position;
	});
}
function teamView(event, command) {
	const [message] = useMessage(event);
	const show = async (details, confirm) => {
		await message.send(buildBubble({
			title: "宗门大比 · " + command,
			bid: event.UserId,
			isPrivate: event.isPrivate ?? false,
			sections: [{
				lines: details,
				...confirm ? { actions: [{
					label: "确认操作",
					command: confirm
				}] } : {}
			}],
			footer: [[{
				label: confirm ? "取消并返回" : "返回大比",
				command: "/宗门大比"
			}], [{
				label: "返回宗门",
				command: "/我的宗门"
			}]]
		}));
	};
	return {
		show,
		preview: (quote) => {
			const confirm = "/" + command + " 确认 " + quote.reference;
			if ([...confirm].length > 80) throw new Error("确认编号无效");
			const impact = command.startsWith("添加") ? "参赛期间限制职位调整。" : command.startsWith("调整") ? "目标位置有人时交换出战位置。" : "移出后恢复职位调整权限。";
			return show([
				"状态：待确认",
				"操作权限：" + quote.role + " · 当前队伍 " + quote.size + "/6人",
				...lines(quote.changes),
				impact,
				"60秒内有效，取消不改变队伍。"
			], confirm);
		},
		result: (receipt, text) => {
			const data = receipt;
			const details = data.teamChanges === void 0 ? [] : lines(changes(data.teamChanges));
			if (data.teamSize !== void 0 && Number.isInteger(data.teamSize)) details.push("当前队伍：" + data.teamSize + "/6人");
			return show([
				"状态：操作成功",
				text,
				...details
			]);
		},
		failure: (text) => {
			const status = /确认.*(?:失效|无效|过期|不属于)|重新预览/.test(text) ? "确认失效" : /权限|位置|未报名|报名阶段|未加入|已满|已在|不在本宗门|队伍为空|暂无可添加/.test(text) ? "条件未达成" : "结果待核对";
			return show([
				"状态：" + status,
				text,
				...status === "结果待核对" ? ["请查看大比队伍核对结果。"] : []
			]);
		}
	};
}

//#endregion
export { decisionArgs, teamPreview, teamView };