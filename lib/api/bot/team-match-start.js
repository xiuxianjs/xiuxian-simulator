import { repeatPresentationHeaders } from "./repeat-presentation.js";
import { requestBackend, writeContext } from "./client.js";

//#region src/api/bot/team-match-start.ts
function parseBackendTeamMatchStart(value) {
	if (!value || typeof value !== "object" || typeof value.targetLabel !== "string") throw new Error("进入匹配响应不完整");
	return { targetLabel: value.targetLabel };
}
function parseTeamMatchStartView(value) {
	const result = parseBackendTeamMatchStart(value);
	const data = value;
	const optionalSeconds = (field) => {
		if (field === void 0) return;
		if (!Number.isSafeInteger(field) || Number(field) < 0) throw new Error("进入匹配响应不完整");
		return Number(field);
	};
	const waitedSeconds = optionalSeconds(data.waitedSeconds);
	const timeoutSeconds = optionalSeconds(data.timeoutSeconds);
	if (!result.targetLabel.trim() || data.strategy !== void 0 && (typeof data.strategy !== "string" || !data.strategy.trim()) || timeoutSeconds === 0) throw new Error("进入匹配响应不完整");
	return {
		...result,
		waitedSeconds,
		timeoutSeconds,
		strategy: typeof data.strategy === "string" ? data.strategy : void 0
	};
}
async function startBackendMainlineMatch(bid, chapterNumber, stageNumber, request) {
	if (!bid) throw new Error("操作缺少平台身份");
	return parseBackendTeamMatchStart(await requestBackend(bid, "post_teams_match", {
		headers: repeatPresentationHeaders("匹配主线"),
		body: {
			mode: "mainline",
			chapterNumber,
			stageNumber
		},
		...writeContext(request)
	}));
}
async function startBackendDungeonMatch(bid, dungeonId, request) {
	if (!bid) throw new Error("操作缺少平台身份");
	return parseBackendTeamMatchStart(await requestBackend(bid, "post_teams_match", {
		headers: repeatPresentationHeaders("匹配秘境"),
		body: {
			mode: "dungeon",
			targetId: dungeonId
		},
		...writeContext(request)
	}));
}

//#endregion
export { parseBackendTeamMatchStart, parseTeamMatchStartView, startBackendDungeonMatch, startBackendMainlineMatch };