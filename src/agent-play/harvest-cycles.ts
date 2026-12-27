import { createHmac } from 'node:crypto';
import { getBackendConfig } from '../api/bot/config';
import type { requireCaveOverview } from '../api/bot/cave-command';

export type CaveView = ReturnType<typeof requireCaveOverview>;

export function harvestCycles(cave: CaveView) {
  return cave.plots
    .filter(p => p.isMature && p.capabilities.some(a => a.kind === 'harvest'))
    .sort((a, b) => a.plotIndex - b.plotIndex)
    .map(p => [p.plotIndex, p.plantedAt, p.matureAt]);
}

export function harvestRevision(cycles: ReturnType<typeof harvestCycles>) {
  if (!cycles.length || cycles.some(([, planted, mature]) => !planted || !mature)) { return; }

  return createHmac('sha256', getBackendConfig().robotAuthToken).update(JSON.stringify(['harvest', cycles])).digest('hex');
}
