import { routine } from '@src/response/taskPanel/routine';
import { onResponse } from 'alemonjs';
import { requestBackend, writeContext } from '@src/api/bot/client';
import { createBackendRequestContext } from '@src/api/bot/context';
import { getEventBackendRobotIdentity } from '@src/api/bot/identity';
import { selects } from '@src/response/config';
import { buildBubble, confirmBubble, errorBubble, listBubble, resultBubble } from '@src/response/presentation';
import { getCommandErrorMessage } from '@src/utils/commandError';
import { formatGameTime } from '@src/utils/gameTime';
import { useMessage } from '@src/utils/useMessage';

const currencies = { TIME_LEAF: '时空落叶', SPIRIT_CRYSTAL: '灵晶', SPIRIT_MILK: '道晶' } as const;

type Currency = keyof typeof currencies;
type Item = { name: string; quantity: number };
type Product = { id: string; currency: Currency; price: number; remaining: number; limit: number; item: Item; daily?: boolean };
type Overview = {
  count?: number;
  records?: Result[];
  taskCount?: number;
  doneCount?: number;
  period: string;
  title: string;
  phase: 'preview' | 'active' | 'redeem' | 'closed';
  startsAt: string;
  endsAt: string;
  redeemEnds: string;
  date: string;
  signed: boolean;
  attendance: number;
  leaves: number;
  daily: Item[];
  products: Product[];
  tasks: { id: string; name: string; condition: string; done: boolean }[];
};
type Result = {
  items?: { name: string; amount: number }[];
  leaves: number;
  balance: number;
  attendance?: number;
  command?: string;
  paid?: number;
  paymentCurrency?: Currency;
  recordedAt?: string;
};
type Quote = { ref: string; product: Product; balance: number; quantity?: number; unitPrice?: number; total?: number };

const back = { label: '返回时空活动', command: '/时空活动' };
const hub = { label: '返回我的活动', command: '/我的活动' };
const shop = { label: '时空商店', command: '/时空活动 商店' };
const tasks = { label: '时空任务', command: '/时空活动 任务' };
const history = { label: '活动记录', command: '/时空活动 记录' };
const time = (value: string) => formatGameTime(value, 'M 月 D 日 HH:mm');
const rewards = (result: Result) => [
  ...(result.items ?? []).map(item => `${item.name} ×${item.amount}`),
  ...(result.leaves > 0 ? [`时空落叶 ×${result.leaves}`] : [])
];
const pageFor = (n: string, count: number) => {
  const total = Math.max(1, Math.ceil(count / 3));

  return { total, current: Math.min(total, Math.max(1, Math.trunc(Number(n)) || 1)) };
};
const planeView = (action: string, value: string, extra: string) => {
  const page = (raw: string) => Math.min(Number.MAX_SAFE_INTEGER, Math.max(1, Math.trunc(Number(raw)) || 1));

  if (action === '任务') {
    return `v1/tasks/${page(value)}`;
  }
  if (action === '商店') {
    const currency = (Object.keys(currencies) as Currency[]).find(code => currencies[code] === value) ?? 'TIME_LEAF';

    return `v1/shop/${page(extra)}/${currency}`;
  }
  if (action === '记录') {
    return `v1/history/${page(value)}`;
  }

  if (action === '签到') {
    return 'v1/sign';
  }

  return ['前往', '兑换', '确认'].includes(action) ? 'v1/period' : 'v1/home';
};

// Older servers return the whole list without a count.
const planeRows = <T>(rows: T[], requested: string, count?: number) => {
  const { current, total } = pageFor(requested, count ?? rows.length);

  return { current, total, count: count ?? rows.length, items: count === undefined ? rows.slice((current - 1) * 3, current * 3) : rows };
};
/** 兑换份数：缺省 1 份；非正整数返回 undefined，由调用方给固定提示。 */
const quantityOf = (raw: string): number | undefined => {
  if (!raw) {
    return 1;
  }
  const quantity = Number(raw);

  return /^\d+$/.test(raw) && Number.isSafeInteger(quantity) && quantity > 0 ? quantity : undefined;
};

export default onResponse(selects, async event => {
  const [message] = useMessage();
  const send = async (payload: Parameters<typeof message.send>[0]) => {
    await message.send(payload);
  };
  const bid = event.UserId;
  const base = { bid, isPrivate: event.isPrivate ?? false };
  const [, action = '', value = '', extra = ''] = event.MessageText.trim()
    .replace(/^[!！/#＃]/, '')
    .split(/\s+/);
  const request = createBackendRequestContext(event);

  try {
    const { account } = await getEventBackendRobotIdentity(event, request);

    if (account.status !== 'registered' || !account.playerId) {
      throw new Error('时空活动需要角色身份');
    }
    const path = { id: account.playerId };
    const overview = (await requestBackend(bid, 'get_players_id_plane_activity', { path, headers: { 'X-QQ-Plane': planeView(action, value, extra) } })) as Overview;
    const period = overview.period;
    const attendanceDays = () => Math.ceil((Date.parse(overview.endsAt) - Date.parse(overview.startsAt)) / (24 * 60 * 60 * 1000));

    if (action === '签到') {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        throw new Error('请选择当天的签到按钮');
      }
      const result = (await requestBackend(bid, 'post_players_id_plane_activity_sign', {
        path,
        body: { period, date: value },
        ...writeContext(request)
      })) as Result;

      return await send(
        resultBubble({
          ...base,
          title: '时空活动 · 签到成功',
          status: 'done',
          lines: [`进度：累计签到 ${result.attendance ?? 0}/${attendanceDays()} 天`, `余额：时空落叶 ×${result.balance}`],
          rewards: rewards(result),
          footer: [tasks, shop, back]
        })
      );
    }

    if (action === '前往') {
      const result = (await requestBackend(bid, 'post_players_id_plane_activity_experience', {
        path,
        body: { period, task: value },
        ...writeContext(request)
      })) as Result;

      return await send(
        resultBubble({
          ...base,
          title: '时空任务 · 玩法入口',
          status: 'done',
          lines: ['状态：可前往对应玩法'],
          rewards: rewards(result),
          footer: [...(result.command ? [{ label: '进入玩法', command: result.command }] : []), tasks, back]
        })
      );
    }

    if (action === '兑换') {
      const requested = quantityOf(extra);

      if (requested === undefined) {
        return await send(errorBubble({ ...base, title: '时空商店', reason: '说明：份数需为正整数', footer: [shop, back] }));
      }
      // 旧服务端不认 quantity 字段：1 份沿用原请求体，N 份才携带份数。
      const quote = (await requestBackend(bid, 'post_players_id_plane_activity_preview', {
        path,
        body: { period, product: value, ...(requested > 1 ? { quantity: requested } : {}) },
        ...writeContext(request)
      })) as Quote;
      const product = quote.product;
      const quantity = Number.isFinite(quote.quantity) && Number(quote.quantity) > 0 ? Math.trunc(Number(quote.quantity)) : 1;
      const unitPrice = Number.isFinite(quote.unitPrice) ? Number(quote.unitPrice) : product.price;
      const total = Number.isFinite(quote.total) ? Number(quote.total) : unitPrice * quantity;
      const currency = currencies[product.currency];

      return await send(
        confirmBubble({
          ...base,
          title: '时空商店 · 兑换确认',
          target: [`物品：${product.item.name} ×${product.item.quantity * quantity}`, `份数：${quantity} 份，兑换后剩 ${product.remaining - quantity} 份`],
          costs: [`单价：${unitPrice} ${currency}`, `合计：${total} ${currency}`, `余额：${quote.balance} → ${quote.balance - total}`],
          actions: [{ label: '确认兑换', command: `/时空活动 确认 ${quote.ref}` }],
          back: shop
        })
      );
    }

    if (action === '确认') {
      const result = (await requestBackend(bid, 'post_players_id_plane_activity_confirm', {
        path,
        body: { period, ref: value },
        ...writeContext(request)
      })) as Result;
      const currency = result.paymentCurrency ? currencies[result.paymentCurrency] : '';

      return await send(
        resultBubble({
          ...base,
          title: '时空商店 · 兑换成功',
          status: 'done',
          lines: result.paid ? [`费用：${result.paid} ${currency}`] : [],
          rewards: rewards(result),
          footer: [shop, back]
        })
      );
    }

    if (action === '任务') {
      const { current, total, count, items } = planeRows(overview.tasks, value, overview.count);

      return await send(
        listBubble({
          ...base,
          title: '时空任务',
          items: items.map(task => ({
            title: task.name,
            lines: [`说明：${task.condition}`, `状态：${task.done ? '已完成' : '待完成'} · 时空落叶 ×1`],
            actions: overview.phase === 'active' && !task.done ? [{ label: '前往玩法', command: `/时空活动 前往 ${task.id}` }] : []
          })),
          nav: total > 1 ? { current, total, count, command: '/时空活动 任务 {page}' } : undefined,
          footer: [back]
        })
      );
    }

    if (action === '商店') {
      const codes: Currency[] = overview.phase === 'redeem' ? ['TIME_LEAF'] : ['TIME_LEAF', 'SPIRIT_CRYSTAL', 'SPIRIT_MILK'];
      const selected = codes.find(code => currencies[code] === value) ?? 'TIME_LEAF';
      const products = overview.count === undefined ? overview.products.filter(product => product.currency === selected) : overview.products;
      const { current, total, count, items } = planeRows(products, extra, overview.count);

      return await send(
        listBubble({
          ...base,
          title: `时空商店 · ${currencies[selected]}`,
          items: [
            {
              lines: [
                `时间：兑换截止 ${time(selected === 'TIME_LEAF' ? overview.redeemEnds : overview.endsAt)}`,
                ...(selected === 'TIME_LEAF' ? [`余额：时空落叶 ×${overview.leaves}`] : [])
              ]
            },
            ...items.map(product => ({
              title: `${product.item.name} ×${product.item.quantity}`,
              lines: [
                `价格：${product.price} ${currencies[selected]}`,
                overview.phase === 'preview' ? `限购：${product.daily ? '每日' : '整期'} ${product.limit} 份` : `数量：还可兑换 ${product.remaining} 份`
              ],
              actions:
                product.remaining > 0
                  ? [
                      { label: '兑换', command: `/时空活动 兑换 ${product.id}` },
                      ...(product.remaining > 1
                        ? [{ label: `兑换 ${product.remaining} 份`, command: `/时空活动 兑换 ${product.id} ${product.remaining}` }]
                        : [])
                    ]
                  : []
            }))
          ],
          nav: total > 1 ? { current, total, count, command: `/时空活动 商店 ${currencies[selected]} {page}` } : undefined,
          footer: [...codes.map(code => ({ label: currencies[code], command: `/时空活动 商店 ${currencies[code]}`, selected: code === selected })), back]
        })
      );
    }

    if (action === '记录') {
      const rows = overview.records ?? ((await requestBackend(bid, 'get_players_id_plane_activity_history', { path, query: { period } })) as Result[]);
      const { current, total, count, items } = planeRows(rows, value, overview.count);

      return await send(
        listBubble({
          ...base,
          title: '时空活动 · 活动记录',
          items: rows.length
            ? items.map(row => ({
                lines: [`时间：${row.recordedAt ? time(row.recordedAt) : '—'}`, `结果：${rewards(row).join('、')}`]
              }))
            : [{ lines: ['状态：暂无活动记录'] }],
          nav: total > 1 ? { current, total, count, command: '/时空活动 记录 {page}' } : undefined,
          footer: [back]
        })
      );
    }

    const done = overview.doneCount ?? overview.tasks?.filter(task => task.done).length;
    const taskCount = overview.taskCount ?? overview.tasks?.length;
    const daily = [...(overview.daily ?? []).map(item => `${item.name} ×${item.quantity}`), '时空落叶 ×1'].join('、');
    const status = { preview: '即将开启', active: overview.signed ? '今日已签到' : '今日未签到', redeem: '时空落叶兑换宽限', closed: '活动已结束' }[
      overview.phase
    ];

    return await send(
      buildBubble({
        ...base,
        title: `时空活动 · ${overview.title}`,
        sections: [
          {
            lines: [
              `时间：${time(overview.startsAt)} 至 ${time(overview.endsAt)}`,
              `状态：${status}`,
              ...(overview.phase === 'preview'
                ? [`奖励：${daily}`]
                : [
                    `进度：签到 ${overview.attendance}/${attendanceDays()} 天 · 时空任务 ${done}/${taskCount}`,
                    `余额：时空落叶 ×${overview.leaves}`,
                    ...(overview.phase === 'active' ? [`奖励：${daily}`] : [])
                  ])
            ]
          }
        ],
        footer: [
          ...(overview.phase === 'active' && !overview.signed ? [routine] : []),
          ...(overview.phase === 'preview' || overview.phase === 'active' ? [tasks, shop] : overview.phase === 'redeem' ? [shop, history] : [history]),
          hub
        ]
      })
    );
  } catch (error) {
    return await send(errorBubble({ ...base, title: '时空活动', reason: `说明：${getCommandErrorMessage(error)}`, footer: [back, hub] }));
  }
});
