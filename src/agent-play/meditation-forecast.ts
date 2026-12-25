type Route = { days: number; sessionHours: number; settlements: number; hours: number; experience: number; qi: number; capped: boolean };
type Journey = { days: number; hours: number; experience: number; mentalReserved: number; baseStone: number; capped: boolean };
export type Forecast = { exploration?: { status: string; dungeonId: number; routes?: Journey[] }; start: string; active: boolean; routes: Route[] | null };

// Only a single explicit instance identifier can select a dungeon.
// Durations, realm levels and other numbers never become identifiers.
export function forecastDungeon(input: string) {
  if (!/秘境|探索/u.test(input)) { return; }
  const match = /秘境\s*[#＃]([1-9]\d{0,9})(?![\d.a-zA-Z])/u.exec(input);

  if (!match || input.match(/[#＃]/gu)?.length !== 1 || input.match(/秘境/gu)?.length !== 1 || /(?:别|不|无需|禁止).{0,8}(?:探索|秘境)/u.test(input)) { return null; }
  const id = Number(match[1]);

  return id <= 2147483647 ? id : null;
}

export function forecastFacts(raw: unknown, dungeonId?: number) {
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

  if (dungeonId) {
    const exploration = data.exploration;
    const unknown = (reason: string) => ({ 条件: reason, 七天: '未知', 三十天: '未知', 风险: '未代为探索或结算，不能据此比较收益。' });

    if (!exploration) { return unknown('当前服务未提供秘境推演。'); }
    if (exploration.dungeonId !== dungeonId) { throw Error('秘境编号不一致'); }
    if (exploration.status === 'active') { return unknown('已有进行中的探索，余量和收益待结算。'); }
    if (exploration.status === 'unavailable') { return unknown('该秘境或当前境界不适用。'); }
    const routes = exploration.routes;

    if (exploration.status !== 'projected' || !Array.isArray(routes) || routes.length !== 2) { throw Error('秘境推演不完整'); }
    const compare = (days: number) => {
      const row = routes.find(r => r?.days === days);

      if (
        row?.hours !== days * 8 ||
        typeof row.capped !== 'boolean' ||
        ![row.experience, row.baseStone, row.mentalReserved].every(x => Number.isSafeInteger(x) && x >= 0) ||
        !row.mentalReserved
      ) { throw Error('秘境推演数据无效'); }

      return (
        '打坐 ' +
        show(days, 8) +
        '；探索修为+' +
        row.experience +
        (row.capped ? '到顶' : '') +
        '、基础灵石+' +
        row.baseStone +
        '、预扣精力' +
        row.mentalReserved
      );
    };

    return {
      条件: data.start.slice(0, 10) + ' 服时零点起，打坐与秘境 #' + dungeonId + ' 分别每天8小时，按时结算，不突破、不买加速。',
      七天: compare(7),
      三十天: compare(30),
      风险: '假设每天精力充足，未计免耗返还及随机掉落。到顶可能溢出，在线耗时和突破概率未知。'
    };
  }
  const pair = (days: number) => '每日 ' + show(days, 8) + '；连续 ' + show(days, 120);

  return {
    条件: data.start.slice(0, 10) + ' 服时零点起，同一角色境界不变，零消费。每日8小时或连续打坐每5天结算，期末收尾。',
    七天: pair(7),
    三十天: pair(30),
    风险: '次数为结算次数。连续路线更晚入账，可能错过增益期限。假设准时操作、配置不变，在线耗时和突破概率未知。'
  };
}
