type Route = { days: number; sessionHours: number; settlements: number; hours: number; experience: number; qi: number; capped: boolean };
type Forecast = { start: string; active: boolean; routes: Route[] | null };

export function forecastFacts(raw: unknown) {
  const data = raw as Forecast;

  if (data?.active === true) {
    return { 条件: '正在打坐，本次收益与余量尚未结算。', 七天: '未知', 三十天: '未知', 风险: '本次结束后再推演，未代为结算。' };
  }
  const routes = data?.routes;

  if (
    data?.active !== false ||
    typeof data.start !== 'string' ||
    !/^\d{4}-\d\d-\d\dT00:00:00(?:Z|[+-]\d\d:\d\d)$/u.test(data.start) ||
    !Number.isFinite(Date.parse(data.start)) ||
    !Array.isArray(routes) ||
    routes.length !== 4
  ) {
    throw Error('缺少完整的推演快照');
  }
  const show = (days: number, sessionHours: number) => {
    const row = routes.find(r => r?.days === days && r.sessionHours === sessionHours);

    if (
      !row ||
      ![row.hours, row.settlements, row.experience, row.qi].every(n => Number.isSafeInteger(n) && n >= 0) ||
      typeof row.capped !== 'boolean' ||
      row.hours !== days * (sessionHours === 8 ? 8 : 24) ||
      row.settlements !== Math.ceil(row.hours / sessionHours)
    ) {
      throw Error('推演路线不完整');
    }

    return row.hours + '小时/' + row.settlements + '次，修为+' + row.experience + (row.capped ? '到顶' : '') + '、真气+' + row.qi;
  };
  const pair = (days: number) => '每日 ' + show(days, 8) + '；连续 ' + show(days, 120);

  return {
    条件: data.start.slice(0, 10) + ' 服时零点起，同一角色境界不变，零消费。每日8小时或连续打坐每5天结算，期末收尾。',
    七天: pair(7),
    三十天: pair(30),
    风险: '次数为结算次数。连续路线更晚入账，可能错过增益期限。假设准时操作、配置不变，在线耗时和突破概率未知。'
  };
}
