import { parseBackendTeamPendingApplications } from './queries';
import { parseBackendTeamWorkflow } from './social-workflows';

function pageRows(total: unknown, rows: unknown, requested: number) {
  if (typeof total !== 'number' || !Number.isSafeInteger(total) || total < 0 || !Array.isArray(rows)) {
    throw new Error('队伍申请响应不完整');
  }
  const current = Math.min(requested, Math.max(1, Math.ceil(total / 2)));

  if (rows.length !== Math.min(2, total - (current - 1) * 2)) {
    throw new Error('队伍申请分页不完整');
  }

  return { total, rows };
}

export function parseTeamApplicationPage(value: unknown, requested: number) {
  if (!value || typeof value !== 'object' || !('total' in value)) {
    return { ...parseBackendTeamPendingApplications(value), total: undefined };
  }
  const data = value as Record<string, unknown>;
  const { total, rows } = pageRows(data.total, data.applications, requested);

  if (!Number.isSafeInteger(data.teamId) || Number(data.teamId) <= 0 ||
    rows.some(item => !item || (item.userName !== null && typeof item.userName !== 'string') ||
      typeof item.createdAt !== 'string' || !Number.isFinite(Date.parse(item.createdAt)))) {
    throw new Error('队伍申请响应不完整');
  }

  return {
    ...parseBackendTeamPendingApplications({ ...data, applications: rows.map(item => ({ ...item, teamId: data.teamId })) }),
    total
  };
}

export function parseMyTeamApplicationPage(value: unknown, requested: number) {
  let total: number | undefined;
  let payload = value;

  if (value && typeof value === 'object' && !('records' in value)) {
    if ('lockedRealm' in value && typeof value.lockedRealm === 'string') {
      payload = { records: { realmName: value.lockedRealm, canUseSecondLayerFeature: false, isLeader: false, applications: [] } };
    } else if ('sent' in value && 'total' in value) {
      const page = pageRows(value.total, value.sent, requested);

      if (page.rows.some(item => !Number.isSafeInteger(item?.teamId) || item.teamId <= 0)) {
        throw new Error('队伍申请响应不完整');
      }
      total = page.total;
      payload = { records: { realmName: '', canUseSecondLayerFeature: true, isLeader: false, applications: page.rows } };
    } else if ('total' in value) {
      const pending = parseTeamApplicationPage(value, requested);

      total = pending.total;
      payload = { records: { realmName: '', canUseSecondLayerFeature: true, isLeader: true, applications: [] }, pending };
    }
  }
  const data = parseBackendTeamWorkflow(payload, 'applications');

  if (!('records' in data)) {
    throw new Error('队伍申请响应不完整');
  }

  return { ...data, total };
}
