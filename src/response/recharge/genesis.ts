import { addOptions, createQuoteMarkdown, FormatGui } from '@src/utils/messageHelper';
import { Format } from 'alemonjs';

type SpringOption = { Key: number; Name: string; Rate: number; Due: number; Expiry: string };
const holidays = ['开街', '元旦', '腊八', '小年', '除夕', '初一', '元宵'];
const validSpring = (v: SpringOption) => v &&
  Number.isInteger(v.Key) &&
  v.Key >= 202701 &&
  v.Key <= 202707 &&
  v.Name === holidays[v.Key - 202701] &&
  [70, 80, 85, 88, 90].includes(v.Rate) &&
  Number.isSafeInteger(v.Due) &&
  v.Due >= 0 &&
  /^\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/u.test(v.Expiry);
const springLabel = (v: SpringOption) => v.Name + v.Rate / 10 + '折券';

type CouponRecord = { Festival?: string; Spring?: boolean; Rate: number; State: string; Date: string; Order: string; Original: number; Paid: number };
type Offer = {
  SpringOptions?: SpringOption[];
  Recommended?: number;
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
  Rewards?: string[];
  WeeklyHint?: string;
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
          (r.Spring ? !holidays.includes(r.Festival ?? '') || ![70, 80, 85, 88, 90].includes(r.Rate) : ![60, 80].includes(r.Rate)) ||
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
      (offer.SpringOptions !== undefined &&
        (!Array.isArray(offer.SpringOptions) || offer.SpringOptions.length > 2 || !offer.SpringOptions.every(validSpring))) ||
      !!offer.Spring !== !!offer.SpringOptions?.length ||
      (![0, 60, 80].includes(offer.Selected) && !offer.SpringOptions?.some(c => c.Key === offer.Selected && c.Due > 0 && c.Due === q.Due)) ||
      (offer.Spring !== undefined && typeof offer.Spring !== 'boolean') ||
      [offer.Saved, offer.WalletDue, offer.Seconds, offer.SpringDue].some(n => n !== undefined && (!Number.isSafeInteger(n) || n < 0)) ||
      [offer.SixExpiry, offer.EightExpiry].some(v => v !== undefined && v !== '' && !/^\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(v)) ||
      !/^\d{2}-\d{2} \d{2}:\d{2}$/.test(offer.Expiry))
  ) {
    throw new Error('请重新查看优惠券');
  }
  if (
    !q ||
    (q.Rewards !== undefined && (!Array.isArray(q.Rewards) || q.Rewards.some(line => typeof line !== 'string' || !line.trim()))) ||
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
  const springs = offer?.SpringOptions ?? [];
  const paymentLabel = offer?.Recommended ? ' ¥' + money(q.Due) : '';
  const selected = springs.find(c => c.Key === offer?.Selected);
  const selectedLabel = selected ? springLabel(selected) : offer?.Selected === 60 ? '回归六折券' : '回归八折券';
  const back = btn('返回充值', '/充值');
  const orders = btn('我的订单', '/我的订单');
  const coupons = btn('我的优惠券', '/我的优惠券');
  let footer = [back, orders];
  let title = '我的钱包';

  if (paid) {
    title = '购买成功';
    lines.push('状态：支付成功', '商品：' + q.Name, '已支付 ' + money(q.Due) + ' 创世结晶');
    if (offer?.Selected && offer.Saved) {
      lines.push(`${selectedLabel}已使用 · 已优惠 ¥${money(offer.Saved)}`);
    }
    if (q.Rewards?.length) {
      lines.push('套餐奖励：' + q.Rewards.join('、'));
    }
    lines.push('订单号：' + paid);
    rows.push([btn('到账明细', '/查询充值订单 ' + paid)]);
  } else if (ref) {
    title = '确认支付';
    lines.push('状态：待确认支付', '商品：' + q.Name);
    if (q.Rewards?.length) {
      lines.push('套餐奖励：' + q.Rewards.join('、'));
    }
    if (q.Yuan) {
      lines.push('充值 ' + q.Yuan + ' 创世结晶，需支付 ' + money(q.Due) + ' 元。');
    } else {
      if (offer?.Package) {
        const options: ReturnType<typeof btn>[] = [];

        if (offer.Selected) {
          lines.push('套餐原价 ¥' + money(offer.Original), `已选${selectedLabel}${offer.Saved ? ' · 优惠 ¥' + money(offer.Saved) : ''}`);
          options.push(btn('不用券', '/充值购买 ' + offer.Package));
        } else if (offer.WalletDue && offer.WalletDue < offer.Original) {
          lines.push('套餐原价 ¥' + money(offer.Original) + ' · 已享钱包折扣');
        }
        const choices = [
          ...springs.map(c => ({ key: c.Key, due: c.Due, name: springLabel(c), token: c.Name + '券' })),
          ...(offer.Six ? [{ key: 60, due: offer.SixDue, name: '回归六折券', token: '六折' }] : []),
          ...(offer.Eight ? [{ key: 80, due: offer.EightDue, name: '回归八折券', token: '八折' }] : [])
        ];
        const best = choices.find(c => c.key === offer.Recommended && c.due > 0);

        if (best && best.key !== offer.Selected) {
          lines.push('推荐：' + best.name + ' · 券后 ¥' + money(best.due), '点击下方优惠券切换价格。');
        }
        for (const c of choices) {
          if (c.due && c.key !== offer.Selected) {
            const option = btn(c.name + ' ¥' + money(c.due), '/充值购买 ' + offer.Package + ' ' + c.token);

            if (c === best) {
              options.unshift(option);
            } else {
              options.push(option);
            }
          }
        }
        for (const option of options) {
          rows.push([option]);
        }
        const retained = choices.filter(c => !c.due).map(c => c.name);

        if (retained.length) {
          lines.push(`${retained.join('、')}不比钱包价便宜，已为你保留。`);
        }
        if (offer.Selected || options.length) {
          lines.push('用券保留首充双倍资格。', '累计充值与返利按折后金额计算。');
          if (typeof q.WeeklyHint === 'string' && q.WeeklyHint.length <= 80) {
            lines.push(q.WeeklyHint);
          }
        }
      }
      lines.push((offer?.Recommended && !offer.Selected ? '当前未用券 · 应付 ' : '应付 ') + money(q.Due) + ' 元', '结晶余额 ' + money(q.Balance));
    }
    const seconds = offer?.Seconds ?? 180;
    const deadline = seconds < 180 ? `${seconds} 秒` : '3 分钟';
    const methods = [btn('现金支付' + paymentLabel, '/创世结晶 现金 ' + ref)];

    if (!q.Yuan && q.Balance >= q.Due) {
      lines.push(`请在 ${deadline}内确认，结晶支付将立即扣除 ${money(q.Due)} 结晶。`);
      methods.push(btn('结晶支付' + (paymentLabel ? ' ' + money(q.Due) : ''), '/创世结晶 结晶 ' + ref));
    } else {
      lines.push(`请在 ${deadline}内确认支付。`);
    }
    lines.push('支付方式：' + (methods.length > 1 ? '现金扫码或创世结晶' : '现金扫码'));
    rows.push(methods);
    footer = [orders, btn('取消并返回充值', '/充值')];
  } else if (history) {
    title = '优惠券记录';
    if (!q.History?.length) {
      lines.push('暂无使用、占用或过期记录。');
    } else {
      lines.push('最近 12 张券的使用、占用与过期记录');
      for (const r of q.History) {
        lines.push(`${r.Date} 领取 · ${r.Spring ? r.Festival + String(r.Rate / 10) : r.Rate === 60 ? '回归六' : '回归八'}折 · ${r.State}`);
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
        lines.push(`回归六折券 ×${offer.Six}`, '有效至 ' + (offer.SixExpiry ?? offer.Expiry));
      }
      if (offer.Eight) {
        lines.push(`回归八折券 ×${offer.Eight}`, '有效至 ' + (offer.EightExpiry ?? offer.Expiry));
      }
      for (const c of springs) {
        lines.push(springLabel(c) + ' ×1', '有效至 ' + c.Expiry);
      }
      lines.push('以上为北京时间 · 仅限普通充值。', '每单限一张，优惠不封顶。', '不叠加钱包折扣，保留首充双倍资格。');
    } else {
      lines.push('暂无可用充值券。');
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

  return FormatGui({ bid, isPrivate: true, title, content, footer });
}
