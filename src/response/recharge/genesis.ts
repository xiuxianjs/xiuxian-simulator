import { addOptions, createQuoteMarkdown, FormatGui } from '@src/utils/messageHelper';
import { Format } from 'alemonjs';

type Quote = { Name: string; Base: number; Due: number; BP: number; Balance: number; Cap: number; Held: number; Yuan: number; Tiers: number[] | null };

export function parseGenesis(value: unknown) {
  const row = value as { kind?: string; quote?: Quote; ref?: string; paid?: string };

  if (row?.kind !== 'genesis') {
    return;
  }
  const q = row.quote;

  if (
    !q ||
    ![q.Base, q.Due, q.BP, q.Balance, q.Cap, q.Held, q.Yuan].every(n => Number.isSafeInteger(n) && n >= 0) ||
    (q.Tiers !== null && (!Array.isArray(q.Tiers) || !q.Tiers.every(Number.isSafeInteger))) ||
    (row.paid ? !/^[A-Za-z0-9_-]{1,64}$/.test(row.paid) : q.Base > 0 && !/^r1_[a-z0-9]+_gx_[a-z0-9]+_[a-f0-9]{24}$/.test(row.ref ?? ''))
  ) {
    throw new Error('请从我的钱包重新查询');
  }

  return { kind: 'genesis' as const, quote: q, ref: row.ref, paid: row.paid };
}

export function genesisBubble(bid: string, { quote: q, ref, paid }: NonNullable<ReturnType<typeof parseGenesis>>) {
  const money = (n: number) => (n / 100).toFixed(2);
  const actions: { label: string; command: string; autoEnter: false }[] = [];
  const lines: string[] = [];

  if (paid) {
    lines.push(q.Name, '已支付 ' + money(q.Due) + ' 创世结晶', '订单号：' + paid);
    actions.push({ label: '到账明细', command: '/查询充值订单 ' + paid, autoEnter: false });
  } else if (ref) {
    lines.push(q.Name);
    if (q.Yuan) {
      lines.push('充值 ' + q.Yuan + ' 创世结晶，需支付 ' + q.Yuan + ' 元。', '储值不打折，不增加 VIP 和累充进度。');
    } else {
      lines.push(
        '折前 ' + money(q.Base) + ' 元 · ' + q.BP / 1000 + ' 折',
        '应付 ' + money(q.Due) + ' 元或等额结晶',
        '结晶余额 ' + money(q.Balance),
        'VIP 和适用累充按折前金额计算。'
      );
    }
    lines.push('3 分钟内发送所选指令，结晶支付将立即扣款。');
    actions.push({ label: '现金支付', command: '/创世结晶 现金 ' + ref, autoEnter: false });
    if (!q.Yuan && q.Balance >= q.Due) {
      actions.push({ label: '结晶支付', command: '/创世结晶 结晶 ' + ref, autoEnter: false });
    }
  } else {
    lines.push(
      '创世结晶 ' + money(q.Balance) + ' / ' + money(q.Cap),
      '待入账 ' + money(q.Held) + ' · 商品 ' + q.BP / 1000 + ' 折',
      '1 元 = 1 创世结晶。储值不打折，不计 VIP 和累充。'
    );
    if (!q.Tiers?.length) {
      lines.push('当前无可用储值档位。');
    }
    for (const tier of q.Tiers ?? []) {
      actions.push({ label: tier + ' 元', command: '/充值 创世结晶 ' + tier, autoEnter: false });
    }
  }

  const content = Format.createMarkdown().addBlockquote(createQuoteMarkdown(lines, []));

  for (let i = 0; i < actions.length; i += 3) {
    addOptions(content, actions.slice(i, i + 3), undefined, false);
    content.addNewline();
  }

  return FormatGui({
    bid,
    isPrivate: true,
    title: paid ? '购买成功' : ref ? '确认支付' : '我的钱包',
    content,
    footer: [
      { label: '充值', command: '/充值', autoEnter: false },
      { label: '我的订单', command: '/我的订单', autoEnter: false }
    ]
  });
}
