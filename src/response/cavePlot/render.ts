import type { useMessage } from '@src/utils/useMessage';
import { routine } from '@src/response/taskPanel/routine';
import { buildBubble } from '@src/response/presentation/bubble';
import { commandText } from '@src/utils/commandPrefix';
import { markdownButtonLabel } from '@src/utils/buttonLabel';
import { caveRecoveryTips } from '@src/response/caveRecovery';
import type { RobotMiddlewareReply } from '@src/api/bot/middleware-entry';
import type { CaveOverviewQueryData } from '@src/api/schemas/cave-overview-query';
import { appendMiddlewareAdvice } from '@src/response/middlewareReply';
import type { TreasureEffectNotice } from '@src/api/bot/treasure-effects';
import type { CavePlantSeedOption, CavePlotOverviewItem, CavePlotVisitOverview } from '@src/types/cavePlot';
import { FormatGui } from '@src/utils/messageHelper';
import { Format } from 'alemonjs';
import { cavePageForPlot, paginateCaveItems } from './pagination';
import { herbalGardenTabs } from './tabs';

function appendCaveQueryAdvice(md: ReturnType<typeof Format.createMarkdown>, operation: string, text: string): void {
  appendMiddlewareAdvice(
    md,
    caveRecoveryTips(operation, text).map(tip => ({ command: tip.command, description: `${tip.label}：${tip.description}` }))
  );
}

type ActionButton = {
  label: string;
  command: string;
  autoEnter?: boolean;
};

type SendSelfCavePlotPageOptions = {
  treasureEffects?: TreasureEffectNotice[];
  title: string;
  bid: string | number | undefined;
  isPrivate: boolean;
  message: Pick<ReturnType<typeof useMessage>[0], 'send'>;
  plots?: CavePlotOverviewItem[];
  petCareCapacity?: number;
  batchActions?: CaveOverviewQueryData['batchActions'];
  leadText?: string;
  advice?: RobotMiddlewareReply['advice'];
  cultivationCostText?: string;
  stasisFormation?: { name: string; remainingText: string };
  showOperations?: boolean;
  showManagement?: boolean;
  selectedPlotIndex?: number;
  page?: number;
};

type SendVisitedCavePlotPageOptions = {
  treasureEffects?: TreasureEffectNotice[];
  title: string;
  bid: string | number | undefined;
  isPrivate: boolean;
  message: {
    send: (...payload: any[]) => unknown;
  };
  overview: CavePlotVisitOverview;
  leadText?: string;
  footer?: ActionButton[];
  page?: number;
};

const MANAGEMENT_BUTTON: ActionButton = { label: '药圃经营', command: '/我的灵田 经营', autoEnter: false };
const CAVE_FORMATION_BUTTON: ActionButton = { label: '阵法', command: '/我的阵法', autoEnter: false };
const CAVE_HOME_BUTTON: ActionButton = { label: '返回洞府', command: '/我的洞府', autoEnter: false };
const CAVE_VISIT_BUTTON: ActionButton = { label: '访友', command: '/附近灵田', autoEnter: false };

const careLabels = new Set(['浇灌', '除虫', '除草']);
const coveredByTend = ({ label }: { label: string }) => careLabels.has(label) || label === '收割';

function coveredByBatch(label: string, batch: SendSelfCavePlotPageOptions['batchActions']) {
  return (
    label === '播种' ||
    (label === '开垦' && batch?.canCultivate !== undefined) ||
    (label === '加速' && batch?.canAccelerate === true) ||
    (label === '升级' && batch?.canUpgrade === true)
  );
}
const TEND_BUTTON: ActionButton = { label: '一键打理', command: '/一键打理灵田' };
const HARVEST_BUTTON: ActionButton = { label: '一键收割', command: '/一键收割' };
const ACCELERATION_BUTTON: ActionButton = { label: '一键加速', command: '/一键加速', autoEnter: false };
const RIPEN_BUTTON: ActionButton = { label: '一键催熟', command: '/一键催熟', autoEnter: false };

const RECORD_BUTTON: ActionButton = { label: '记录', command: '/灵田记录' };

type SendLingzhiGuidePromptPageOptions = {
  title: string;
  bid: string | number | undefined;
  isPrivate: boolean;
  message: {
    send: (...payload: any[]) => unknown;
  };
  leadText?: string;
};

type SendPlantSeedPromptPageOptions = {
  title: string;
  bid: string | number | undefined;
  isPrivate: boolean;
  message: {
    send: (...payload: any[]) => unknown;
  };
  plots?: CavePlotOverviewItem[];
  leadText?: string;
  targetLabel: string;
  remainingPlots: number;
  commandPrefix: string;
  options: CavePlantSeedOption[];
  page?: number;
};

function pickVisiblePlots(plots: CavePlotOverviewItem[] | undefined) {
  return (plots ?? []).filter(plot => plot.plotState === 'cultivated');
}

type SelfCavePlotContent = {
  receipt: import('@src/response/presentation/sections').BubbleSection[];
  sections: import('@src/response/presentation/sections').BubbleSection[];
  nav: ReturnType<typeof paginateCaveItems>['nav'];
  constructionActions: ActionButton[];
  tendButtons: ActionButton[];
  accelerateButtons: ActionButton[];
  qqOperationButtons: ActionButton[];
};

function buildSelfCavePlotContent(
  plots: CavePlotOverviewItem[] | undefined,
  leadText?: string,
  stasisFormation?: { name: string; remainingText: string },
  page?: number,
  advice: RobotMiddlewareReply['advice'] = [],
  treasureEffects?: TreasureEffectNotice[],
  batchActions?: CaveOverviewQueryData['batchActions'],
  petCareCapacity = 0
): SelfCavePlotContent {
  const sections: import('@src/response/presentation/sections').BubbleSection[] = [];
  const allPlots = plots ?? [];
  const items = allPlots.filter(plot => plot.plotState !== 'locked');
  const pagination = paginateCaveItems(items, page, '/我的灵田 页 {page}');
  const availableActionLabels = new Set(allPlots.flatMap(plot => plot.actions?.map(action => action.label) ?? []));

  if (stasisFormation) {
    sections.push({ plain: true, lines: [{ bold: stasisFormation.name }, `生效中，${stasisFormation.remainingText}`] });
  }
  if (leadText) {
    if (leadText.includes('\n')) {
      sections.push({ lines: leadText.split('\n') });
    } else {
      sections.push({ plain: true, lines: [leadText] });
    }
    for (const notice of treasureEffects ?? []) {
      sections.push({ plain: true, paragraph: true, lines: [notice.description, ...notice.benefits.map(benefit => ({ bold: benefit }))] });
    }
    for (const tip of advice ?? []) {
      sections.push({ lines: [tip.description], actions: [{ label: tip.command.replace(/^\//, ''), command: tip.command }] });
    }
  }

  const receipt = sections.slice();
  const count = (label: string) => allPlots.filter(plot => plot.actions?.some(action => action.label === label)).length;
  const careCount = allPlots.filter(plot => plot.actions?.some(action => careLabels.has(action.label))).length;
  const summary = [
    ['可收获', count('收割')],
    ['待照料', careCount],
    ['空闲', count('播种')]
  ]
    .filter(([, amount]) => Number(amount) > 0)
    .map(([label, amount]) => `${label}${amount}块`);

  const statsLines: string[] = [];

  if (summary.length > 0) {
    statsLines.push(summary.join(' · '));
  }
  statsLines.push(`已开垦${allPlots.filter(plot => plot.plotState === 'cultivated').length}块 · 当前可开垦${count('开垦')}块（需备齐材料）`);
  if (petCareCapacity > 0) {
    statsLines.push(`灵宠可照看 ${petCareCapacity} 块 · 每半小时自动照料`);
  }
  sections.push({ plain: true, lines: statsLines });

  const checkMaterials = batchActions?.canCultivate === false && availableActionLabels.has('开垦') && !advice?.some(tip => tip.command === '/储物袋');
  const constructionActions = [
    ...(checkMaterials ? [{ label: '核对开垦材料', command: '/储物袋' }] : []),
    ...(batchActions?.canCultivate ? [{ label: '一键开垦', command: '/一键开垦', autoEnter: false }] : []),
    ...(batchActions?.canUpgrade ? [{ label: '一键升级', command: '/一键升级', autoEnter: false }] : [])
  ];

  if (constructionActions.length) {
    sections.push({ lines: [], actions: constructionActions });
  }

  if (items.length > 0) {
    for (const plot of pagination.items) {
      const dailyActions =
        plot.actions?.filter(action => action.label !== '升级' && !coveredByTend(action) && !coveredByBatch(action.label, batchActions)) ?? [];
      const detail = plot.detail.replace(/\n升级至\d+阶需消耗[^\n]*/g, '');
      const actions = [
        ...dailyActions.map(action => ({ label: markdownButtonLabel(`${action.label}`), command: commandText(action.command) })),
        { label: markdownButtonLabel('详情'), command: commandText(`我的灵田 地块 ${plot.plotIndex}`) }
      ];

      sections.push({ lines: [`【${plot.plotIndex}】${plot.title}`, detail], lineActions: [[], actions] });
    }
  } else if (!leadText) {
    sections.push({ plain: true, lines: ['暂无灵田信息。'] });
  }

  const harvest = count('收割') > 0;
  const tendButtons = careCount > 0 || harvest ? [TEND_BUTTON, ...(harvest ? [HARVEST_BUTTON] : []), routine] : [];
  const accelerateButtons = [...(batchActions?.canAccelerate ? [ACCELERATION_BUTTON] : []), ...(batchActions?.canRipen ? [RIPEN_BUTTON] : [])];

  return {
    receipt,
    sections,
    constructionActions,
    nav: pagination.nav,
    tendButtons,
    accelerateButtons,
    qqOperationButtons: [...(availableActionLabels.has('播种') ? [{ label: '播种空田', command: '/播种' }] : [])]
  };
}
export function sendSelfCavePlotPage(options: SendSelfCavePlotPageOptions) {
  const { title, bid, isPrivate, message, plots, leadText, stasisFormation } = options;
  const { receipt, sections, constructionActions, nav, tendButtons, accelerateButtons, qqOperationButtons } = buildSelfCavePlotContent(
    plots,
    leadText,
    stasisFormation,
    options.page,
    options.advice,
    options.treasureEffects,
    options.batchActions,
    options.petCareCapacity
  );
  const targetBid = typeof bid === 'string' ? bid : bid === undefined ? undefined : String(bid);

  const located = (buttons: ActionButton[], suffix: string) =>
    buttons.map(button => button === routine ? button : { ...button, command: button.command + suffix });

  const inlineAction = (action: ActionButton, suffix: string) => ({
    label: markdownButtonLabel(action.label),
    command: commandText(action.label === '加速' ? action.command + suffix : action.command)
  });

  if (options.showManagement || options.selectedPlotIndex !== undefined) {
    const modeSections: import('@src/response/presentation/sections').BubbleSection[] = [...receipt];
    const selected = options.selectedPlotIndex === undefined ? undefined : plots?.find(plot => plot.plotIndex === options.selectedPlotIndex);

    if (options.selectedPlotIndex !== undefined) {
      if (selected) {
        const actions = (selected.actions ?? [])
          .filter(action => !coveredByTend(action))
          .map(action => inlineAction(action, ` 地块 ${selected.plotIndex}`));

        modeSections.push({ lines: [`【${selected.plotIndex}】${selected.title}`, selected.detail], lineActions: [[], actions] });
      } else {
        modeSections.push({ plain: true, lines: ['未找到这块灵田。'] });
        for (const tip of caveRecoveryTips('cave.view', '未找到这块灵田')) {
          modeSections.push({ lines: [`${tip.label}：${tip.description}`], actions: [{ label: tip.command.replace(/^\//, ''), command: tip.command }] });
        }
      }
    } else {
      modeSections.push({
        lines: ['【药圃经营】阵法、访友与经营记录'],
        actions: [
          { label: '阵法', command: '/洞府阵法' },
          { label: '访友', command: '/附近灵田' },
          RECORD_BUTTON,
          { label: '全部操作', command: '/我的灵田 操作' }
        ].map(action => ({ label: markdownButtonLabel(`${action.label}`), command: commandText(action.command) }))
      });
    }
    return message.send(
      buildBubble({
        isPrivate,
        bid: targetBid,
        title: selected ? `第${selected.plotIndex}块灵田` : '药圃经营',
        sections: modeSections,
        footer: [
          ...(selected?.actions?.some(coveredByTend) ? located(tendButtons, ` 地块 ${selected.plotIndex}`) : []),
          {
            label: '返回灵田',
            command:
              options.selectedPlotIndex !== undefined
                ? `/我的灵田 页 ${cavePageForPlot(
                    (plots ?? []).filter(plot => plot.plotState !== 'locked'),
                    options.selectedPlotIndex
                  )}`
                : '/我的灵田'
          }
        ]
      })
    );
  }

  if (options.showOperations) {
    const operationSections: import('@src/response/presentation/sections').BubbleSection[] = [...receipt];
    const availablePlots = (plots ?? []).filter(plot => plot.actions?.length);
    const pagination = paginateCaveItems(availablePlots, options.page, '/我的灵田 操作 页 {page}');
    const topLines = [`当前可开垦${availablePlots.filter(plot => plot.actions?.some(action => action.label === '开垦')).length}块（需备齐材料）`];

    if (options.cultivationCostText) {
      topLines.push(options.cultivationCostText);
    }
    operationSections.push({ plain: true, lines: topLines });
    const legacyCultivate = options.batchActions?.canCultivate === undefined;

    if (constructionActions.length) {
      operationSections.push({ lines: [], actions: constructionActions });
    }
    for (const plot of pagination.items) {
      operationSections.push({
        lines: [`【${plot.plotIndex}】${plot.title}`, plot.detail],
        lineActions: [
          (plot.actions ?? [])
            .filter(action => !coveredByTend(action) && !(legacyCultivate && action.label === '开垦') && !coveredByBatch(action.label, options.batchActions))
            .map(action => inlineAction(action, ` 操作 页 ${pagination.nav?.current ?? 1}`))
        ]
      });
    }
    if (!availablePlots.length) {
      operationSections.push({ plain: true, lines: ['暂无可用操作'] });
    }
    const canPlant = availablePlots.some(plot => plot.actions?.some(action => action.label === '播种'));
    const canCultivate = availablePlots.some(plot => plot.actions?.some(action => action.label === '开垦'));

    return message.send(
      buildBubble({
        isPrivate,
        bid: targetBid,
        title: '灵田操作',
        sections: operationSections,
        nav: pagination.nav,
        footer: [
          located([...tendButtons, ...accelerateButtons], ` 操作 页 ${pagination.nav?.current ?? 1}`),
          [
            ...(canCultivate && legacyCultivate ? [{ label: '开垦所有', command: '/开垦所有' }] : []),
            ...(canPlant ? [{ label: '播种空田', command: '/播种' }] : []),
            { label: '返回灵田', command: '/我的灵田' }
          ]
        ]
      })
    );
  }
  const suffix = nav && nav.current > 1 ? ` 页 ${nav.current}` : '';

  return message.send(
    buildBubble({
      isPrivate,
      bid: targetBid,
      title,
      header: herbalGardenTabs('plots'),
      sections,
      nav,
      footer: [[...located(tendButtons, suffix), ...qqOperationButtons], located(accelerateButtons, suffix), [CAVE_HOME_BUTTON, CAVE_FORMATION_BUTTON, CAVE_VISIT_BUTTON]]
    })
  );
}
type SendCavePlotLogPageOptions = {
  title: string;
  bid: string | number | undefined;
  isPrivate: boolean;
  message: {
    send: (...payload: any[]) => unknown;
  };
  logs: string[];
  page: number;
  totalPages: number;
  total: number;
};

export function sendCavePlotLogPage(options: SendCavePlotLogPageOptions) {
  const { title, bid, isPrivate, message, logs, page, totalPages, total } = options;
  const targetBid = typeof bid === 'string' ? bid : bid === undefined ? undefined : String(bid);
  const nav = totalPages > 1 ? { current: page, total: totalPages, count: total, command: '/灵田记录 {page}' } : undefined;

  if (logs.length === 0) {
    const md = Format.createMarkdown();

    md.addText('暂无灵田记录。');
    appendCaveQueryAdvice(md, 'cave.logs', '当前页没有灵田记录');
    void message.send(
      FormatGui({
        isPrivate,
        bid: targetBid,
        title,
        header: herbalGardenTabs('records'),
        footer: [[MANAGEMENT_BUTTON], [{ label: '我的灵田', command: '/灵田' }]],
        content: md,
        nav
      })
    );

    return;
  }

  void message.send(
    buildBubble({
      isPrivate,
      bid: targetBid,
      title,
      header: herbalGardenTabs('records'),
      sections: logs.map(log => ({ lines: [String(log)] })),
      footer: [[MANAGEMENT_BUTTON], [{ label: '我的灵田', command: '/灵田' }]],
      nav
    })
  );
}
export function sendPlantSeedPromptPage(options: SendPlantSeedPromptPageOptions) {
  const { title, bid, isPrivate, message, plots, leadText, targetLabel, remainingPlots, commandPrefix, options: seedOptions } = options;
  const sections: import('@src/response/presentation/sections').BubbleSection[] = [];
  const targetBid = typeof bid === 'string' ? bid : bid === undefined ? undefined : String(bid);
  const pagination = paginateCaveItems(seedOptions, options.page, `${commandPrefix} 页 {page}`);

  if (leadText) {
    sections.push({ plain: true, lines: [leadText] });
  }
  sections.push({
    plain: true,
    lines: [`目标：${targetLabel}${remainingPlots > 1 ? ` （剩余${remainingPlots}块）` : ''}`]
  });

  if (seedOptions.length > 0) {
    for (const seed of pagination.items) {
      sections.push({
        lines: [`${seed.seedName} · 库存${seed.quantity}颗 · ${seed.matureHours}小时成熟`],
        lineActions: [[{ label: markdownButtonLabel('播种'), command: commandText(`${commandPrefix} ${seed.seedName}`) }]]
      });
    }
  } else {
    sections.push({ plain: true, lines: ['暂无可播种的灵种'] });
  }
  void message.send(
    buildBubble({
      isPrivate,
      bid: targetBid,
      title,
      sections,
      nav: pagination.nav,
      footer: [
        ...(seedOptions.length === 0
          ? [
              [
                { label: '万宝楼', command: '/商店 万宝楼' },
                { label: '储物袋', command: '/储物袋' }
              ]
            ]
          : []),
        [
          {
            label: '返回灵田',
            command: `/我的灵田 页 ${cavePageForPlot(
              (plots ?? []).filter(plot => plot.plotState !== 'locked'),
              Number(commandPrefix.match(/^\/播种 (\d+)$/)?.[1])
            )}`
          }
        ]
      ]
    })
  );
}
export function sendLingzhiGuidePromptPage(options: SendLingzhiGuidePromptPageOptions) {
  const { title, bid, isPrivate, message, leadText } = options;
  const md = Format.createMarkdown();
  const targetBid = typeof bid === 'string' ? bid : bid === undefined ? undefined : String(bid);

  md.addText(leadText ?? '灵药师尚未入门');

  const footer = [
    { label: '加入灵药师', command: '/加入灵药师' },
    { label: '灵药师', command: '/灵药师' }
  ];

  void message.send(FormatGui({ isPrivate, bid: targetBid, title, content: md, footer }));
}

export function sendProfessionAndCaveLockedPage(options: SendLingzhiGuidePromptPageOptions) {
  const { title, bid, isPrivate, message, leadText } = options;
  const md = Format.createMarkdown();
  const targetBid = typeof bid === 'string' ? bid : bid === undefined ? undefined : String(bid);

  md.addText(leadText ?? '当前入口暂不可用，请核对境界或刷新后重试。');

  const footer = [{ label: '我的境界', command: '/我的境界' }];

  void message.send(FormatGui({ isPrivate, bid: targetBid, title, content: md, footer }));
}

export function sendVisitedCavePlotPage(options: SendVisitedCavePlotPageOptions) {
  const { title, bid, isPrivate, message, overview, leadText, footer } = options;
  const sections: import('@src/response/presentation/sections').BubbleSection[] = [];
  const visiblePlots = overview.canViewPlots ? pickVisiblePlots(overview.plots) : [];
  const pagination = paginateCaveItems(visiblePlots, options.page, `/查看灵田 ${overview.ownerUid} 页 {page}`);
  const targetBid = typeof bid === 'string' ? bid : bid === undefined ? undefined : String(bid);
  const footerButtons = footer?.slice(0, 3) ?? [];
  const tipSections = (operation: string, text: string) => {
    return caveRecoveryTips(operation, text).map(tip => ({
      lines: [`${tip.label}：${tip.description}`],
      actions: [{ label: tip.command.replace(/^\//, ''), command: tip.command }]
    }));
  };

  if (leadText) {
    if (leadText.includes('\n')) {
      sections.push({ lines: leadText.split('\n') });
    } else {
      sections.push({ plain: true, lines: [leadText] });
    }
    for (const notice of options.treasureEffects ?? []) {
      sections.push({ plain: true, paragraph: true, lines: [notice.description, ...notice.benefits.map(benefit => ({ bold: benefit }))] });
    }
  }

  sections.push({
    plain: true,
    lines: [`${overview.ownerName} · ${overview.relationLabel}`, `洞府灵气：${overview.auraText}`, overview.stolenStatusText]
  });
  if (!overview.canViewPlots) {
    sections.push({ plain: true, lines: [overview.summary] });
    sections.push(...tipSections('cave.visit', '当前只显示访问概览'));
  } else if (visiblePlots.length > 0) {
    const isCollaboration = (command: string) => overview.relation === 'companion' && command.startsWith(`/协作灵田 ${overview.ownerUid} `);
    const collaboration = visiblePlots.flatMap(plot => plot.actions ?? []).filter(action => isCollaboration(action.command));

    if (collaboration.length) {
      const harvest = collaboration.some(action => action.command.includes(' 收割 '));

      sections.push({
        lines: ['道侣灵田 · 全部地块'],
        actions: [
          harvest
            ? { label: '一键照料并代收割', command: `/一键照料道侣灵田 ${overview.ownerUid} 代收割` }
            : { label: '一键照料', command: `/一键照料道侣灵田 ${overview.ownerUid}` }
        ]
      });
    }
    for (const plot of pagination.items) {
      const actions = (plot.actions ?? [])
        .filter(action => !isCollaboration(action.command))
        .map(action => ({
          label: markdownButtonLabel(`${action.label}`),
          command: commandText(action.command)
        }));

      sections.push({
        lines: [`【${plot.plotIndex}】${plot.title}`, ...(plot.detail ? [`  ${plot.detail}`] : [])],
        ...(actions.length ? { lineActions: [actions] } : {})
      });
    }
    if (overview.recentLogs.length > 0) {
      sections.push({ lines: [`  ${overview.recentLogs[0]}`] });
    }
  } else {
    sections.push({ plain: true, lines: ['当前没有返回可查看的已开垦地块。'] });
    sections.push(...tipSections('cave.visit', '可见地块列表为空'));
  }

  void message.send(buildBubble({ isPrivate, bid: targetBid, title, sections, nav: pagination.nav, footer: footerButtons }));
}
