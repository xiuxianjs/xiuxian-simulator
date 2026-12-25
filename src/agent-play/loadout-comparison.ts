type Result = { wins: number; losses: number };
type Comparison = {
  kind: string;
  recoverPath?: string;
  opponent: string;
  seedSet: string;
  samples: number;
  rounds: number;
  cost: number;
  current: Result;
  trial: Result;
  improved: number;
  regressed: number;
  overrides: { name: string; kind: string; slot: number; templateId: number }[];
};

const count = (n: number) => Number.isSafeInteger(n) && n >= 0;

export function comparisonFacts(raw: unknown) {
  const row = raw as Comparison;
  const costs = '只读模拟消耗为零，不换装。试战模板可能未持有，获取和养成成本未核实。';

  if (row?.kind === 'config' && row.recoverPath === '/稻草人 配装') {
    return {
      对照条件: '当前配装与本人的稻草人试战配装',
      推演结果: '试战配装沿用当前配置，没有可比较的替换项。',
      成本: '未消耗资源。',
      建议: '用 /稻草人 配装 选择想比较的模板，再推演。'
    };
  }
  const n = row?.samples;
  const valid = (r?: Result) => !!r && count(r.wins) && count(r.losses) && r.wins + r.losses === n;

  if (
    row?.kind !== 'comparison' ||
    row.opponent !== 'self_mirror' ||
    row.seedSet !== 'mirror-v1' ||
    row.rounds !== 20 ||
    row.cost !== 0 ||
    !count(n) ||
    !n ||
    n > 64 ||
    !valid(row.current) ||
    !valid(row.trial) ||
    !count(row.improved) ||
    !count(row.regressed) ||
    row.improved > row.current.losses ||
    row.regressed > row.current.wins ||
    row.trial.wins - row.current.wins !== row.improved - row.regressed ||
    !Array.isArray(row.overrides) ||
    !row.overrides.length ||
    !row.overrides.every(
      o => ['equipment', 'skill', 'artifact'].includes(o?.kind) &&
        count(o.slot) &&
        o.slot > 0 &&
        count(o.templateId) &&
        typeof o.name === 'string' &&
        !!o.name.trim() &&
        !/[\p{Cc}\p{Cf}<>@[\]`]/u.test(o.name)
    )
  ) {
    throw new Error('推演数据不完整，无法判断哪套更好。');
  }
  const choices =
    row.overrides
      .slice(0, 2)
      .map(o => o.name.slice(0, 12))
      .join('、') + (row.overrides.length > 2 ? '等' + row.overrides.length + '项' : '');
  const record = (r: Result) => r.wins + '胜' + r.losses + '负';
  const lead = row.improved - row.regressed;
  const advice =
    n < 64
      ? '样本不足，暂不推荐切换。'
      : !lead
        ? '两套胜场相同，暂无切换依据。'
        : (lead > 0 ? '试战配装' : '当前配装') + '在这组对照中多胜' + Math.abs(lead) + '场。';

  return {
    对照条件: '本人当前镜像防守，单人无灵宠，超时20回合判负。试战替换' + choices + '。',
    推演结果: '同种子各' + n + '场，当前' + record(row.current) + '，试战' + record(row.trial) + '。负转胜' + row.improved + '，胜转负' + row.regressed + '。',
    成本: costs,
    建议: advice + '仅代表该镜像样本，不能推断实战胜率。'
  };
}
