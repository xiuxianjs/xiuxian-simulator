import type { BubbleInput, BubbleSection } from '@src/response/presentation';
import { validRef, type AdvanceVerb, type Pane } from './commands';
import { displayAmount, displayProgress, displayStat, historySummary, receiptLines, statLabels, type TrainingView, type TrainingHistory } from './model';

const root = '/百脉淬身';
const button = (label: string, tail = '') => ({ label, command: (root + ' ' + tail).trim(), autoEnter: false });
const back = button('返回身况', '身况');
const myTraining = { label: '我的炼体', command: '/我的炼体', autoEnter: false };
const tierNames: Readonly<Record<number, string>> = { 1: '正常', 2: '加量', 4: '浓郁', 8: '激烈', 16: '剧烈' };
const date = (s: string) => new Date(s).toLocaleString('zh-CN', {
    timeZone: 'Asia/Shanghai',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  });
const dailyLimit = '状态：今日已淬炼，明日可继续。';

type Screen = Pick<BubbleInput, 'title' | 'sections' | 'footer' | 'bar' | 'nav'>;

export const advanceVerb = (v: Pick<TrainingView, 'realmName' | 'nextRealmName'>): AdvanceVerb => v.nextRealmName && v.nextRealmName !== v.realmName ? '晋级' : '突破';

const advanceButton = (verb: AdvanceVerb) => ({ label: verb, command: '/炼体 ' + verb, autoEnter: false });

function paged<T>(values: T[], pane: Pane, requested: number, size: number, render: (v: T) => BubbleSection): Screen {
  const pages = Math.max(1, Math.ceil(values.length / size));
  const page = Math.min(pages, requested);
  const sections = values.slice((page - 1) * size, page * size).map(render);
  const nav = pages > 1 ? { current: page, total: pages, count: values.length, command: root + ' ' + pane + ' {page}', autoEnter: false } : undefined;

  return { title: '百脉淬身 · ' + pane, sections: sections.length ? sections : [{ lines: ['暂无记录。'] }], nav, footer: [back] };
}

export function historyScreen(data: TrainingHistory, before: number, requested: number, id?: number): Screen {
  const cursor = before || (data.entries[0]?.id ?? 0) + 1;
  const pages = Math.max(1, Math.ceil(data.entries.length / 5));
  const page = Math.min(requested, pages);

  if (id !== undefined) {
    const e = data.entries.find(entry => entry.id === id);

    return {
      title: '百脉淬身 · 账单详情',
      sections: [{ title: e ? date(e.at) : undefined, lines: e ? receiptLines(e.receipt) : ['未找到这条记录。'] }],
      footer: [button('返回账本', `账本 ${cursor} ${page}`), back]
    };
  }
  const sections = data.entries
    .slice((page - 1) * 5, page * 5)
    .map(e => ({ title: date(e.at), lines: [historySummary(e.receipt)], actions: [button('查看账单', `账单 ${cursor} ${page} ${e.id}`)] }));

  return {
    title: '百脉淬身 · 行功记录',
    sections: sections.length ? sections : [{ lines: ['暂无行功记录。'] }],
    nav: pages > 1 ? { current: page, total: pages, command: `${root} 账本 ${cursor} {page}`, autoEnter: false } : undefined,
    footer: [
      ...(data.nextBefore && page === pages ? [button('更早记录', '账本 ' + data.nextBefore)] : []),
      ...(before ? [button('最新记录', '账本')] : []),
      back
    ]
  };
}

function myTrainingScreen(v: TrainingView): Screen {
  if (!v.unlocked) {
    return { title: '百脉淬身', sections: [{ lines: ['状态：当前炼体尚未开放', '条件：达到筑基初期', '路径：提升境界后重新查看炼体'] }], footer: [myTraining] };
  }

  const status: string[] = [];
  const sections: BubbleSection[] = [
    {
      lines: [
        `当前体魄：${v.realmName} · ${v.stageName}`,
        `本阶进度：${displayProgress(v.progress, v.overflow, v.limit)}`,
        '当前属性：',
        ...statLabels.map(([key, label]) => ({ bold: `${label} ${displayStat(v.attributes[key])}` }))
      ]
    },
    { plain: true, lines: [`药力余额 ${displayAmount(v.power)}`], lineActions: [[button('备药力', '药力')]] }
  ];
  const footer: ReturnType<typeof button>[] = [];

  if (v.terminal) {
    status.push('已达本版终境圆满。');
  } else if (v.full) {
    const action = advanceVerb(v);
    const promotion = action === '晋级';
    const materials = (v.materials ?? []).map(m => `${m.name}(${m.available}/${m.required})`);

    if (materials.length) {
      status.push(`${action}：需要${materials.join('、')}`);
    } else if (!promotion && !v.actionsPaused) {
      status.push('突破：进度已满，可直接突破。');
    }
    if (promotion && typeof v.promotionSuccessRate === 'number' && v.promotionSuccessRate < 100) {
      status.push(`当前成功率：${v.promotionSuccessRate}%`);
    }
    if (v.realmReached === false && v.requiredCultivation) {
      status.push(`修为要求：${v.requiredCultivation}`);
    }
    if (v.canBreak && !v.actionsPaused) {
      footer.push(advanceButton(action));
    }
  } else if (v.nextStartAt) {
    status.push(dailyLimit);
  } else {
    const standard = v.tiers?.find(t => t.multiplier === 1 && t.allowed);

    if (standard) {
      status.push(`本轮至少需 ${displayAmount(standard.cost)} 药力`);
    }
    if (standard && !v.actionsPaused) {
      footer.push(button('开始淬炼', '开始'));
    }
  }
  footer.push(button('查看身况', '身况'));
  if (v.actionsPaused) {
    status.push('淬炼与突破暂时关闭。');
  }

  if (status.length) {
    sections.push({ lines: status });
  }

  return { title: '百脉淬身', sections, footer };
}

export function trainingScreen(v: TrainingView, pane: Pane, page: number): Screen {
  if (pane === '我的炼体') {
    return myTrainingScreen(v);
  }
  if (!v.unlocked) {
    return {
      title: '百脉淬身',
      sections: [{ title: '筑基初期开放', lines: ['状态：当前炼体尚未开放', '条件：达到筑基初期', `路径：${v.hint || '提升境界后重新查看炼体'}`] }],
      footer: [myTraining]
    };
  }
  const make = (sections: BubbleSection[]): Screen => ({ title: '百脉淬身 · ' + pane, sections, footer: [back] });

  if (pane === '开始') {
    if (v.full || v.actionsPaused || v.nextStartAt) {
      const status = v.full || v.actionsPaused ? v.hint || '当前无法开始淬炼。' : dailyLimit;

      return { title: '选择淬炼消耗', sections: [{ lines: [status] }], footer: [myTraining] };
    }
    const tiers = (v.tiers ?? []).map(t => {
      const ref = v.startRefs?.[t.multiplier];
      const canSelect = t.allowed && ref && validRef(ref);

      return {
        line: `${tierNames[t.multiplier] ?? t.multiplier + ' 倍'} · 耗药力 ${displayAmount(t.cost)} · 进度 ${displayAmount(t.base)}${canSelect ? '' : ' · 暂不可选'}`,
        actions: canSelect ? [button('确认淬炼', '确认 ' + ref)] : []
      };
    });

    return {
      title: '选择淬炼消耗',
      sections: [
        { plain: true, lines: ['确认档位后立即结算。每日北京时间零点刷新次数。'] },
        { lines: tiers.map(tier => tier.line), lineActions: tiers.map(tier => tier.actions) }
      ],
      footer: [myTraining]
    };
  }
  if (pane === '药力') {
    const screen = paged(
      (v.ingredients ?? []).filter(i => (i.held ?? i.available) > 0),
      pane,
      page,
      5,
      i => {
        const held = i.held ?? i.available;

        return {
          lines: [`${i.name} · 单份 ${displayAmount(i.power)} 药力 · 剩余 ${held}${held > i.available ? ' · 可转 ' + i.available : ''}`],
          lineActions: [i.available > 0 && !v.actionsPaused ? [button('转化', `转化 ${i.itemId} 1`)] : []]
        };
      }
    );

    screen.title = '百脉淬身 · 备药';
    screen.footer = [myTraining];
    screen.sections.unshift({
      lines: [{ bold: `药力余额 ${displayAmount(v.power)}` }]
    });

    return screen;
  }
  if (pane === '关材') {
    const verb = advanceVerb(v);
    const promotion = verb === '晋级';
    const materials = v.materials ?? [];
    const canAdvance = v.canBreak && v.full && !v.terminal && !v.actionsPaused;

    return make([
      {
        title: v.realmName + ' · ' + v.stageName,
        lines: [
          v.hint || (v.full ? '本阶已满，可交指定关材。' : '练满本阶后可突破。'),
          ...(v.nextStageName
            ? [
                `下一阶 ${v.nextRealmName} · ${v.nextStageName}${promotion ? `，修为需达到${v.requiredCultivation}（${v.realmReached ? '已达到' : '未达到'}）` : ''}。`
              ]
            : [])
        ]
      },
      ...materials.map(m => ({
        title: m.name,
        lines: [`持有 ${m.available} / 需要 ${m.required}`],
        actions:
          m.available < m.required
            ? [{ label: '缺 ' + (m.required - m.available) + ' · 查看来源', command: '/物品详情 道具 ' + m.itemId, autoEnter: false }]
            : []
      })),
      ...(canAdvance
        ? [
            {
              lines: promotion && typeof v.promotionSuccessRate === 'number' && v.promotionSuccessRate < 100 ? [`当前成功率：${v.promotionSuccessRate}%`] : [],
              actions: [advanceButton(verb)]
            }
          ]
        : [])
    ]);
  }
  if (pane === '回执') {
    const last = v.lastReceipt;
    const settlement = v.lastSettlement;
    const includedSettlement = last?.settlement;
    const showSettlement = settlement && last?.action !== 'settle' && (!includedSettlement || includedSettlement.sessionId !== settlement.sessionId);

    return make([
      { title: '最近操作', lines: last ? receiptLines(last) : ['暂无回执。'] },
      ...(showSettlement ? [{ title: '最近收功', lines: receiptLines(settlement) }] : [])
    ]);
  }
  const lines: BubbleSection['lines'] = [
    `${v.realmName} · ${v.stageName}`,
    ...(v.stageDetailName ? [`淬身阶段：${v.stageDetailName}`] : []),
    `本阶进度 ${displayProgress(v.progress, v.overflow, v.limit)}`,
    `药力余额 ${displayAmount(v.power)}`
  ];

  if (v.actionsPaused) {
    lines.push('淬炼暂时关闭。');
  } else if (v.full) {
    lines.push(v.terminal ? '终境圆满。' : '本阶圆满。');
  } else if (v.nextStartAt) {
    lines.push(dailyLimit);
  }

  const footer = v.full || v.actionsPaused || v.nextStartAt ? [myTraining] : [button('开始淬炼', '开始'), myTraining];

  return {
    title: '百脉淬身',
    sections: [{ lines }],
    footer
  };
}
