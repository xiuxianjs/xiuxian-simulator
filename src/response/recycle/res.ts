import { onResponse, useEvent } from 'alemonjs';
import { useMessage } from '@src/utils/useMessage';
import { selects } from '@src/response/config';
import { buildBubble, type BubbleInput } from '@src/response/presentation';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRecycle, recycleCommand, type Result, type RecycleItem } from './contract';

const home = { label: '返回回收', command: '/回收' };
const list = { label: '返回列表', command: '/回收 本命物' };
const bag = { label: '储物袋', command: '/储物袋 本命' };
const rules = { label: '回收说明', command: '/回收说明' };
const numberText = (value: number) => value.toLocaleString('zh-CN');
const objectLine = (i: RecycleItem) => ({ title: i.name, id: i.id, suffix: '· ' + i.grade + (i.upgraded ? ' · 已升品' : '') });
const percent = (rate: number) => String(rate / 100) + '%';

function bubble(v: Result, detailPage: number): BubbleInput {
  switch (v.mode) {
    case 'home':
      return {
        title: '物品回收',
        sections: [{ lines: ['将闲置物品出售给系统，收回部分实付道晶。', '请选择回收类型。'], actions: [{ label: '本命物', command: list.command }] }],
        footer: [rules, bag]
      };
    case 'rules':
      return {
        title: '回收说明',
        sections: [
          {
            title: '回收价格',
            lines: ['购入当天回收 90%，按北京时间逐日降低。', '满两年后保留 20%，物品不会过期。', '本体及升品材料按各自购入日期计算，合计向下取整。']
          },
          {
            title: '回收条件',
            lines: [
              '仅回收未炼化、未锁定、未上架、未被托管且无待确认洗涤的本命物。',
              '只计入本人道晶实付部分。受赠、转手、免费获取及无法核实的投入不计价。',
              '回收后物品永久消失，养成资源不返还。'
            ]
          }
        ],
        footer: [{ label: '本命物', command: list.command }, home]
      };
    case 'usage':
      return {
        title: '物品回收',
        sections: [{ lines: ['用法：/回收 本命物', '查价：/回收 本命物 编号', '确认或取消请使用报价中的完整按钮。'] }],
        footer: [list, home]
      };
    case 'list':
      return {
        title: '物品回收 · 本命物',
        sections: v.items.length
          ? v.items.map(i => ({
              ...objectLine(i),
              lines: [`洗涤：${i.wash}次`, { bold: `回收价格：${numberText(i.amount)} 道晶` }],
              actions: [
                { label: '回收', command: `/回收 本命物 ${i.id}` },
                { label: '详情', command: `/本命物详情 ${i.id}` }
              ]
            }))
          : [{ lines: ['暂无可回收的本命物。', '仅列出状态正常、未炼化且有可核实道晶投入的本命物。'] }],
        nav: v.pages > 1 ? { current: v.page, total: v.pages, command: '/回收 本命物 p{page}' } : undefined,
        footer: [rules, home]
      };
    case 'done':
      return {
        title: '回收成功',
        sections: [{ ...objectLine(v.item), lines: [{ bold: `获得：道晶 ×${numberText(v.item.amount)}` }, `当前道晶：${numberText(v.balance)}`] }],
        footer: [{ label: '继续回收', command: list.command }, home]
      };
    case 'cancelled':
      return { title: '已取消回收', sections: [{ lines: ['本次未回收物品。'] }], footer: [list, home] };
    case 'expired':
    case 'blocked':
      return { title: '回收未完成', sections: [{ lines: [v.reason] }], footer: [list, bag] };
  }
  const i = v.item;
  const first = i.lines[0];
  const confirm = { label: '确认回收', command: `/确认回收 ${v.reference}` };
  const cancel = { label: '取消', command: `/取消回收 ${v.reference}` };
  const details = `/回收明细 ${v.reference}`;
  const preview = v.mode === 'quote';
  const pages = Math.ceil(i.lines.length / 3);
  const page = Math.min(detailPage, pages);
  const lines = [
    `洗涤：${i.wash}次`,
    ...(i.upgraded
      ? [`计入数量：${i.count}件 · ${i.lines.some(l => l.body) ? '含本体' : '本体未计入'}`, `累计购入：${numberText(i.paid)} 道晶`]
      : [`购入价格：${numberText(i.paid)} 道晶`, `持有时间：${first.days}天 · 回收比例：${percent(first.rate)}`])
  ];
  const sections: BubbleInput['sections'] = [{ ...objectLine(i), lines }];

  if (!preview) {
    for (const l of i.lines.slice((page - 1) * 3, page * 3)) {
      sections.push({
        title: l.body ? '本体' : `升品材料 ×${l.count}`,
        lines: [`购入日期：${l.date} · ${l.days}天`, `实付单价：${numberText(l.unit)} 道晶`, `回收比例：${percent(l.rate)} · ${numberText(l.amount)} 道晶`]
      });
    }
  }
  sections[sections.length - 1].lines.push(
    { bold: `回收获得：${numberText(i.amount)} 道晶` },
    ...(i.upgraded ? ['仅计入可核实的本人道晶投入。'] : []),
    '报价有效期：5分钟',
    '回收后物品永久消失，养成资源不返还，无法撤销。'
  );

  return {
    title: preview ? '确认回收' : '本命物回收明细',
    sections,
    nav: !preview && pages > 1 ? { current: page, total: pages, command: details + ' p{page}' } : undefined,
    footer: [[confirm, ...(preview && i.upgraded ? [{ label: '回收明细', command: details }] : [])], [cancel]]
  };
}

export default onResponse(selects, async e => {
  const [, next] = useEvent();
  const command = recycleCommand(e.MessageText ?? '');

  if (!command) { return next(); }
  const [message] = useMessage();
  const common = { bid: e.UserId, isPrivate: e.isPrivate ?? e.name.startsWith('private.') };
  const result = await runRobotBusiness(
    e,
    'recycle.command',
    { category: 'soul_artifact', ...command },
    data => parseRecycle(data, command.action, command.id),
    next
  ).catch(async () => {
    await message.send(
      buildBubble({
        ...common,
        title: '物品回收',
        sections: [{ lines: [command.action === 'confirm' ? '暂未确认回收结果，可再次点击原确认按钮核对回执。' : '暂时无法获取回收信息，请稍后重试。'] }],
        footer: [list, home]
      })
    );

    return { handled: true as const };
  });

  if (!result.handled) { await message.send(buildBubble({ ...common, ...bubble(result.data, command.page ?? 1) })); }
});
