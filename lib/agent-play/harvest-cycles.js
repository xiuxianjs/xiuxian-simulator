import { getBackendConfig } from "../api/bot/config.js";
import { createHmac } from "node:crypto";

//#region src/agent-play/harvest-cycles.ts
function harvestCycles(cave) {
	return cave.plots.filter((p) => p.isMature && p.capabilities.some((a) => a.kind === "harvest")).sort((a, b) => a.plotIndex - b.plotIndex).map((p) => [
		p.plotIndex,
		p.plantedAt,
		p.matureAt
	]);
}
function harvestRevision(cycles) {
	if (!cycles.length || cycles.some(([, planted, mature]) => !planted || !mature)) return;
	return createHmac("sha256", getBackendConfig().robotAuthToken).update(JSON.stringify(["harvest", cycles])).digest("hex");
}

//#endregion
export { harvestCycles, harvestRevision };