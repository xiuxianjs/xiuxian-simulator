import { routine } from '@src/response/taskPanel/routine';
import trackFeature from '@src/response/mwFeatureTrack';
import { onResponse } from 'alemonjs';
import { requestBackend, writeContext } from '@src/api/bot/client';
import { createBackendRequestContext } from '@src/api/bot/context';
import { getEventBackendRobotIdentity } from '@src/api/bot/identity';
import { selects } from '@src/response/config';
import { buildBubble, confirmBubble, errorBubble, listBubble, resultBubble, type BubbleAction } from '@src/response/presentation';
import { getCommandErrorMessage } from '@src/utils/commandError';
import { formatGameTime } from '@src/utils/gameTime';
import { useMessage } from '@src/utils/useMessage';

const currencyNames = { JADE: '仙玉', SPIRIT_MILK: '道晶', SPIRIT_CRYSTAL: '灵晶' } as const;

type Currency = keyof typeof currencyNames;
type Reward = { name: string; amount: number };
type ProductReward = {
  name: string;
  quantity: number;
  category?: string;
  itemId?: number;
  equipmentId?: number;
  skillBookId?: number;
  soulArtifactId?: number;
};
type Product = {
  number?: number;
  remaining?: number;
  offer?: { original: number; note: string; shared?: boolean; used?: boolean; recovery?: number };
  id: string;
  currency: Currency;
  price: number;
  limit: number;
  reward: ProductReward;
};
type Sign = { crystals: number; jade: number; fullAttendanceCrystals?: number };
type SignResult = { signs: Array<Sign | null>; boxPool?: unknown[]; boxResult?: unknown[] };
type Task = { day?: number; count?: number; jade?: number; name: string; action: string; tiers: Array<{ count: number; jade: number }> };
type Overview = {
  total?: number;
  productId?: string;
  signs?: boolean[];
  todayCount?: number;
  todayJade?: number;
  unopenedCount?: number;
  springSale?: boolean;
  springNotice?: string;
  month: string;
  day: number;
  startsAt: string;
  endsAt: string;
  jade: number;
  makeupPrice?: number;
  task?: Task;
  tasks?: Task[];
  products?: Product[];
  unopened: string[];
  progress: {
    signs: Array<Sign | null>;
    taskCounts: number[];
    taskJade: number[];
    bought: Record<string, number>;
  };
};
type Quote = {
  offer?: Product['offer'];
  ref: string;
  day?: number;
  currency: Currency;
  price: number;
  checkin?: Sign;
  reward?: Product['reward'];
  expiresAt: string;
};

const back = { label: '返回活动', command: '/半月活动' };
const shop = { label: '活动商店', command: '/半月活动 商店' };
const shopCurrencies: Currency[] = ['JADE', 'SPIRIT_CRYSTAL', 'SPIRIT_MILK'];
// Three cards with two actions each leave room for all four footer buttons.
const shopPageSize = 3;

function halfMonthView(mode?: string, value?: string, extra?: string) {
  const page = (raw?: string) => Math.min(Number.MAX_SAFE_INTEGER, Math.max(1, Math.trunc(Number(raw)) || 1));

  switch (mode) {
    case '任务':
      return `v1/tasks/${page(value)}`;
    case '商店':
      return `v1/shop/${page(extra)}/${shopCurrencies.find(code => currencyNames[code] === value) ?? 'JADE'}`;
    case '兑换':
      return `v1/buy/${page(value)}`;
    case '补签':
      return 'v1/makeup';
    default:
      return 'v1/home';
  }
}

const shortReference = /^r1_[0-9a-z]{1,13}_hm_[0-9a-z]{1,13}_[0-9a-f]{24}$/;
const monthPattern = /^\d{4}-\d{2}$/;
const taskCommands: Record<string, string> = {
  storyline_clear: '/查看主线',
  forge_craft: '/我的锻造',
  dungeon_clear: '/秘境列表',
  alchemy: '/丹方',
  tongtian_clear: '/通天塔',
  fishing_catch: '/垂钓',
  farm_work: '/我的灵田',
  robbery: '/可打劫道友',
  spar: '/比试'
};

function signRewards(sign: Sign): string[] {
  const bonus = sign.fullAttendanceCrystals ? `（含全勤 +${sign.fullAttendanceCrystals}）` : '';

  return [`灵晶 ×${sign.crystals}${bonus}`, `仙玉 ×${sign.jade}`];
}

function productDetails(reward: ProductReward): BubbleAction[] {
  switch (reward.category) {
    case 'item':
      return reward.itemId ? [{ label: '详情', command: `/物品详情 物品 ${reward.itemId}` }] : [];
    case 'equipment':
      return reward.equipmentId ? [{ label: '详情', command: `/物品详情 装备 ${reward.equipmentId}` }] : [];
    case 'skill_book':
      return reward.skillBookId ? [{ label: '详情', command: `/物品详情 功法 ${reward.skillBookId}` }] : [];
    case 'soul_artifact':
      return reward.soulArtifactId ? [{ label: '详情', command: `/图鉴详情 本命 ${reward.soulArtifactId}` }] : [];
    default:
      return [];
  }
}

export default onResponse(selects, async event => {
  const [message] = useMessage();
  let playerId = 0;
  const send = async (payload: Parameters<typeof message.send>[0], success = true) => {
    trackFeature(event, success, undefined, playerId);
    await message.send(payload);
  };
  const bid = event.UserId;
  const base = { bid, isPrivate: event.isPrivate ?? false };
  const [, mode, value, extra] = event.MessageText.trim()
    .replace(/^[!！/#＃]/, '')
    .split(/\s+/);
  const request = createBackendRequestContext(event);
  const signReceipt = (result: SignResult, day: number, makeup: boolean) => {
    const sign = result.signs[day - 1];

    return resultBubble({
      ...base,
      title: makeup ? '半月活动补签' : '半月活动签到',
      status: 'done',
      lines: [`结果：第 ${day} 天已${makeup ? '补签' : '签到'}`, ...(result.boxPool?.length && !result.boxResult?.length ? ['宝箱：半月随机礼盒可开启'] : [])],
      rewards: sign ? signRewards(sign) : [],
      footer: [back, shop]
    });
  };

  try {
    if (mode === '确认' && (!value || !shortReference.test(value) || extra)) {
      return await send(errorBubble({ ...base, title: '半月活动', reason: '说明：确认编号无效，请重新预览', footer: [back] }), false);
    }
    const { account } = await getEventBackendRobotIdentity(event, request);

    if (account.status !== 'registered' || !account.playerId) {
      throw new Error('半月活动缺少角色身份');
    }
    playerId = account.playerId;
    const path = { id: playerId };

    if (mode === '确认') {
      const result = (await requestBackend(bid, 'post_players_id_half_month_activity_confirm', {
        path,
        body: { ref: value },
        ...writeContext(request)
      })) as { day?: number; sign?: SignResult; purchase?: { issued: Reward[]; totalPrice?: number; currency?: Currency } };

      if (result.sign && result.day) {
        return await send(signReceipt(result.sign, result.day, true));
      }
      if (!result.purchase) {
        throw new Error('半月活动回执无效');
      }

      return await send(
        resultBubble({
          ...base,
          title: '半月活动兑换',
          status: 'done',
          lines: [
            '结果：兑换成功',
            ...(result.purchase.totalPrice && result.purchase.currency
              ? [`实付：${result.purchase.totalPrice} ${currencyNames[result.purchase.currency]}`]
              : [])
          ],
          rewards: result.purchase.issued.map(reward => `${reward.name} ×${reward.amount}`),
          footer: [back, shop]
        })
      );
    }

    if (mode === '开礼盒' && value && monthPattern.test(value)) {
      const rewards = (await requestBackend(bid, 'post_players_id_half_month_activity_open_box', {
        path,
        body: { month: value },
        ...writeContext(request)
      })) as Reward[];

      return await send(
        resultBubble({
          ...base,
          title: '半月随机礼盒',
          status: 'done',
          lines: ['结果：礼盒已开启'],
          rewards: rewards.map(reward => `${reward.name} ×${reward.amount}`),
          footer: [back]
        })
      );
    }

    if (mode === '签到') {
      const day = Number(value);

      if (!extra || !monthPattern.test(extra) || !Number.isInteger(day) || day < 1 || day > 7) {
        return await send(errorBubble({ ...base, title: '半月活动', reason: '说明：请在活动中选择签到日期', footer: [back] }), false);
      }
      const result = (await requestBackend(bid, 'post_players_id_half_month_activity_sign', {
        path,
        body: { month: extra, day, makeup: false },
        ...writeContext(request)
      })) as SignResult;

      return await send(signReceipt(result, day, false));
    }

    const overview = (await requestBackend(bid, 'get_players_id_half_month_activity', {
      path,
      headers: { 'X-QQ-Half-Month': halfMonthView(mode, value, extra) },
      ...(mode === '记录' && value && monthPattern.test(value) ? { query: { month: value } } : !mode ? { query: { notice: '1' } } : {})
    })) as Overview;

    if (mode === '补签' || mode === '兑换') {
      const number = Number(value);
      const productId = overview.productId ?? overview.products?.[number - 1]?.id;
      const makeup = mode === '补签';

      if (!Number.isInteger(number) || number < 1 || (makeup ? number >= overview.day : !productId)) {
        return await send(errorBubble({ ...base, title: '半月活动', reason: '说明：请在活动中选择漏签日或商品', footer: [back, shop] }), false);
      }
      const quote = (await requestBackend(bid, 'post_players_id_half_month_activity_preview', {
        path,
        body: { month: overview.month, ...(makeup ? { day: number } : { productId }) },
        ...writeContext(request)
      })) as Quote;

      if (!shortReference.test(quote.ref)) {
        throw new Error('半月活动确认编号无效');
      }

      return await send(
        confirmBubble({
          ...base,
          title: makeup ? '确认补签' : '确认兑换',
          target: [
            `物品：${quote.checkin ? `补签第 ${quote.day} 天 · ${signRewards(quote.checkin).join('、')}` : `${quote.reward?.name} ×${quote.reward?.quantity}`}`,
            ...(quote.offer ? [quote.offer.note] : []),
            ...(quote.offer?.recovery ? [`回收按实付计算，当日最高 ${quote.offer.recovery} ${currencyNames[quote.currency]}，回收不恢复优惠。`] : []),
            `有效期：${formatGameTime(quote.expiresAt, 'MM-DD HH:mm')}`
          ],
          costs: [
            ...(quote.offer && quote.offer.original > quote.price ? [`原价：${quote.offer.original} · 立省 ${quote.offer.original - quote.price}`] : []),
            `消耗：${currencyNames[quote.currency]} ×${quote.price}`
          ],
          actions: [{ label: '确认', command: `/半月活动 确认 ${quote.ref}` }],
          back: makeup ? back : { label: '返回商店', command: shop.command }
        })
      );
    }

    if (mode === '任务') {
      const tasks = (overview.tasks ?? (overview.task ? [overview.task] : [])).map((task, index) => {
        const dayIndex = task.day !== undefined ? task.day - 1 : overview.tasks ? index : overview.day - 1;
        const count = task.count ?? overview.progress.taskCounts[dayIndex];
        const maximum = task.tiers.at(-1)?.count ?? 0;
        const command = taskCommands[task.action];

        return {
          title: `第 ${dayIndex + 1} 天 · ${task.name}`,
          lines: [
            `进度：${count}/${maximum} · 已获 ${task.jade ?? overview.progress.taskJade[dayIndex]} 仙玉`,
            task.tiers.map(tier => `${tier.count} 次 +${tier.jade}`).join(' / ')
          ],
          actions: count < maximum && command ? [{ label: '前往任务', command }] : []
        };
      });
      const count = overview.total ?? tasks.length;
      const total = Math.max(1, Math.ceil(count / 3));
      const current = Math.min(total, Math.max(1, Math.trunc(Number(value) || 1)));

      const items = overview.total === undefined ? tasks.slice((current - 1) * 3, current * 3) : tasks;

      return await send(
        listBubble({
          ...base,
          title: '半月活动 · 已解锁任务',
          items: items.length ? items : [{ lines: ['当前没有已解锁任务'] }],
          nav: total > 1 ? { current, total, count, command: '/半月活动 任务 {page}' } : undefined,
          footer: [back]
        })
      );
    }

    if (mode === '商店') {
      const currency = shopCurrencies.find(code => currencyNames[code] === value) ?? 'JADE';
      const currencyName = currencyNames[currency];
      // The command number refers to the complete enabled catalog, before filtering by currency.
      const products = (overview.products ?? []).map((product, index) => ({ product, number: product.number ?? index + 1 }));
      const filtered = overview.total === undefined ? products.filter(entry => entry.product.currency === currency) : products;
      const count = overview.total ?? filtered.length;
      const total = Math.max(1, Math.ceil(count / shopPageSize));
      const current = Math.min(total, Math.max(1, Math.trunc(Number(extra) || 1)));
      const page = overview.total === undefined ? filtered.slice((current - 1) * shopPageSize, current * shopPageSize) : filtered;
      const items = page.map(({ product, number }) => {
        const remaining = product.remaining ?? Math.max(0, product.limit - (overview.progress.bought[product.id] ?? 0));
        const actions = productDetails(product.reward);

        if (remaining > 0) {
          actions.unshift({ label: '兑换', command: `/半月活动 兑换 ${number}` });
        }

        return {
          title: `${product.reward.name} ×${product.reward.quantity}`,
          id: number,
          lines: [
            ...(product.offer ? [product.offer.note] : []),
            `价格：${product.offer && product.offer.original > product.price ? product.offer.original + ' → ' : ''}${product.price} ${currencyName}／份 · ${product.offer?.shared && !product.offer.used ? '春节优惠剩余' : '本月剩余'} ${remaining}／${product.limit} 份`,
            ...(remaining === 0 ? ['状态：本月已兑完'] : [])
          ],
          actions
        };
      });

      return await send(
        listBubble({
          ...base,
          title: `半月商店 · ${currencyName}`,
          items: [
            {
              lines: [
                ...(currency === 'JADE' ? [`余额：${overview.jade} 仙玉`] : []),
                `时间：兑换至 ${formatGameTime(overview.endsAt, 'M 月 D 日 HH:mm')}`,
                ...(!count ? ['状态：当前没有开放商品'] : [])
              ],
              actions: overview.springSale
                ? [{ label: '年货价目', command: '/新春 年货' }, ...(currency === 'SPIRIT_CRYSTAL' ? [{ label: '补齐套装', command: '/新春 补齐' }] : [])]
                : []
            },
            ...items
          ],
          nav: total > 1 ? { current, total, count, command: `/半月活动 商店 ${currencyName} {page}` } : undefined,
          footer: [
            ...shopCurrencies.map(code => ({ label: currencyNames[code], selected: code === currency, command: `/半月活动 商店 ${currencyNames[code]}` })),
            back
          ]
        })
      );
    }

    const signs = overview.signs ?? overview.progress.signs;
    const signed = signs.filter(Boolean).length;
    const lines = [
      `状态：${overview.month} · ${overview.day ? `第 ${overview.day} 天` : '未开放'}`,
      `时间：${formatGameTime(overview.startsAt, 'MM-DD HH:mm')} 至 ${formatGameTime(overview.endsAt, 'MM-DD HH:mm')}`,
      `进度：签到 ${signed}/7 · 当月仙玉 ${overview.jade}`
    ];

    if (overview.springNotice) {
      lines.push('提醒：' + overview.springNotice);
    }
    const footer: BubbleAction[] = [];

    if (overview.task) {
      const dayIndex = overview.day - 1;

      const jade = overview.todayJade ?? overview.progress.taskJade[dayIndex];

      lines.push(
        '',
        `玩法：${overview.task.name} · 进度 ${overview.todayCount ?? overview.progress.taskCounts[dayIndex]}`,
        `奖励：已获 ${jade} 仙玉 · ${overview.task.tiers.map(tier => `${tier.count} 次 +${tier.jade}`).join(' / ')}`
      );
      if (!signs[dayIndex]) {
        footer.push(routine);
      }
      const missed = signs.slice(0, dayIndex).flatMap((sign, index) => (sign ? [] : [index + 1]));

      if (missed.length) {
        lines.push(`说明：漏签第 ${missed.join('、')} 天 · 补签每次 ${overview.makeupPrice} 道晶 · 发送 /半月活动 补签 天数`);
      }
      if (taskCommands[overview.task.action]) {
        footer.push({ label: '前往任务', command: taskCommands[overview.task.action] });
      }
      if (overview.todayCount !== undefined || overview.tasks?.length) {
        footer.push({ label: '已解锁任务', command: '/半月活动 任务' });
      }
      footer.push(shop);
    }
    const availableBox = overview.unopened[0];

    if (availableBox && monthPattern.test(availableBox)) {
      lines.push(`宝箱：${overview.unopenedCount ?? overview.unopened.length} 个待开启 · 发送 /半月活动 开礼盒 月份`);
      footer.push({ label: '开启礼盒', command: `/半月活动 开礼盒 ${availableBox}` });
    } else {
      lines.push('宝箱：签到凑齐 7 天可获得随机礼盒');
    }

    return await send(
      buildBubble({
        ...base,
        title: '半月活动',
        sections: [
          {
            lines,
            actions: overview.springSale
              ? [{ label: '新春折扣', command: '/新春 年货' }, ...(overview.springNotice ? [{ label: '查看报价', command: '/新春 年货 5' }] : [])]
              : []
          }
        ],
        footer
      })
    );
  } catch (error) {
    return await send(errorBubble({ ...base, title: '半月活动', reason: `说明：${getCommandErrorMessage(error)}`, footer: [back] }), false);
  }
});
