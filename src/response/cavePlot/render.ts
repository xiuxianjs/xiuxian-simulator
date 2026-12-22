import { buildBubble } from '@src/response/presentation/bubble';
import { section } from '@src/response/presentation';
import { commandText } from '@src/utils/commandPrefix';
import { markdownButtonLabel } from '@src/utils/buttonLabel';
import { caveRecoveryTips } from '@src/response/caveRecovery';
import type { RobotMiddlewareReply } from '@src/api/bot/middleware-entry';
import type { CaveOverviewQueryData } from '@src/api/schemas/cave-overview-query';
import { appendMiddlewareAdvice } from '@src/response/middlewareReply';
import { appendTreasureEffects } from '@src/response/treasureEffects';
import type { TreasureEffectNotice } from '@src/api/bot/treasure-effects';
import type { CavePlantSeedOption, CavePlotOverviewItem, CavePlotVisitOverview } from '@src/types/cavePlot';
import { addOptions, FormatGui } from '@src/utils/messageHelper';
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
  message: {
    send: (...payload: any[]) => unknown;
  };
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

const TEND_BUTTON: ActionButton = { label: '一键打理', command: '/一键打理灵田' };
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

function appendPlotBlock(md: ReturnType<typeof Format.createMarkdown>, plot: CavePlotOverviewItem, action?: ActionButton | ActionButton[]) {
  const quote = Format.createMarkdown().addText(`【${plot.plotIndex}】${plot.title}`);

  for (const button of Array.isArray(action) ? action : action ? [action] : []) {
    quote.addText(' ').addButton(markdownButtonLabel(`${button.label}`), { data: commandText(button.command) });
  }

  if (plot.detail) {
    quote.addNewline();
    quote.addText(`  ${plot.detail}`);
  }
  md.addBlockquote(quote);
}

function pickVisiblePlots(plots: CavePlotOverviewItem[] | undefined) {
  return (plots ?? []).filter(plot => plot.plotState === 'cultivated');
}

function buildSelfCavePlotContent(
  plots: CavePlotOverviewItem[] | undefined,
  leadText?: string,
  stasisFormation?: { name: string; remainingText: string },
  page?: number,
  advice: RobotMiddlewareReply['advice'] = [],
  treasureEffects?: TreasureEffectNotice[],
  batchActions?: CaveOverviewQueryData['batchActions'],
  petCareCapacity = 0
) {
  const md = Format.createMarkdown();
  const allPlots = plots ?? [];
  const items = allPlots.filter(plot => plot.plotState !== 'locked');
  const pagination = paginateCaveItems(items, page, '/我的灵田 页 {page}');
  const availableActionLabels = new Set(allPlots.flatMap(plot => plot.actions?.map(action => action.label) ?? []));

  if (stasisFormation) {
    md.addBold(stasisFormation.name);
    md.addText(' 生效中，');
    md.addText(stasisFormation.remainingText);
    md.addNewline();
    md.addNewline();
  }

  if (leadText) {
    if (leadText.includes('\n')) {
      md.addBlockquote(section({ lines: leadText.split('\n') }));
    } else {
      md.addText(leadText);
    }
    appendTreasureEffects(md, treasureEffects);
    appendMiddlewareAdvice(md, advice);

    if (items.length > 0 || treasureEffects?.length) {
      md.addNewline();
      md.addNewline();
    }
  }

  const count = (label: string) => allPlots.filter(plot => plot.actions?.some(action => action.label === label)).length;
  const careCount = allPlots.filter(plot => plot.actions?.some(action => ['浇灌', '除虫', '除草'].includes(action.label))).length;

  const summary = [
    ['可收获', count('收割')],
    ['待照料', careCount],
    ['空闲', count('播种')]
  ]
    .filter(([, amount]) => Number(amount) > 0)
    .map(([label, amount]) => `${label}${amount}块`);

  if (summary.length > 0) {
    md.addText(summary.join(' · ')).addNewline();
  }

  md.addText(`已开垦${allPlots.filter(plot => plot.plotState === 'cultivated').length}块 · 当前可开垦${count('开垦')}块（需备齐材料）`).addNewline();
  if (petCareCapacity > 0) {
    md.addText(`灵宠可照看 ${petCareCapacity} 块 · 每半小时自动照料`).addNewline();
  }
  const constructionActions = [
    ...(batchActions?.canCultivate ? [{ label: '一键开垦', command: '/一键开垦', autoEnter: false }] : []),
    ...(batchActions?.canUpgrade ? [{ label: '一键升级', command: '/一键升级', autoEnter: false }] : [])
  ];

  if (constructionActions.length) {
    const quote = Format.createMarkdown();

    addOptions(quote, constructionActions, undefined, false);
    md.addBlockquote(quote).addNewline();
  }

  if (items.length > 0) {
    pagination.items.forEach((plot, index) => {
      const dailyActions = plot.actions?.filter(action => action.label !== '升级') ?? [];
      // 日常卡片省略升级消耗说明；详情和操作页保留完整原文，其他状态行仍显示。
      const detail = plot.detail.replace(/\n升级至\d+阶需消耗[^\n]*/g, '');
      const quote = Format.createMarkdown().addText(`【${plot.plotIndex}】${plot.title}`).addNewline().addText(detail);

      for (const action of dailyActions) {
        quote.addText(' ').addButton(markdownButtonLabel(`${action.label}`), { data: commandText(action.command) });
      }
      quote.addText(' ').addButton(markdownButtonLabel('详情'), { data: commandText(`我的灵田 地块 ${plot.plotIndex}`) });
      md.addBlockquote(quote);
      if (index < pagination.items.length - 1) {
        md.addNewline();
      }
    });
  } else if (!leadText) {
    md.addText('暂无灵田信息。');
  }

  const tendButtons = careCount > 0 || count('收割') > 0 ? [TEND_BUTTON] : [];
  const accelerateButtons = [...(batchActions?.canAccelerate ? [ACCELERATION_BUTTON] : []), ...(batchActions?.canRipen ? [RIPEN_BUTTON] : [])];

  return {
    content: md,
    nav: pagination.nav,
    tendButtons,
    accelerateButtons,
    qqOperationButtons: [
      ...(availableActionLabels.has('收割') ? [{ label: '一键收割', command: '/一键收割' }] : []),
      ...(availableActionLabels.has('播种') ? [{ label: '播种空田', command: '/播种' }] : [])
    ]
  };
}

export function sendSelfCavePlotPage(options: SendSelfCavePlotPageOptions) {
  const { title, bid, isPrivate, message, plots, leadText, stasisFormation } = options;
  const { content, nav, tendButtons, accelerateButtons, qqOperationButtons } = buildSelfCavePlotContent(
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

  if (options.showManagement || options.selectedPlotIndex !== undefined) {
    const md = Format.createMarkdown();
    const selected = options.selectedPlotIndex === undefined ? undefined : plots?.find(plot => plot.plotIndex === options.selectedPlotIndex);

    if (options.selectedPlotIndex !== undefined) {
      if (selected) {
        const quote = Format.createMarkdown().addText(`【${selected.plotIndex}】${selected.title}`).addNewline().addText(selected.detail);

        for (const action of selected.actions ?? []) {
          quote.addText(' ').addButton(markdownButtonLabel(`${action.label}`), { data: commandText(action.command) });
        }
        md.addBlockquote(quote);
      } else {
        md.addText('未找到这块灵田。');
        appendCaveQueryAdvice(md, 'cave.view', '未找到这块灵田');
      }
    } else {
      const quote = Format.createMarkdown().addText('【药圃经营】阵法、访友与经营记录').addNewline();

      for (const action of [
        { label: '阵法', command: '/洞府阵法' },
        { label: '访友', command: '/附近灵田' },
        RECORD_BUTTON,
        { label: '全部操作', command: '/我的灵田 操作' }
      ]) {
        quote.addText(' ').addButton(markdownButtonLabel(`${action.label}`), { data: commandText(action.command) });
      }
      md.addBlockquote(quote);
    }
    void message.send(
      FormatGui({
        isPrivate,
        bid: targetBid,
        title: selected ? `第${selected.plotIndex}块灵田` : '药圃经营',
        content: md,
        footer: [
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

    return;
  }

  if (options.showOperations) {
    const md = Format.createMarkdown();
    const availablePlots = (plots ?? []).filter(plot => plot.actions?.length);
    const pagination = paginateCaveItems(availablePlots, options.page, '/我的灵田 操作 页 {page}');

    md.addText(`当前可开垦${availablePlots.filter(plot => plot.actions?.some(action => action.label === '开垦')).length}块（需备齐材料）`).addNewline();
    if (options.cultivationCostText) {
      md.addText(options.cultivationCostText).addNewline();
    }

    for (const plot of pagination.items) {
      const quote = Format.createMarkdown().addText(`【${plot.plotIndex}】${plot.title}`);

      for (const action of plot.actions ?? []) {
        quote.addText(' ').addButton(markdownButtonLabel(`${action.label}`), { data: commandText(action.command) });
      }
      quote.addNewline().addText(plot.detail);
      md.addBlockquote(quote);
    }
    if (!availablePlots.length) {
      md.addText('暂无可用操作');
    }
    const canPlant = availablePlots.some(plot => plot.actions?.some(action => action.label === '播种'));
    const canCultivate = availablePlots.some(plot => plot.actions?.some(action => action.label === '开垦'));

    void message.send(
      FormatGui({
        isPrivate,
        bid: targetBid,
        title: '灵田操作',
        content: md,
        nav: pagination.nav,
        footer: [
          [...tendButtons, ...accelerateButtons],
          [
            ...(canCultivate ? [{ label: '开垦所有', command: '/开垦所有' }] : []),
            ...(canPlant ? [{ label: '播种空田', command: '/播种' }] : []),
            { label: '返回灵田', command: '/我的灵田' }
          ]
        ]
      })
    );

    return;
  }
  void message.send(
    FormatGui({
      isPrivate,
      bid: targetBid,
      title,
      header: herbalGardenTabs('plots'),
      content,
      nav,
      footer: [[...tendButtons, ...qqOperationButtons], accelerateButtons, [CAVE_HOME_BUTTON, CAVE_FORMATION_BUTTON, CAVE_VISIT_BUTTON]]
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
  const md = Format.createMarkdown();
  const targetBid = typeof bid === 'string' ? bid : bid === undefined ? undefined : String(bid);
  const pagination = paginateCaveItems(seedOptions, options.page, `${commandPrefix} 页 {page}`);

  if (leadText) {
    md.addText(leadText);

    if (seedOptions.length > 0) {
      md.addNewline();
      md.addNewline();
    }
  }

  md.addText(`目标：${targetLabel}`);
  if (remainingPlots > 1) {
    md.addText(`（剩余${remainingPlots}块）`);
  }
  md.addNewline();
  md.addNewline();

  if (seedOptions.length > 0) {
    pagination.items.forEach((seed, index) => {
      const seedMd = Format.createMarkdown().addText(`${seed.seedName} · 库存${seed.quantity}颗 · ${seed.matureHours}小时成熟`);

      seedMd.addText(' ');
      seedMd.addButton(markdownButtonLabel('播种'), { data: commandText(`${commandPrefix} ${seed.seedName}`) });
      md.addBlockquote(seedMd);

      if (index < pagination.items.length - 1) {
        md.addNewline();
      }
    });
  } else {
    md.addText('暂无可播种的灵种');
  }
  void message.send(
    FormatGui({
      isPrivate,
      bid: targetBid,
      title,
      content: md,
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
  const md = Format.createMarkdown();
  const visiblePlots = overview.canViewPlots ? pickVisiblePlots(overview.plots) : [];
  const pagination = paginateCaveItems(visiblePlots, options.page, `/查看灵田 ${overview.ownerUid} 页 {page}`);
  const targetBid = typeof bid === 'string' ? bid : bid === undefined ? undefined : String(bid);
  const footerButtons = footer?.slice(0, 3) ?? [];

  if (leadText) {
    if (leadText.includes('\n')) {
      md.addBlockquote(section({ lines: leadText.split('\n') }));
    } else {
      md.addText(leadText);
    }
    appendTreasureEffects(md, options.treasureEffects);
    md.addNewline();
    md.addNewline();
  }

  md.addText(`${overview.ownerName} · ${overview.relationLabel}`);
  md.addNewline();
  md.addText(`洞府灵气：${overview.auraText}`);
  md.addNewline();
  md.addText(overview.stolenStatusText);
  if (!overview.canViewPlots) {
    md.addNewline();
    md.addText(overview.summary);
    appendCaveQueryAdvice(md, 'cave.visit', '当前只显示访问概览');
    md.addNewline();
  }

  if (!overview.canViewPlots) {
    md.addNewline();
  } else if (visiblePlots.length > 0) {
    md.addNewline();
    md.addNewline();
    pagination.items.forEach((plot, index) => {
      appendPlotBlock(md, plot, plot.actions);
      if (index < pagination.items.length - 1 || overview.recentLogs.length > 0) {
        md.addNewline();
      }
    });

    if (overview.recentLogs.length > 0) {
      md.addBlockquote(Format.createMarkdown().addText(`  ${overview.recentLogs[0]}`));
    }
  } else {
    md.addNewline().addText('当前没有返回可查看的已开垦地块。');
    appendCaveQueryAdvice(md, 'cave.visit', '可见地块列表为空');
  }

  void message.send(FormatGui({ isPrivate, bid: targetBid, title, content: md, nav: pagination.nav, footer: footerButtons }));
}
