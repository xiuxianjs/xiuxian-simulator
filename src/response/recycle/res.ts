import { onResponse, useEvent } from 'alemonjs';
import { useMessage } from '@src/utils/useMessage';
import { selects } from '@src/response/config';
import { buildBubble, type BubbleInput } from '@src/response/presentation';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRecycle, recycleCommand, type Result, type RecycleItem } from './contract';

const home = { label: '返回回收', command: '/回收' };
const gear = { label: '装备', command: '/回收 装备' };
const backList = (book: boolean, equipment: boolean) => ({ label: '返回列表', command: equipment ? gear.command : book ? '/回收 功法' : '/回收 本命物' });

const rules = { label: '回收说明', command: '/回收说明' };
const numberText = (value: number) => value.toLocaleString('zh-CN');
const objectLine = (i: RecycleItem) => ({ title: i.name, id: i.id, suffix: '· ' + i.grade + (i.upgraded ? ' · 已升品' : '') });
const percent = (rate: number) => String(rate / 100) + '%';

const money = (dao: number, crystal = 0) => [dao && `${numberText(dao)} 道晶`, crystal && `${numberText(crystal)} 灵晶`].filter(Boolean).join(' + ');

function growth(i: RecycleItem) {
  return [
    ...(i.ore ? ['矿石精华：' + numberText(i.ore)] : []),
    ...(i.refineMaterial ? ['精炼石：' + numberText(i.refineMaterial)] : []),
    ...(i.stone ? ['灵石：' + numberText(i.stone)] : [])
  ];
}

function bubble(v: Result, detailPage: number, requestedBook: boolean, requestedEquipment: boolean): BubbleInput {
  const equipment = requestedEquipment || v.category === 'equipment' || v.item?.category === 'equipment';
  const book = requestedBook || !!v.book || !!v.item?.book;
  const kind = equipment ? '装备' : book ? '功法' : '本命物';
  const list = backList(book, equipment);
  const bag = { label: '储物袋', command: equipment ? '/储物袋 装备' : book ? '/储物袋 功法' : '/储物袋 本命' };

  switch (v.mode) {
    case 'home':
      return {
        title: '物品回收',
        sections: [
          {
            lines: ['回收闲置物品可获得道晶或灵晶。旧活动仙玉兑换物按道晶计价。', '请选择回收类型。'],
            actions: [gear, { label: '本命物', command: '/回收 本命物' }, { label: '功法', command: '/回收 功法' }]
          }
        ],
        footer: [rules, bag]
      };
    case 'rules':
      return {
        title: '回收说明',
        sections: [
          {
            title: '回收价格',
            lines: [
              '购入当天回收 90%，按北京时间逐日降低。',
              '满两年后保留 20%，物品不会过期。',
              '本体及升品材料按各自购入日期计算，按币种分别合计后向下取整。'
            ]
          },
          {
            title: '回收条件',
            lines: [
              '本命物须未炼化。功法书须已鉴定、未学习且可交易。',
              '已绑定、已转手、已锁定、已上架、交易中、已隐藏、托管中或洗涤待确认、功法重置或重洗待确认时，均不能回收。',
              '本人旧活动兑换每 1 仙玉折算 10 道晶，再按原取得日期折价。补退品继承原订单，单独回收。',
              '只计入可核实的本人投入，免费获取不计价。',
              '装备须卸下并解除灵宠配装。升级矿石精华返还90%，精炼石返还80%，两项灵石分别返还60%。',
              '回收后物品永久消失，装备不额外发放本体分解材料。功法和本命物养成资源不返还。'
            ]
          }
        ],
        footer: [[gear, { label: '本命物', command: '/回收 本命物' }, { label: '功法', command: '/回收 功法' }], [home]]
      };
    case 'usage':
      return {
        title: '物品回收',
        sections: [{ lines: ['列表：/回收 装备、/回收 本命物 或 /回收 功法', '查价时在类型后加物品编号。', '确认或取消请使用报价中的完整按钮。'] }],
        footer: [list, home]
      };
    case 'list':
      return {
        title: `物品回收 · ${kind}`,
        sections: v.items.length
          ? v.items.map(i => ({
              ...objectLine(i),
              lines: [
                equipment ? '状态：已卸下' : book ? '已鉴定 · 未学习' : `洗涤：${i.wash}次`,
                ...(i.jadeDao ? [i.returned ? '来源：升品补退 · 原仙玉订单' : '来源：含旧活动仙玉兑换'] : []),
                { bold: `回收价格：${money(i.amount, i.crystalAmount)}` }
              ],
              actions: [
                { label: '回收', command: `/回收 ${kind} ${i.id}` },
                { label: '详情', command: equipment ? `/回收明细 装备 ${i.id}` : book ? `/回收明细 功法 ${i.id}` : `/本命物详情 ${i.id}` }
              ]
            }))
          : [
              {
                lines: equipment
                  ? ['暂无可回收的装备。', '仅列出本人实付、未转手且已卸下的可交易装备，锁定或占用中的装备不显示。']
                  : book
                    ? ['暂无可回收的功法书。', '仅列出有本人购买或兑换记录、已鉴定、未学习且状态正常的可交易功法书。']
                    : ['暂无可回收的本命物。', '仅列出状态正常、未炼化且有可核实购买或兑换记录的本命物。']
              }
            ],
        nav: v.pages > 1 ? { current: v.page, total: v.pages, command: `/回收 ${kind} p{page}` } : undefined,
        footer: [rules, home]
      };
    case 'done':
      return {
        title: '回收成功',
        sections: [
          {
            ...objectLine(v.item),
            lines: [
              { bold: `获得：${money(v.item.amount, v.item.crystalAmount)}` },
              ...growth(v.item),
              ...(v.item.amount ? [`当前道晶：${numberText(v.balance)}`] : []),
              ...(v.item.crystalAmount ? [`当前灵晶：${numberText(v.crystalBalance!)}`] : [])
            ]
          }
        ],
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
    equipment ? '状态：已卸下' : book ? '已鉴定 · 未学习' : `洗涤：${i.wash}次`,
    ...(i.returned ? ['来源：升品补退 · 沿用原料兑换日期'] : []),
    ...(i.jadeBody ? [`${book ? '功法兑换' : '本体兑换'}：${numberText(i.jadeBody)} 仙玉`] : []),
    ...(i.jadeMaterials ? [`升品材料：${numberText(i.jadeMaterials)} 仙玉`] : []),
    ...(i.jadeDao ? [`仙玉折合：${numberText(i.jadeDao)} 道晶`] : []),
    ...(i.upgraded
      ? [
          `计入数量：${i.count}件 · ${i.lines.some(l => l.body) ? '含本体' : '本体未计入'}`,
          `${i.jadeDao ? '计价合计' : '累计购入'}：${money(i.paid, i.crystalPaid)}`
        ]
      : [...(!i.jadeDao ? [`购入价格：${money(i.paid, i.crystalPaid)}`] : []), `持有时间：${first.days}天 · 回收比例：${percent(first.rate)}`])
  ];
  const sections: BubbleInput['sections'] = [{ ...objectLine(i), lines }];

  if (!preview) {
    for (const l of i.lines.slice((page - 1) * 3, page * 3)) {
      sections.push({
        title: book ? '功法书' : l.body ? '本体' : `升品材料 ×${l.count}`,
        lines: [
          `购入日期：${l.date} · ${l.days}天`,
          l.jadeUnit
            ? `兑换单价：${numberText(l.jadeUnit)} 仙玉 · 折合 ${numberText(l.unit)} 道晶`
            : `实付单价：${numberText(l.unit)} ${l.crystal ? '灵晶' : '道晶'}`,
          `回收比例：${percent(l.rate)} · ${numberText(l.amount)} ${l.crystal ? '灵晶' : '道晶'}`
        ]
      });
    }
  }
  sections[sections.length - 1].lines.push(
    { bold: `回收获得：${money(i.amount, i.crystalAmount)}` },
    ...growth(i),
    ...(i.upgraded ? ['仅计入可核实的本人投入，已补退材料不重复计价。'] : []),
    '报价有效期：5分钟',
    equipment ? '装备永久消失，无法撤销。不额外发放本体分解材料。' : '回收后物品永久消失，养成资源不返还，无法撤销。'
  );

  return {
    title: preview ? '确认回收' : `${kind}回收明细`,
    sections,
    nav: !preview && pages > 1 ? { current: page, total: pages, command: details + ' p{page}' } : undefined,
    footer: [
      [confirm, ...(preview && (equipment || i.upgraded || i.jadeDao) ? [{ label: '回收明细', command: details }] : [])],
      [cancel, list]
    ]
  };
}

export default onResponse(selects, async e => {
  const [, next] = useEvent();
  const command = recycleCommand(e.MessageText ?? '');

  if (!command) {
    return next();
  }
  const [message] = useMessage();
  const equipment = command.category === 'equipment';
  const book = command.category === 'skill_book';
  const common = { bid: e.UserId, isPrivate: e.isPrivate ?? e.name.startsWith('private.') };
  const result = await runRobotBusiness(
    e,
    'recycle.command',
    { category: 'soul_artifact', ...command },
    data => parseRecycle(data, command.action, command.id, command.reference ? undefined : book, equipment),
    next
  ).catch(async () => {
    await message.send(
      buildBubble({
        ...common,
        title: '物品回收',
        sections: [{ lines: [command.action === 'confirm' ? '暂未确认回收结果，可再次点击原确认按钮核对回执。' : '暂时无法获取回收信息，请稍后重试。'] }],
        footer: [backList(book, equipment), home]
      })
    );

    return { handled: true as const };
  });

  if (!result.handled) {
    await message.send(buildBubble({ ...common, ...bubble(result.data, command.page ?? 1, book, equipment) }));
  }
});
