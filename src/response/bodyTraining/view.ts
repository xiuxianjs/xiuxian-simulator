import { buildBubble, type BubbleInput, type BubbleSection } from '@src/response/presentation';
import { validRef, type Pane } from './commands';
import {
  displayAmount,
  displayStat,
  historySummary,
  omenTypes,
  receiptLines,
  settlementProgressLine,
  statLabels,
  type TrainingView,
  type TrainingHistory
} from './model';

const root = '/百脉淬身';
const button = (label: string, tail = '') => ({ label, command: (root + ' ' + tail).trim(), autoEnter: false });
const back = button('返回身况', '身况');
const myTraining = { label: '我的炼体', command: '/我的炼体', autoEnter: false };
const furnaceNames: Readonly<Record<number, string>> = { 1: '正常', 2: '加量', 4: '浓郁', 8: '激烈', 16: '剧烈' };
const date = (s: string) => new Date(s).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });

type Screen = Pick<BubbleInput, 'title' | 'sections' | 'footer' | 'bar' | 'nav'>;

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
  if (!v.unlocked) { return { title: '百脉淬身', sections: [{ lines: ['炼体于筑基初期开放。'] }] }; }

  const status: string[] = [];
  const sections: BubbleSection[] = [
    {
      lines: [
        `当前体魄：${v.realmName} · ${v.stageName}`,
        `本阶进度：${displayAmount(v.progress)}/${displayAmount(v.limit)}`,
        '当前属性：',
        ...statLabels.map(([key, label]) => ({ bold: `${label} ${displayStat(key, v.attributes[key])}` }))
      ]
    },
    { plain: true, lines: [`药力余额 ${displayAmount(v.power)}`], lineActions: [[button('备药力', '药力')]] }
  ];
  const footer: ReturnType<typeof button>[] = [];

  if (v.session) {
    status.push(`淬炼中 · ${date(v.session.endsAt)} 收功`);
    const canChoose = v.session.choices?.length === 2 && v.session.choice === undefined;

    footer.push(button(canChoose ? '应兆消息' : '查看身况', '身况'));
  } else if (v.terminal) {
    status.push('已达本版终境圆满。');
  } else if (v.full) {
    const promotion = Boolean(v.nextRealmName && v.nextRealmName !== v.realmName);
    const action = promotion ? '晋级' : '突破';
    const materials = (v.materials ?? []).map(m => `${m.name}(${m.available}/${m.required})`);

    if (materials.length) { status.push(`${action}：需要${materials.join('、')}`); }
    if (promotion && typeof v.promotionSuccessRate === 'number') { status.push(`当前成功率：${v.promotionSuccessRate}%`); }
    if (v.realmReached === false && v.requiredCultivation) { status.push(`修为要求：${v.requiredCultivation}`); }
    if (v.canBreak && !v.actionsPaused && v.advanceRef && validRef(v.advanceRef)) { footer.push(button(action, '确认 ' + v.advanceRef)); }
  } else {
    const standard = v.tiers?.find(t => t.multiplier === 1 && t.allowed);

    if (standard) { status.push(`本轮至少需 ${displayAmount(standard.cost, 0)} 药力`); }
    if (standard && !v.actionsPaused) { footer.push(button('开始淬炼', '开始')); }
  }
  if (v.actionsPaused) { status.push('淬炼与突破暂时关闭。'); }

  if (status.length) {
    sections.push({ lines: status });
  }

  const recent = v.lastSettlement ?? v.lastReceipt;

  if (recent && (recent.action === 'settle' || recent.action === 'finish')) {
    sections.push({
      title: recent.sessionId ? `最近收功 · 第 ${recent.sessionId} 轮` : '最近收功',
      lines: [
        ...(recent.progressUnit ? [] : ['此笔进度按当时的旧版单位记录。']),
        settlementProgressLine(recent)
      ]
    });
  }

  return { title: '百脉淬身', sections, footer };
}

export function trainingScreen(v: TrainingView, pane: Pane, page: number): Screen {
  if (pane === '我的炼体') { return myTrainingScreen(v); }
  if (!v.unlocked) { return { title: '百脉淬身', sections: [{ title: '筑基初期开放', lines: [v.hint || '请先提升修为。'] }] }; }
  const make = (sections: BubbleSection[]): Screen => ({ title: '百脉淬身 · ' + pane, sections, footer: [back] });

  if (pane === '开始') {
    if (v.full || v.session || v.actionsPaused) {
      return { title: '选择淬炼消耗', sections: [{ lines: [v.hint || '当前无法开始淬炼。'] }], footer: [myTraining] };
    }
    const tiers = (v.tiers ?? []).filter(t => t.allowed).map(t => {
      const ref = v.startRefs?.[t.multiplier];
      const canSelect = ref && validRef(ref);

      return {
        line: `${furnaceNames[t.multiplier] ?? t.multiplier + ' 倍'} · 耗药力 ${displayAmount(t.cost, 0)} · 进度 ${displayAmount(t.base)}${canSelect ? '' : ' · 暂不可选'}`,
        actions: canSelect ? [button('选择', '确认 ' + ref)] : []
      };
    });

    return {
      title: '选择淬炼消耗',
      sections: [
        { plain: true, lines: ['每轮固定1分钟'] },
        { lines: tiers.map(tier => tier.line), lineActions: tiers.map(tier => tier.actions) }
      ],
      footer: [myTraining]
    };
  }
  if (pane === '药力') {
    const screen = paged((v.ingredients ?? []).filter(i => (i.held ?? i.available) > 0), pane, page, 5, i => {
      const held = i.held ?? i.available;

      return {
        lines: [`${i.name} · 单份 ${displayAmount(i.power)} 药力 · 剩余 ${held}${held > i.available ? ' · 可转 ' + i.available : ''}`],
        lineActions: [i.available > 0 && !v.actionsPaused ? [button('转化', `转化 ${i.itemId} 1`)] : []]
      };
    });

    screen.title = '百脉淬身 · 备药';
    screen.footer = [myTraining];
    screen.sections.unshift({
      lines: [`药力余额 ${displayAmount(v.power)}`]
    });

    return screen;
  }
  if (pane === '关材') {
 return make([
      {
        title: v.realmName + ' · ' + v.stageName,
        lines: [
          v.hint || (v.full ? '本阶已满，可交指定关材。' : '练满本阶后可突破。'),
          ...(v.nextStageName
            ? [`下一阶 ${v.nextRealmName} · ${v.nextStageName}，修为需达到${v.requiredCultivation}（${v.realmReached ? '已达到' : '未达到'}）。`]
            : [])
        ]
      },
      ...(v.materials ?? []).map(m => ({
        title: m.name,
        lines: [`持有 ${m.available} / 需要 ${m.required}`],
        actions:
          m.available < m.required
            ? [{ label: '缺 ' + (m.required - m.available) + ' · 查看来源', command: '/物品详情 道具 ' + m.itemId, autoEnter: false }]
            : []
      })),
      ...(v.canBreak && v.full && !v.terminal && !v.actionsPaused
        ? [{ lines: ['核对后扣除本关指定原物。'], actions: [button('核对突破', '突破 ' + v.stageId)] }]
        : [])
    ]);
}
  if (pane === '预设') {
    const word = (v.presets ?? []).map(p => (p ? '右' : '左')).join('');

    return make([
      {
        title: '六类预设',
        lines: [omenTypes.map((n, i) => n + ' ' + word[i]).join(' · '), '按上列顺序填写六个左或右，下一轮生效。'],
        actions: [button('填写定招', '定招 ' + word)]
      }
    ]);
  }
  if (pane === '淬身谱') {
 return paged(v.journal ?? [], pane, page, 5, j => ({
      title: j.name || omenTypes[j.omenId - 1] + ' · ' + (j.outcome === 0 ? '甲' : '乙'),
      lines: [
        `第 ${j.realm} 卷 · ${j.experienced ? `亲历 · 第 ${j.stageId} 阶 · ${j.choice === 0 ? '左' : '右'}招${j.at ? ' · ' + date(j.at) : ''}` : j.read ? '已补读' : '未亲历'}`
      ],
      actions: j.canRead && !j.read && !j.experienced ? [button('补读', `补读 ${j.realm} ${j.omenId} ${j.outcome}`)] : []
    }));
}
  if (pane === '回执') {
 return make([
      { title: '最近操作', lines: v.lastReceipt ? receiptLines(v.lastReceipt) : ['暂无回执。'] },
      ...(v.lastSettlement && v.lastReceipt?.action !== 'settle' ? [{ title: '最近收功', lines: receiptLines(v.lastSettlement) }] : [])
    ]);
}
  const s = v.session;

  if (s?.omenName && s.choices?.length === 2) {
    return { title: '百脉淬身 · 半途显兆', sections: [omenSection(s)], footer: [myTraining] };
  }

  const sections: BubbleSection[] = [
    {
      title: v.realmName + ' · ' + v.stageName,
      lines: [
        v.stageAction,
        `本阶进度 ${displayAmount(v.progress)}/${displayAmount(v.limit)} · 待突破结余 ${displayAmount(v.overflow)}${v.overflowSessionId ? '（来自第 ' + v.overflowSessionId + ' 轮）' : ''}`,
        `药力余额 ${displayAmount(v.power)} · 单轮药力上限 ${displayAmount(v.capacity, 0)}`
      ]
    },
    { title: '已入账属性', lines: [statLabels.map(([k, n]) => n + ' ' + displayStat(k, v.attributes[k])).join(' · ')] }
  ];

  if (s) {
    sections.push({
      title: '行功中',
      lines: [
        `第 ${s.id} 轮 · ${date(s.revealAt)} 显兆 · ${date(s.endsAt)} 收功`,
        ...(typeof s.cost === 'string' && typeof s.baseProgress === 'string'
          ? [`已扣药力 ${displayAmount(s.cost, 0)} · 本轮基础进度 ${displayAmount(s.baseProgress)}`]
          : [])
      ]
    });
  } else if (v.actionsPaused) {
    sections.push({ title: '暂停淬炼', lines: ['暂缓开始淬炼、转化和突破。进行中的淬炼照常收功。'] });
  } else if (!v.full) {
    sections.push({ title: '每轮 1 分钟', lines: ['开始淬炼时扣药力，30 秒后可应兆。'], actions: [button('选择淬炼倍率', '开始')] });
  } else { sections.push({ title: v.terminal ? '本版终境圆满' : '本阶圆满', lines: [v.hint || '最后一轮的结余已保存。'] }); }
  if (v.lastReceipt?.action === 'settle') { sections.push({ title: '收功回执', lines: receiptLines(v.lastReceipt) }); }

  return { title: '百脉淬身', sections, footer: [myTraining] };
}

function omenSection(s: NonNullable<TrainingView['session']>): BubbleSection {
  const choices = s.choices ?? [];
  const choice = s.choice;

  return {
    lines: [
      `药力行至半途，体内出现「${s.omenName}」的异象。`,
      ...(typeof choice === 'number' && choices[choice] ? [`已选：${choices[choice]}`] : [])
    ],
    actions: typeof choice === 'number' ? [] : choices.map((name, index) => button(name, `应兆 ${s.id} ${index === 0 ? '左' : '右'}`))
  };
}

export function trainingOmenNotice(value: unknown) {
  if (!value || typeof value !== 'object') {
    return undefined;
  }
  const session = value as Partial<NonNullable<TrainingView['session']>>;

  if (
    typeof session.id !== 'number' || !Number.isSafeInteger(session.id) || session.id <= 0 ||
    typeof session.endsAt !== 'string' || !Number.isFinite(Date.parse(session.endsAt)) ||
    typeof session.omenName !== 'string' || !Array.isArray(session.choices) || session.choices.length !== 2 ||
    !session.choices.every(name => typeof name === 'string')
  ) {
    return undefined;
  }

  return buildBubble({
    mention: false,
    title: '百脉淬身 · 半途显兆',
    sections: [omenSection(session as NonNullable<TrainingView['session']>)]
  }).format.value;
}
