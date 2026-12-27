import { addOptions, createQuoteMarkdown, FormatGui } from '@src/utils/messageHelper';
import { Format } from 'alemonjs';

type CouponRecord = { Spring?: boolean; Rate: number; State: string; Date: string; Order: string; Original: number; Paid: number };
type Offer = {
  Spring?: boolean;
  SpringDue?: number;
  WalletDue?: number;
  Saved?: number;
  Seconds?: number;
  SixExpiry?: string;
  EightExpiry?: string;
  Eight: number;
  Six: number;
  Expiry: string;
  Package: number;
  EightDue: number;
  SixDue: number;
  Selected: number;
  Original: number;
};
type Quote = {
  History?: CouponRecord[];
  Offer?: Offer;
  Name: string;
  Due: number;
  Balance: number;
  Cap: number;
  Held: number;
  Yuan: number;
  Tiers: number[] | null;
};

export function parseGenesis(value: unknown) {
  const row = value as { kind?: string; quote?: Quote; ref?: string; paid?: string };

  if (row?.kind !== 'genesis') {
    return;
  }
  const q = row.quote;

  const offer = q?.Offer;

  if (
    q?.History !== undefined &&
    (!Array.isArray(q.History) ||
      q.History.length > 12 ||
      q.History.some(
        r => !r ||
          ![60, 80].includes(r.Rate) ||
          !['订单占用', '已支付待发放', '已使用', '已退款', '待核对', '已过期'].includes(r.State) ||
          !/^\d{4}-\d{2}-\d{2}$/.test(r.Date) ||
          !/^([A-Za-z0-9_-]{1,64})?$/.test(r.Order) ||
          ![r.Original, r.Paid].every(n => Number.isSafeInteger(n) && n >= 0)
      ))
  ) {
    throw new Error('请重新查看优惠券记录');
  }
  if (
    offer &&
    (![offer.Eight, offer.Six, offer.Package, offer.EightDue, offer.SixDue, offer.Original].every(n => Number.isSafeInteger(n) && n >= 0) ||
      ![0, 60, 80, 2027].includes(offer.Selected) || (offer.Spring !== undefined && typeof offer.Spring !== 'boolean') ||
      [offer.Saved, offer.WalletDue, offer.Seconds, offer.SpringDue].some(n => n !== undefined && (!Number.isSafeInteger(n) || n < 0)) ||
      [offer.SixExpiry, offer.EightExpiry].some(v => v !== undefined && v !== '' && !/^\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(v)) ||
      !/^\d{2}-\d{2} \d{2}:\d{2}$/.test(offer.Expiry))
  ) {
    throw new Error('请重新查看优惠券');
  }
  if (
    !q ||
    ![q.Due, q.Balance, q.Cap, q.Held, q.Yuan].every(n => Number.isSafeInteger(n) && n >= 0) ||
    (q.Tiers !== null && (!Array.isArray(q.Tiers) || !q.Tiers.every(Number.isSafeInteger))) ||
    (row.paid ? !/^[A-Za-z0-9_-]{1,64}$/.test(row.paid) : q.Due > 0 && !/^r1_[a-z0-9]+_gx_[a-z0-9]+_[a-f0-9]{24}$/.test(row.ref ?? ''))
  ) {
    throw new Error('请从我的钱包重新查询');
  }

  return { kind: 'genesis' as const, quote: q, ref: row.ref, paid: row.paid };
}

export function genesisBubble(bid: string, { quote: q, ref, paid }: NonNullable<ReturnType<typeof parseGenesis>>, couponsOnly = false, history = false) {
  const money = (n: number) => (n / 100).toFixed(2);
  const btn = (label: string, command: string) => ({ label, command, autoEnter: false as const });
  const lines: string[] = [];
  const rows: ReturnType<typeof btn>[][] = [];
  const offer = q.Offer;
  const back = btn('返回充值', '/充值');
  const orders = btn('我的订单', '/我的订单');
  const coupons = btn('我的优惠券', '/我的优惠券');
  let footer = [back, orders];
  let title = '我的钱包';

  if (paid) {
    title = '购买成功';
    lines.push(q.Name, '已支付 ' + money(q.Due) + ' 创世结晶');
    if (offer?.Selected && offer.Saved) {
      lines.push(`${offer.Selected === 2027 ? '新春券' : '回归券'}已使用 · 已优惠 ¥${money(offer.Saved)}`);
    }
    lines.push('订单号：' + paid);
    rows.push([btn('到账明细', '/查询充值订单 ' + paid)]);
  } else if (ref) {
    title = '确认支付';
    lines.push(q.Name);
    if (q.Yuan) {
      lines.push('充值 ' + q.Yuan + ' 创世结晶，需支付 ' + money(q.Due) + ' 元。');
    } else {
      if (offer?.Package) {
        const options: ReturnType<typeof btn>[] = [];

        if (offer.Selected) {
          lines.push(
            '套餐原价 ¥' + money(offer.Original),
            `已选${offer.Selected === 2027 ? '新春八' : offer.Selected === 60 ? '六' : '八'}折券${offer.Saved ? ' · 优惠 ¥' + money(offer.Saved) : ''}`
          );
          options.push(btn('不用券', '/充值购买 ' + offer.Package));
        } else if (offer.WalletDue && offer.WalletDue < offer.Original) {
          lines.push('套餐原价 ¥' + money(offer.Original) + ' · 已享钱包折扣');
        }
        if (offer.Six && offer.SixDue && offer.Selected !== 60) {
          options.push(btn('六折 ¥' + money(offer.SixDue), `/充值购买 ${offer.Package} 六折`));
        }
        if (offer.Eight && offer.EightDue && offer.Selected !== 80) {
          options.push(btn('八折 ¥' + money(offer.EightDue), `/充值购买 ${offer.Package} 八折`));
        }
        if (offer.Spring && offer.SpringDue && offer.Selected !== 2027) {
          options.push(btn('新春 ¥' + money(offer.SpringDue), `/充值购买 ${offer.Package} 新春八折`));
        }
        if (offer.Spring) { lines.push('新春八折券最多减 30 元。'); }
        if (options.length) {
          rows.push(options);
        }
        const retained = [offer.Spring && !offer.SpringDue && '新春券', offer.Six && !offer.SixDue && '六折券', offer.Eight && !offer.EightDue && '八折券'].filter(Boolean);

        if (retained.length) {
          lines.push(`${retained.join('、')}不比钱包价便宜，已为你保留。`);
        }
        if (offer.Selected || options.length) {
          lines.push('用券保留首充双倍资格，充值进度按折后金额计算。');
        }
      }
      lines.push('应付 ' + money(q.Due) + ' 元', '结晶余额 ' + money(q.Balance));
    }
    const seconds = offer?.Seconds ?? 180;
    const deadline = seconds < 180 ? `${seconds} 秒` : '3 分钟';
    const methods = [btn('现金支付', '/创世结晶 现金 ' + ref)];

    if (!q.Yuan && q.Balance >= q.Due) {
      lines.push(`请在 ${deadline}内确认，结晶支付将立即扣除 ${money(q.Due)} 结晶。`);
      methods.push(btn('结晶支付', '/创世结晶 结晶 ' + ref));
    } else {
      lines.push(`请在 ${deadline}内确认支付。`);
    }
    rows.push(methods);
    footer = [back];
  } else if (history) {
    title = '优惠券记录';
    if (!q.History?.length) {
      lines.push('暂无使用、占用或过期记录。');
    } else {
      lines.push('最近 12 张券的使用、占用与过期记录');
      for (const r of q.History) {
        lines.push(`${r.Date} 领取 · ${r.Spring ? '新春八' : r.Rate === 60 ? '六' : '八'}折 · ${r.State}`);
        if (r.Order) {
          lines.push(`原价 ¥${money(r.Original)} · 折后 ¥${money(r.Paid)}`, '订单号：' + r.Order);
        }
      }
    }
    footer = [coupons, orders];
  } else if (couponsOnly) {
    title = '我的优惠券';
    if (offer) {
      if (offer.Six) {
        lines.push(`六折充值券 ×${offer.Six}`, '有效至 ' + (offer.SixExpiry ?? offer.Expiry));
      }
      if (offer.Eight) {
        lines.push(`八折充值券 ×${offer.Eight}`, '有效至 ' + (offer.EightExpiry ?? offer.Expiry));
      }
      if (offer.Spring) { lines.push('新春八折券 ×1 · 最多减 30 元', '有效至 02-11 23:59:59'); }
      lines.push(offer.Spring ? '以上为北京时间。普通充值每单限用一张。' : '以上为北京时间。普通充值每单限用一张，抵扣不限额。', '不叠加钱包折扣，保留首充双倍资格。');
    } else {
      lines.push('暂无可用回归券。');
    }
    if (q.History?.some(r => r.State === '订单占用')) {
      lines.push('有券被待支付订单占用，订单关闭后在有效期内可继续使用。');
      rows.push([orders]);
    }
    footer = [offer ? btn('道晶充值', '/充值 道晶套餐') : back, btn('使用记录', '/我的优惠券 记录')];
  } else {
    lines.push('创世结晶 ' + money(q.Balance) + ' / ' + money(q.Cap), '待入账 ' + money(q.Held), '1 元 = 1 创世结晶。');
    if (!q.Tiers?.length) {
      lines.push('当前无可用储值档位。');
    }
    const tiers = (q.Tiers ?? []).map(t => btn(t + ' 元', '/充值 创世结晶 ' + t));

    for (let i = 0; i < tiers.length; i += 3) {
      rows.push(tiers.slice(i, i + 3));
    }
    footer = [coupons, back, orders];
  }
  const content = Format.createMarkdown().addBlockquote(createQuoteMarkdown(lines, []));

  for (const row of rows) {
    content.addNewline();
    addOptions(content, row, undefined, false);
  }

  return FormatGui({ bid, isPrivate: true, title, content, footer, bar: false });
}
