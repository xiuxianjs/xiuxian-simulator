import {
  fishingBaits,
  fishingChums,
  isFishingBaitCurrency,
  validFishingDate,
  validFishingReference,
  validFishingEventID,
  validFishingWeek,
  type FishingInput,
  type FishingCurrency
} from '@src/api/bot/fishing';

type FishingRequest =
  | {
      operation:
        | 'fishing.query'
        | 'fishing.preview'
        | 'fishing.purchase'
        | 'fishing.start-current'
        | 'fishing.renew-current'
        | 'fishing.use-net-current'
        | 'fishing.stop-current'
        | 'fishing.configure'
        | 'fishing.contest-claim';
      input: FishingInput;
    }
  | { operation: 'fishing.confirm'; input: { ref: string } }
  | { operation: 'fishing.pack-checkout'; input: { sku: string } }
  | { operation: 'fishing.daily-supply'; input: { chumType?: string; date?: string } };
export type FishingCommand = FishingRequest | { error: string };
const currencies: Record<string, FishingCurrency> = {
  灵鳞钱: 'coin',
  灵石: 'stone',
  灵晶: 'crystal',
  道晶: 'dao',
  coin: 'coin',
  stone: 'stone',
  crystal: 'crystal',
  dao: 'dao'
};
const id = (value: string | undefined) => value !== undefined && /^[A-Za-z0-9_.:-]{1,64}$/.test(value);
const fishInstanceID = (value: string | undefined): value is string => /^ff_[0-9a-f]{32}$/.test(value ?? '');

export const fishInventoryRealms = ['凡物', '炼气', '筑基', '金丹', '元婴', '化神', '洞虚', '合体', '大乘', '仙'];
const fishInventoryFilter = (value: string | undefined) => {
  if (value === undefined || value === '全部') {
    return {};
  }
  const fishRealm = fishInventoryRealms.indexOf(value);

  return fishRealm >= 0 ? { fishRealm } : undefined;
};
const fishSpecies = (value: string) => {
  if (/^fishing_r[0-9]_[a-e]$/.test(value)) {
    return { speciesId: value };
  }

  return /^\p{Script=Han}{1,20}$/u.test(value) ? { speciesName: value } : undefined;
};
const packNames: Record<string, string> = {
  稳如老狗: 'steady_6',
  乘风逐浪: 'swift_18',
  潜渊寻珍: 'treasure_30',
  我全都要: 'all_50',
  筑基水域补给: 'pond_supply_2',
  金丹水域补给: 'pond_supply_3',
  元婴水域补给: 'pond_supply_4',
  化神水域补给: 'pond_supply_5',
  洞虚水域补给: 'pond_supply_6',
  合体水域补给: 'pond_supply_7',
  大乘水域补给: 'pond_supply_8',
  仙境水域补给: 'pond_supply_9'
};
const n = (value: string | undefined, minimum = 1, maximum = 2147483647) => {
  if (value === undefined || !/^[1-9]\d*$/.test(value)) {
    return undefined;
  }
  const parsed = Number(value);

  return Number.isSafeInteger(parsed) && parsed >= minimum && parsed <= maximum ? parsed : undefined;
};
const error = (example = '/垂钓 帮助'): FishingCommand => ({ error: `参数错误，请使用 ${example}。` });

/** Parse decimal kilograms without binary floating point or silent rounding. */
export function fishingWeightGrams(value: string | undefined): number | undefined {
  const match = /^(0|[1-9]\d*)(?:\.(\d{1,3}))?$/.exec(value ?? '');

  if (!match) {
    return undefined;
  }
  const grams = BigInt(match[1]) * 1000n + BigInt((match[2] ?? '').padEnd(3, '0'));

  return grams <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(grams) : undefined;
}

export function isFishingInventoryCommand(message: string): boolean {
  return /^\s*[/#＃]?(储物袋|物品详情|锁定|解锁|出售)\s+渔获(?:\s|$)/.test(message);
}

/** Only our exact domain entry is terminal; other packages keep their event. */
export function parseFishingCommand(message: string): FishingCommand | undefined {
  const match = /^\s*[/#＃]?(垂钓|(?:储物袋|物品详情|锁定|解锁|出售)\s+渔获|商店\s+渔市|渔获|钓具|渔市)(?:\s+(.*?))?\s*$/.exec(message);

  if (!match) {
    return undefined;
  }
  if ([...message.trim()].length > 80) {
    return error('长度不超过80字符的完整指令；确认凭据不得截断，请重新预览');
  }
  const [entry] = match[1].split(/\s+/);
  const args = match[2]?.split(/\s+/).filter(Boolean) ?? [];
  const [verb, ...values] = entry === '垂钓' ? args : [entry === '储物袋' ? '渔获' : entry === '商店' ? '渔市' : entry, ...args];
  const query = (view: FishingInput['view'], input: FishingInput = {}): FishingRequest => ({ operation: 'fishing.query', input: { view, ...input } });
  const preview = (kind: FishingInput['kind'], input: FishingInput = {}): FishingRequest => ({
    operation: kind === 'settings' || kind === 'use-chum' ? 'fishing.configure' : 'fishing.preview',
    input: { kind, ...input }
  });

  if (entry === '物品详情') {
    const [catchId, rawPage, rawReturnPage, rawRealm] = args;
    const page = rawPage === undefined ? 1 : n(rawPage);
    const returnPage = rawReturnPage === undefined ? 1 : n(rawReturnPage);
    const filter = fishInventoryFilter(rawRealm);

    return args.length <= 4 && fishInstanceID(catchId) && page && returnPage && filter
      ? query('fish', { catchId, page, returnPage, ...filter })
      : error('/物品详情 渔获 <完整鱼编号> [单尾列表页] [鱼种榜页] [原境界]');
  }
  if (entry === '锁定' || entry === '解锁') {
    return args.length === 1 && fishInstanceID(args[0])
      ? preview('fish-lock', { catchId: args[0], lock: entry === '锁定' })
      : error(`/${entry} 渔获 <完整鱼编号>`);
  }
  if (entry === '出售') {
    const [target, rawMin, rawMax] = args;

    if (target === '境界') {
      if (args.length === 1) {
        return query('sell-realm');
      }
      if (args.length === 2) {
        const page = n(rawMin);
        const fishRealm = fishInventoryRealms.indexOf(rawMin);

        if (page !== undefined) {
          return query('sell-realm', { page });
        }
        if (fishRealm >= 0) {
          return preview('sell-fish', { fishRealm });
        }
      }

      return error('/出售 渔获 境界 [页码或境界名]');
    }
    if (args.length === 1 && fishInstanceID(target)) {
      return preview('sell-fish', { fishIds: [target], preserveUpgrade: false });
    }
    const species = target === undefined || target === '全部' ? {} : fishSpecies(target);

    if (species && args.length <= 1) {
      return query('sell-range', species);
    }
    if (species && target !== '全部' && args.length === 2 && rawMin === '全部') {
      return preview('sell-fish', species);
    }
    const minWeightG = fishingWeightGrams(rawMin);
    const maxWeightG = fishingWeightGrams(rawMax);

    return species && args.length === 3 && minWeightG !== undefined && maxWeightG !== undefined && minWeightG <= maxWeightG
      ? preview('sell-fish-range', { ...species, minWeightG, maxWeightG })
      : error('/出售 渔获 <完整鱼编号>，或 /出售 渔获 境界，或 /出售 渔获 [鱼种或全部] [最低kg 最高kg]');
  }
  if (verb === '渔获') {
    const [target, rawPage, rawReturnPage, rawRealm] = values;
    const usage = '/储物袋 渔获 [页码]，或 /储物袋 渔获 <境界或鱼种> [页码]';

    if (target === undefined) {
      return query('species', { page: 1 });
    }
    if (target === '素材') {
      return values.length === 1 ? query('bag-materials') : error('/储物袋 渔获 素材');
    }
    const legacyPage = n(target);

    if (legacyPage !== undefined) {
      return values.length === 1 ? query('species', { page: legacyPage }) : error(usage);
    }
    const page = rawPage === undefined ? 1 : n(rawPage);
    const realm = fishInventoryFilter(target);

    if (realm) {
      return values.length <= 2 && page ? query('species', { page, ...realm }) : error(usage);
    }
    const species = fishSpecies(target);
    const returnPage = rawReturnPage === undefined ? 1 : n(rawReturnPage);
    const filter = fishInventoryFilter(rawRealm);

    return species && values.length <= 4 && page && returnPage && filter ? query('instances', { ...species, page, returnPage, ...filter }) : error(usage);
  }

  if (verb === '奇遇' || verb === '奇遇掉落') {
    return values.length === 0
      ? query(verb === '奇遇' ? 'boss' : 'boss-drops')
      : values.length === 1 && validFishingEventID(values[0])
        ? query(verb === '奇遇' ? 'boss' : 'boss-drops', { eventId: values[0] })
        : error(`/垂钓 ${verb} [奇遇编号]`);
  }
  if (verb === '奇遇奖励') {
    return values.length === 1 && validFishingEventID(values[0]) ? query('boss-rewards', { eventId: values[0] }) : error('/垂钓 奇遇奖励 <奇遇编号>');
  }
  if (verb === '奇遇战报') {
    const page = values[1] === undefined ? 1 : n(values[1]);

    return values.length >= 1 && values.length <= 2 && validFishingEventID(values[0]) && page
      ? query('boss-battle', { battleId: values[0], page })
      : error('/垂钓 奇遇战报 <战斗编号> [页码]');
  }
  if (verb === '挑战') {
    return values.length === 1 && validFishingEventID(values[0])
      ? { operation: 'fishing.preview', input: { kind: 'boss-challenge', eventId: values[0] } }
      : error('/垂钓 挑战 <奇遇编号>');
  }
  if (verb === '大赛' || verb === '赛奖') {
    const view = verb === '大赛' ? 'contest' : 'contest-rewards';

    return values.length === 0
      ? query(view)
      : values.length === 1 && validFishingWeek(values[0])
        ? query(view, { week: values[0] })
        : error(`/垂钓 ${verb} [周一日期YYYY-MM-DD]`);
  }
  if (verb === '鱼榜' || verb === '积分榜') {
    const species = verb === '鱼榜';
    const offset = species ? 1 : 0;
    const page = values[offset] === undefined ? 1 : n(values[offset]);
    const week = values[offset + 1];

    return values.length >= offset && values.length <= offset + 2 && (!species || id(values[0])) && page && (week === undefined || validFishingWeek(week))
      ? query(species ? 'contest-species' : 'contest-ranking', { ...(species ? { speciesId: values[0] } : {}), page, ...(week ? { week } : {}) })
      : error(`/垂钓 ${verb} ${species ? '<鱼种编号> ' : ''}[页码] [周一日期YYYY-MM-DD]`);
  }
  if (verb === '赛史') {
    const page = values[0] === undefined ? 1 : n(values[0]);

    return values.length <= 1 && page ? query('contest-history', { page }) : error('/垂钓 赛史 [页码]');
  }
  if (verb === '赛领奖') {
    return values.length === 1 && validFishingWeek(values[0])
      ? { operation: 'fishing.contest-claim', input: { week: values[0] } }
      : error('/垂钓 赛领奖 <周一日期YYYY-MM-DD>');
  }
  if (verb === '每日补给') {
    if (values.length === 0) {
      return { operation: 'fishing.daily-supply', input: {} };
    }
    const [action, name, date] = values;
    const chumType = Object.hasOwn(fishingChums, name) ? fishingChums[name as keyof typeof fishingChums] : undefined;

    return values.length === 3 && action === '领取' && chumType && validFishingDate(date)
      ? { operation: 'fishing.daily-supply', input: { chumType, date } }
      : error('/垂钓 每日补给，或 /垂钓 每日补给 领取 <窝料名> <日期YYYY-MM-DD>');
  }
  if (!verb) {
    return query('overview');
  }
  if (verb === '当前概率') {
    return values.length === 0 ? query('probabilities') : error('/垂钓 当前概率');
  }
  if (verb === '确认') {
    return values.length === 1 && validFishingReference(values[0])
      ? { operation: 'fishing.confirm', input: { ref: values[0] } }
      : error('/垂钓 确认 <原预览的完整引用>');
  }
  if (verb === '状态') {
    return values.length === 0 ? query('overview') : error();
  }
  if (verb === '材料' || verb === '回收材料') {
    if (values.length === 0) {
      return query('materials');
    }
    if (verb === '材料') {
      const page = n(values[0]);

      return values.length === 1 && page ? query('materials', { page }) : error('/垂钓 材料 [页码]');
    }
    const material = ({ 水灵砂: 'water_sand', 凝波晶: 'wave_crystal', 镇海髓: 'sea_marrow' } as Record<string, string>)[values[0]];
    const sku = material ? `material:${material}` : /^material:(water_sand|wave_crystal|sea_marrow)$/.test(values[0]) ? values[0] : undefined;

    if (sku && values.length === 1) {
      return query('materials', { sku });
    }
    const quantity = n(values[1], 1, Number.MAX_SAFE_INTEGER);

    return sku && values.length === 2 && quantity ? preview('sell-material', { sku, quantity }) : error('/垂钓 回收材料 <水灵砂|凝波晶|镇海髓> [份数]');
  }
  if (verb === '战报' && /^fs_[0-9a-f]{32}$/.test(values[0] ?? '')) {
    const page = values[1] === undefined ? 1 : n(values[1]);

    return values.length <= 2 && page ? query('history', { sku: 'session', sessionId: values[0], page }) : error('/垂钓 战报 <原会话编号> [页码]');
  }
  if (verb === '战报' && /^fc_[0-9a-f]{32}$/.test(values[0] ?? '')) {
    const page = values[1] === undefined ? undefined : n(values[1]);

    return values.length <= 2 && (values[1] === undefined || page !== undefined)
      ? query('cast', { castId: values[0], ...(page === undefined ? {} : { page }) })
      : error('/垂钓 战报 <原竿次编号> [页码]');
  }
  if (verb === '渔获记录') {
    const page = values[0] === undefined ? 1 : n(values[0]);
    const sessionId = values[1];

    return values.length <= 2 && page && (sessionId === undefined || /^[A-Za-z0-9_.:-]{1,40}$/.test(sessionId))
      ? query('history', { sku: 'fish', page, ...(sessionId === undefined ? {} : { sessionId }) })
      : error('/垂钓 渔获记录 [页码] [原会话编号]');
  }
  if (verb === '记录') {
    const [category = '全部', pageToken] = values;
    const categories = { 全部: 'records-all', 鱼类: 'records-fish', 其他: 'loot' } as const;
    const sku = Object.hasOwn(categories, category) ? categories[category as keyof typeof categories] : undefined;
    const page = pageToken === undefined ? 1 : n(pageToken);

    return values.length <= 2 && sku && page ? query('history', { sku, page }) : error('/垂钓 记录 [全部|鱼类|其他] [页码]');
  }
  if (verb === '捕灵网') {
    return values.length === 0 ? { operation: 'fishing.use-net-current', input: {} } : error('/垂钓 捕灵网');
  }
  if (verb === '继续垂钓') {
    const [sessionId, duration] = values;
    const hours = n(duration, 1, 12);

    return values.length <= 2 && /^fs_[0-9a-f]{32}$/.test(sessionId) && (duration === undefined || hours !== undefined)
      ? { operation: 'fishing.renew-current', input: { sessionId, ...(hours ? { hours } : {}) } }
      : error('/垂钓 继续垂钓 <原会话编号> [1至12小时]');
  }
  if (verb === '渔具' || verb === '用网') {
    if (verb === '渔具' && values.length === 1 && values[0] === '水域') {
      return query('tools', { sku: 'water' });
    }
    const waterLevel = values.length === 0 || ['当前', '默认', '0'].includes(values[0]) ? 0 : n(values[0], 1, 9);

    return values.length <= 1 && waterLevel !== undefined
      ? verb === '渔具'
        ? query('tools', { waterLevel })
        : preview('use-net', { waterLevel, quantity: 1 })
      : error(`/垂钓 ${verb} [水域1-9]`);
  }
  if (verb === '赐福') {
    if (values.length === 0) {
      return query('blessing');
    }
    if (values.length === 1 && ['总览', 'overview'].includes(values[0])) {
      return query('blessing', { sku: 'overview' });
    }
    const labels = ['凡物', '炼气', '筑基', '金丹', '元婴', '化神', '洞虚', '合体', '大乘', '仙'];
    const realm = /^[0-9]$/.test(values[0]) ? Number(values[0]) : labels.indexOf(values[0]);

    return values.length === 1 && realm >= 0 && realm <= 9 ? query('blessing', { blessingRealm: realm }) : error('/垂钓 赐福 [总览|境界0-9]');
  }
  if (['待入袋', '钓具', '鱼谱', '战报', '杂获'].includes(verb)) {
    const page = values[0] === undefined ? 1 : n(values[0]);

    if (values.length > 1 || page === undefined) {
      return error(`/垂钓 ${verb} <页码>`);
    }
    const views = { 待入袋: 'pending', 钓具: 'gear', 鱼谱: 'catalog', 战报: 'history', 杂获: 'history' } as const;
    const view = views[verb as keyof typeof views];

    return query(view, { page, ...(verb === '杂获' ? { sku: 'loot' } : {}) });
  }
  if (verb === '鱼种') {
    const page = values[1] === undefined ? 1 : n(values[1]);
    const returnPage = values[2] === undefined ? 1 : n(values[2]);

    return values.length >= 1 && values.length <= 3 && id(values[0]) && page && returnPage
      ? query('instances', { speciesId: values[0], page, returnPage })
      : error('/垂钓 鱼种 <鱼种编号> [实例页] [鱼种页]');
  }
  if (verb === '鱼') {
    const page = values[1] === undefined ? 1 : n(values[1]);
    const returnPage = values[2] === undefined ? 1 : n(values[2]);

    return values.length >= 1 && values.length <= 3 && id(values[0]) && page && returnPage
      ? query('fish', { catchId: values[0], page, returnPage })
      : error('/垂钓 鱼 <完整编号> [实例页] [鱼种页]');
  }
  if (verb === '钓竿') {
    return values.length === 1 && id(values[0]) ? query('gear', { rodId: values[0] }) : error('/垂钓 钓竿 <原竿编号>');
  }
  if (verb === '渔市') {
    const shopInput = entry === '商店' ? { sku: 'store' } : {};
    const types = {
      鱼类: 'fish',
      饵料: 'bait',
      窝料: 'chum',
      钓具: 'rod',
      渔具: 'net',
      素材: 'material',
      货币兑换: 'exchange',
      fish: 'fish',
      bait: 'bait',
      chum: 'chum',
      rod: 'rod',
      net: 'net',
      material: 'material',
      exchange: 'exchange',
      全部: 'all',
      all: 'all'
    } as const;
    const modes = { 购买: 'buy', 出售: 'sell', buy: 'buy', sell: 'sell' } as const;
    const mode = modes[values[0] as keyof typeof modes];

    if (mode) {
      const category = values[1] === undefined ? (mode === 'sell' ? 'fish' : 'bait') : types[values[1] as keyof typeof types];
      const page = values[2] === undefined ? 1 : n(values[2]);
      const allowed = mode === 'sell' ? ['fish', 'material'] : ['bait', 'chum', 'rod', 'net', 'material', 'exchange'];

      return values.length <= 3 && category && allowed.includes(category) && page
        ? query('shop', { ...shopInput, shopMode: mode, shopCategory: category, page })
        : error('/渔市 <购买|出售> <类别> [页码]');
    }

    if (values.length === 0) {
      return query('shop', { ...shopInput, shopCategory: 'bait', page: 1 });
    }
    const category = types[values[0] as '饵料'];

    if (category) {
      const page = values[1] === undefined ? 1 : n(values[1]);

      return values.length <= 2 && page
        ? query('shop', { ...shopInput, shopCategory: category, page })
        : error('/商店 渔市 <饵料|窝料|钓具|渔具|素材|货币兑换> [页码]');
    }
    // Old currency links are read-only selectors. New purchases always keep currency explicit.
    const currency = currencies[values[0]];
    const legacyCategory = types[values[1] as '饵料'];
    const page = legacyCategory ? (values[2] === undefined ? 1 : n(values[2])) : values[1] === undefined ? 1 : n(values[1]);

    return currency && page && values.length <= (legacyCategory ? 3 : 2)
      ? query('shop', { ...shopInput, currency, page, ...(legacyCategory ? { shopCategory: legacyCategory } : {}) })
      : error('/渔市 <饵料|窝料|钓具|渔具|素材> [页码]');
  }
  if (verb === '礼包') {
    const sku = packNames[values[0]] ?? values[0];

    return values.length === 0 ? query('packages') : values.length === 1 && id(sku) ? query('packages', { sku }) : error('/垂钓 礼包 [礼包编号或名称]');
  }
  if (verb === '礼包购买') {
    return values.length === 1 && id(values[0]) ? { operation: 'fishing.pack-checkout', input: { sku: values[0] } } : error('/垂钓 礼包购买 <礼包编号>');
  }
  if (verb === '献鱼') {
    return values.length >= 1 && values.length <= 14 && values.every(id)
      ? preview('blessing-unlock', { fishIds: values })
      : error('/垂钓 献鱼 <本阶所需的具体鱼编号>');
  }
  if (verb === '赐福预览') {
    return values.length === 1 && id(values[0]) ? preview('blessing-unlock', { speciesId: values[0] }) : error('/垂钓 赐福预览 <鱼种编号>');
  }
  if (verb === '打窝') {
    if (values.length === 0) {
      return query('chum');
    }
    const chumType =
      fishingChums[values[0] as keyof typeof fishingChums] ?? (Object.values(fishingChums).includes(values[0] as 'basic') ? values[0] : undefined);
    const quantity = n(values[1], 1, Number.MAX_SAFE_INTEGER);

    return values.length === 2 && chumType && quantity ? preview('use-chum', { chumType, quantity }) : error('/垂钓 打窝 <散名> <原始份数>');
  }
  if (verb === '设置' || verb === '饵料') {
    if (verb !== '设置') {
      return values.length === 0 ? query('settings', { sku: verb === '饵料' ? 'bait' : 'chum' }) : error();
    }
    if (values.length === 0) {
      return query('settings');
    }
    if (values.length === 1 && ['窝料', '阶位', '主饵', '饵序'].includes(values[0])) {
      return query('settings', { sku: ({ 窝料: 'chum', 阶位: 'tier', 主饵: 'bait', 饵序: 'order' } as const)[values[0] as '窝料'] });
    }
    const [option, ...parameters] = values;

    if (option === '主饵' && parameters.length === 1) {
      const primaryBaitType =
        fishingBaits[parameters[0] as keyof typeof fishingBaits] ??
        (Object.values(fishingBaits).includes(parameters[0] as 'plain') ? parameters[0] : undefined);

      return primaryBaitType ? preview('settings', { settings: { primaryBaitType } }) : error('/垂钓 设置 主饵 <饵名>');
    }

    if ((option === '稀有通知' || option === '鱼王通知') && parameters.length === 1 && ['开', '关'].includes(parameters[0])) {
      return preview('settings', { settings: option === '稀有通知' ? { pushRareFish: parameters[0] === '开' } : { pushFishKing: parameters[0] === '开' } });
    }

    if ((option === '持续打窝' || option === '换饵') && parameters.length === 1 && ['开', '关'].includes(parameters[0])) {
      return preview('settings', { settings: option === '持续打窝' ? { autoChum: parameters[0] === '开' } : { autoBaitSwitch: parameters[0] === '开' } });
    }
    if (option === '窝料' && (parameters.length === 1 || parameters.length === 2)) {
      const chumType =
        fishingChums[parameters[0] as keyof typeof fishingChums] ??
        (Object.values(fishingChums).includes(parameters[0] as 'basic') ? parameters[0] : undefined);
      const chumTier = parameters[1] === undefined ? undefined : ['自动', '0'].includes(parameters[1]) ? 0 : undefined;

      return chumType && (parameters[1] === undefined || chumTier !== undefined)
        ? preview('settings', { settings: { chumType, ...(chumTier !== undefined ? { chumTier } : {}) } })
        : error('/垂钓 设置 窝料 <散名>（窝料已取消等级）');
    }
    if (option === '阶位' && parameters.length === 1) {
      const chumTier = ['自动', '0'].includes(parameters[0]) ? 0 : undefined;

      return chumTier !== undefined ? preview('settings', { settings: { chumTier } }) : error('/垂钓 设置 窝料 <散名>（窝料已取消等级）');
    }
    if (option === '饵序' && parameters.length >= 1 && parameters.length <= 5) {
      if (parameters.length === 1 && parameters[0] === '清空') {
        return preview('settings', { settings: { baitOrder: [] } });
      }
      const baitOrder = parameters.map(
        value => fishingBaits[value as keyof typeof fishingBaits] ?? (Object.values(fishingBaits).includes(value as 'plain') ? value : undefined)
      );

      return baitOrder.every(value => value !== undefined) && new Set(baitOrder).size === baitOrder.length
        ? preview('settings', { settings: { baitOrder } })
        : error('/垂钓 设置 饵序 <备用饵> [备用饵 ...]');
    }

    return error('/垂钓 设置');
  }
  if (verb === '帮助') {
    return values.length === 0 ? query('help') : error();
  }
  if (verb === '操作') {
    const page = values[1] === undefined ? undefined : n(values[1]);

    return values.length <= 2 && id(values[0]) && (values[1] === undefined || page !== undefined)
      ? query('operation', { operationId: values[0], ...(page === undefined ? {} : { page }) })
      : error('/垂钓 操作 <原操作编号> [页码]');
  }
  if (verb === '建塘') {
    return values.length === 0 ? preview('build') : error();
  }
  if (verb === '收竿' || verb === '收杆') {
    return values.length === 0 ? { operation: 'fishing.stop-current', input: { kind: 'stop-current' } } : error();
  }
  if (verb === '升塘') {
    return values.length === 0 ? preview('pond-upgrade') : error();
  }
  if (verb === '换竿') {
    return values.length === 1 && id(values[0])
      ? { operation: 'fishing.configure', input: { kind: 'rod-switch', rodId: values[0] } }
      : error('/垂钓 换竿 <原竿编号>');
  }
  if (verb === '升竿') {
    return values.length === 1 && id(values[0]) ? preview('rod-upgrade', { rodId: values[0] }) : error('/垂钓 升竿 <原竿编号>');
  }
  if (verb === '售鱼') {
    if (values.length === 0) {
      return preview('sell-fish');
    }

    return values.every(id) && values.length <= 10 ? preview('sell-fish', { fishIds: values, preserveUpgrade: false }) : error('/垂钓 售鱼 [完整鱼编号]');
  }
  if (verb === '区间售鱼') {
    if (values.length === 0) {
      return query('sell-range');
    }
    if (values.length === 1 && id(values[0])) {
      return query('sell-range', { speciesId: values[0] });
    }
    const minWeightG = fishingWeightGrams(values[0]);
    const maxWeightG = fishingWeightGrams(values[1]);
    const speciesId = values[2];

    return values.length >= 2 &&
      values.length <= 3 &&
      minWeightG !== undefined &&
      maxWeightG !== undefined &&
      minWeightG <= maxWeightG &&
      (speciesId === undefined || id(speciesId))
      ? preview('sell-fish-range', { minWeightG, maxWeightG, ...(speciesId ? { speciesId } : {}) })
      : error('/垂钓 区间售鱼 <最低kg> <最高kg> [鱼种编号]（最多3位小数，闭区间）');
  }
  if (verb === '锁鱼' || verb === '解锁鱼') {
    return values.length === 1 && id(values[0]) ? preview('fish-lock', { catchId: values[0], lock: verb === '锁鱼' }) : error(`/垂钓 ${verb} <完整鱼编号>`);
  }
  if (verb === '购买') {
    const hasCurrency = values.length === 3;
    const currency = hasCurrency ? currencies[values[0]] : undefined;
    const sku = values[hasCurrency ? 1 : 0];
    const quantity = n(values[hasCurrency ? 2 : 1], 1, Number.MAX_SAFE_INTEGER);

    if (/^chum:[^:]+:\d+$/.test(sku ?? '')) {
      return error('/垂钓 渔市（窝料已取消等级，请重新选择）');
    }

    if (sku?.startsWith('bait:') && !isFishingBaitCurrency(currency)) {
      return { error: '鱼饵可用灵鳞钱或灵石购买，请从渔市选择鱼饵。' };
    }

    return (values.length === 2 || (hasCurrency && currency)) && id(sku) && quantity
      ? { operation: 'fishing.purchase', input: { kind: 'purchase', sku, quantity, ...(currency ? { currency } : {}) } }
      : error('/垂钓 购买 [支付币种] <商品编号> <整包份数>');
  }
  if (verb === '兑换') {
    const currency = currencies[values[0]];
    const quantity = n(values[1], 1, Number.MAX_SAFE_INTEGER);

    return values.length === 2 && ['crystal', 'stone'].includes(currency) && quantity
      ? preview('cashout', { currency, quantity })
      : error('/垂钓 兑换 <灵晶|灵石> <数量>');
  }
  if (verb === '开钓' || verb === '开始垂钓') {
    if (!values.length) {
      return { operation: 'fishing.start-current', input: { kind: 'start-current' } };
    }
    if (values.length === 1) {
      const [durationOrRod] = values;
      const hours = n(durationOrRod, 1, 12);

      if (hours !== undefined) {
        return { operation: 'fishing.start-current', input: { kind: 'start-current', hours } };
      }

      return id(durationOrRod) && !/^[\d.]+$/.test(durationOrRod)
        ? { operation: 'fishing.start-current', input: { kind: 'start-current', rodId: durationOrRod } }
        : error('/垂钓 开钓 [1至12小时或原竿编号]');
    }
    const waterLevel = n(values[0], 1, 9);
    const hours = n(values[1], 1, 12);
    const baitType =
      fishingBaits[values[3] as keyof typeof fishingBaits] ?? (Object.values(fishingBaits).includes(values[3] as 'plain') ? values[3] : undefined);
    const baitCount = n(values[4], 1, 1000000);
    const chumType = ['none', '无窝'].includes(values[5])
      ? 'none'
      : (fishingChums[values[5] as keyof typeof fishingChums] ?? (Object.values(fishingChums).includes(values[5] as 'basic') ? values[5] : undefined));
    const chumCount = values[6] === undefined || values[6] === '0' ? 0 : n(values[6], 1, 1000);
    const chumTier = values[7] === undefined || values[7] === '0' ? 0 : undefined;

    if (
      ![5, 7, 8].includes(values.length) ||
      !waterLevel ||
      !hours ||
      ![1, 4, 6, 8, 12].includes(hours) ||
      !id(values[2]) ||
      !baitType ||
      !baitCount ||
      (values.length > 5 && (!chumType || chumCount === undefined || chumTier === undefined))
    ) {
      return error('/垂钓 开钓 <水域1-9> <小时> <竿编号> <饵名> <份数> [散名 原始份数]');
    }

    return preview('start', {
      waterLevel,
      hours,
      rodId: values[2],
      baitType,
      baitCount,
      ...(values.length > 5 && chumType ? { chumType, chumCount, chumTier } : {})
    });
  }
  if (verb === '配置' || verb === '按配置开钓') {
    const configuring = verb === '配置';
    const modes = { 水域: 'config-water', 时长: 'config-hours', 鱼竿: 'config-rod' } as const;
    const mode = configuring ? modes[values[0] as keyof typeof modes] : undefined;
    const fields = mode ? values.slice(1) : values;
    const waterLevel = fields[0] === undefined ? undefined : n(fields[0], 0, 9);
    const hours = fields[1] === undefined ? undefined : n(fields[1], 1, 12);
    const rodId = fields[2];

    if (
      fields.length > 3 ||
      (fields[0] !== undefined && waterLevel === undefined) ||
      (fields[1] !== undefined && hours === undefined) ||
      (rodId !== undefined && !id(rodId))
    ) {
      return error('/垂钓 配置');
    }
    const input = { ...(waterLevel ? { waterLevel } : {}), ...(hours ? { hours } : {}), ...(rodId ? { rodId } : {}) };

    return configuring
      ? query('start', { sku: mode ?? 'config', ...input })
      : { operation: 'fishing.start-current', input: { kind: 'start-current', sku: 'config', ...input } };
  }
  if (verb === '开钓配置') {
    return values.length === 1 && id(values[0]) ? query('start', { rodId: values[0] }) : error('/垂钓 开钓配置 <原竿编号>');
  }
  if (verb === '本次结算') {
    return values.length === 1 && /^fs_[0-9a-f]{32}$/.test(values[0]) ? query('summary', { sessionId: values[0] }) : error('/垂钓 本次结算 <原会话编号>');
  }
  if (verb === '本次收获') {
    const page = values[1] === undefined ? 1 : n(values[1]);

    return values.length <= 2 && page && /^fs_[0-9a-f]{32}$/.test(values[0] ?? '')
      ? query('history', { sku: 'reward', sessionId: values[0], page })
      : error('/垂钓 本次收获 <原会话编号> [页码]');
  }

  return error();
}
