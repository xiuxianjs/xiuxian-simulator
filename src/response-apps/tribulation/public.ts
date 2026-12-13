import { formatGameTime } from '@src/utils/gameTime';
import { listBackendPublicTribulations, observeBackendPublicTribulation } from '@src/api/bot/public-tribulation';
import type { PublicTribulationEvent, PublicTribulationFilter, PublicTribulationQuery } from '@src/api/schemas/public-tribulation';
import { getCommandErrorMessage } from '@src/utils/commandError';
import type { TribulationPanel } from './app';

const pageSize = 5;
// 筛选词与服务端 filter 同名同值；「全部」不带 filter。机器人只透传，不推断资格。
const viewLabels: Record<PublicTribulationFilter, string> = { watch: '可观望', disrupt: '可捣乱' };
const viewFilters: Record<string, PublicTribulationFilter | undefined> = { 全部: undefined, 可观望: 'watch', 可捣乱: 'disrupt' };
const viewTitles: Record<PublicTribulationFilter, string> = { watch: '劫云榜 · 可观望', disrupt: '劫云榜 · 可捣乱' };
// 空结果文案跟随当前筛选；「全部」沿用既有文案，本批不改。
const viewEmptyTexts: Record<PublicTribulationFilter, string> = {
  watch: '当前没有匹配的可观望渡劫事件。',
  disrupt: '当前没有匹配的可捣乱渡劫事件。'
};
const statuses = {
  opened: '已开启，准备中',
  preparing: '准备中',
  charging: '已确认，等待落雷',
  succeeded: '本次渡劫成功',
  failed: '本次渡劫失败',
  expired: '未开劫，确认已超时',
  evaded: '本次已主动暂避',
  cancelled: '本次已取消'
};
const time = (value: string) => formatGameTime(value);
const navigation = [
  { label: '劫云榜', command: '/劫云榜' },
  { label: '我的劫云', command: '/我的渡劫' }
];

export type PublicTribulationCommand =
  | { kind: 'list'; page: number; filter: Pick<PublicTribulationQuery, 'playerId' | 'name'>; view?: PublicTribulationFilter }
  | { kind: 'observe'; eventId: number };
export function parsePublicTribulationCommand(text: string): PublicTribulationCommand | null {
  let command = text.trim().replace(/^[!！/#＃]/, '');

  if (/[\r\n]/.test(command)) {
    return null;
  }
  if (/^搜索劫云\s+/.test(command)) {
    command = command.replace(/^搜索劫云\s+/, '劫云榜 1 ');
  }
  const observed = command.match(/^观望渡劫\s+(\d+)$/);

  if (observed) {
    const eventId = Number(observed[1]);

    return Number.isSafeInteger(eventId) && eventId > 0 ? { kind: 'observe', eventId } : null;
  }
  // 页码、筛选词、搜索条件均可省略；筛选词只能出现在页码之后、搜索条件之前。
  const list = command.match(/^劫云榜(?:\s+(\d+))?(?:\s+(全部|可观望|可捣乱))?(?:\s+(UID|道号)\s+(.+))?$/);

  if (!list) {
    return null;
  }
  const page = Number(list[1] ?? 1);

  if (!Number.isSafeInteger(page) || page <= 0 || !Number.isSafeInteger((page - 1) * pageSize + pageSize + 1)) {
    return null;
  }
  const filter: Pick<PublicTribulationQuery, 'playerId' | 'name'> = {};

  if (list[3] === 'UID') {
    const playerId = Number(list[4]);

    if (!/^\d+$/.test(list[4]) || !Number.isSafeInteger(playerId) || playerId <= 0) {
      return null;
    }
    filter.playerId = playerId;
  } else if (list[3] === '道号') {
    filter.name = list[4].trim();
  }
  const view = list[2] ? viewFilters[list[2]] : undefined;

  return { kind: 'list', page, filter, ...(view ? { view } : {}) };
}
function listCommand(page: number | string, filter: Pick<PublicTribulationQuery, 'playerId' | 'name'>, view?: PublicTribulationFilter) {
  return `/劫云榜 ${page}${view ? ` ${viewLabels[view]}` : ''}${filter.playerId ? ` UID ${filter.playerId}` : filter.name ? ` 道号 ${filter.name}` : ''}`;
}
// 榜单与观望详情的互动风险均与操作按钮放在同一气泡块。
function eventSection(event: PublicTribulationEvent, detail = false, viewerId?: number): TribulationPanel['sections'][number] {
  const own = viewerId === event.playerId;
  const identifier = event.mid ? `MID ${event.mid}` : `UID ${event.playerId}`;
  const participationOpen = event.participationOpen && !own;
  const interactionOpen = event.interactionOpen && !own;

  return {
    lines: [
      ...(detail
        ? [`${event.name} · ${identifier}`, `${event.currentRealm} → ${event.targetRealm} · ${event.tribulationName}`, statuses[event.status]]
        : [
            `【${event.tribulationName}】${event.name}`,
            `${event.currentRealm} → ${event.targetRealm} · ${event.status === 'charging' ? '待落雷' : event.status === 'preparing' ? '待开劫' : statuses[event.status]}`
          ]),
      ...(event.strikeAt
        ? [`落雷：${time(event.strikeAt)}`]
        : [`开放：${time(event.opensAt)}`, ...(event.deadline ? [`确认截止：${time(event.deadline)}`] : ['准备时间不限，尚未确认开始'])]),
      ...(detail
        ? [
            `晋级需${event.requiredAttempts}次渡劫成功`,
            ...(event.disruption ? [`捣乱${event.disruption.count}人 · 捣乱来源增幅 +${event.disruption.attackBonusPercent}%（来源上限10%）`] : []),
            ...(participationOpen ? ['参与感悟可获修为，每日最多3场；实际到账受资格与存储上限限制，同场观望与捣乱共享奖励。'] : []),
            ...(interactionOpen
              ? ['捣乱：每人限一次，无物品或货币成本；每人贡献1%双攻击来源增幅，累计来源上限10%，品质奖励不变。最终攻击以落雷条件为准。']
              : []),
            ...(interactionOpen && event.disruptionKarmaEnabled ? ['本次捣乱会计入本人后续渡劫因果，可能增加雷劫威力；具体增幅以本人开劫预览为准。'] : []),
            ...(own ? ['这是你的劫云，请前往我的劫云查看准备或结算。'] : [])
          ]
        : [
            ...(participationOpen ? ['观望或捣乱可获修为，每日最多3场，同场共享一次奖励；实际到账以参与回执为准。'] : []),
            ...(interactionOpen ? ['捣乱会增强对方雷劫，并可能计入自身渡劫因果。'] : [])
          ])
    ],
    buttons: detail
      ? [
          ...(own ? [{ label: '查看我的劫云', command: '/我的渡劫' }] : []),
          ...(participationOpen ? [{ label: '参与观望·即时感悟', command: `/参与观望 ${event.eventId}` }] : []),
          ...(interactionOpen ? [{ label: '捣乱', command: `/捣乱渡劫 ${event.eventId}` }] : [])
        ]
      : [
          ...(own ? [{ label: '我的劫云', command: '/我的渡劫' }] : []),
          ...(participationOpen ? [{ label: '观望', command: `/参与观望 ${event.eventId}` }] : []),
          ...(interactionOpen ? [{ label: '捣乱', command: `/捣乱渡劫 ${event.eventId}` }] : [])
        ]
  };
}
const dependencies = { list: listBackendPublicTribulations, observe: observeBackendPublicTribulation };

export async function runPublicTribulationCommand(text: string, bid?: string, api = dependencies, viewerId?: number): Promise<TribulationPanel> {
  const command = parsePublicTribulationCommand(text);

  if (!command) {
    return {
      title: '劫云榜',
      sections: [{ lines: ['劫云查询无效。'], buttons: navigation }]
    };
  }
  try {
    if (command.kind === 'observe') {
      const event = await api.observe(bid, command.eventId);

      return {
        title: `${event.name} · 渡劫观望`,
        sections: [eventSection(event, true, viewerId)],
        footer: [{ label: '刷新', command: `/观望渡劫 ${event.eventId}` }, ...navigation]
      };
    }
    // Fetch one extra public row to decide whether a next-page button exists.
    const events = await api.list(bid, {
      ...command.filter,
      ...(command.view ? { filter: command.view } : {}),
      offset: (command.page - 1) * pageSize,
      limit: pageSize + 1
    });
    const sections = events.slice(0, pageSize).map(event => eventSection(event, false, viewerId));

    // 与商店一致：顶部筛选入口、条目卡片、底部分页、页脚刷新。服务端只返回下一页哨兵，不虚构总页数。
    return {
      title: command.view ? viewTitles[command.view] : '劫云榜',
      // 切换筛选固定回第 1 页，但保留当前搜索条件；「全部」按钮不带 filter。
      header: [
        { label: '全部劫云', command: listCommand(1, command.filter), selected: !command.view },
        { label: '可观望', command: listCommand(1, command.filter, 'watch'), selected: command.view === 'watch' },
        { label: '可捣乱', command: listCommand(1, command.filter, 'disrupt'), selected: command.view === 'disrupt' }
      ],
      sections,
      emptyText: command.view ? viewEmptyTexts[command.view] : '当前没有匹配的可观望渡劫事件。',
      footer: [
        { label: '刷新', command: listCommand(command.page, command.filter, command.view) },
        { label: '我的劫云', command: '/我的渡劫' }
      ],
      ...(events.length || command.page > 1
        ? {
            nav: { current: command.page, hasNext: events.length > pageSize, command: listCommand('{page}', command.filter, command.view) }
          }
        : {})
    };
  } catch (error) {
    return {
      title: '劫云查询未完成',
      sections: [
        {
          lines: [getCommandErrorMessage(error)],
          buttons: [
            {
              label: '重查原事件或列表',
              command: command.kind === 'observe' ? `/观望渡劫 ${command.eventId}` : listCommand(command.page, command.filter, command.view)
            },
            ...navigation
          ]
        }
      ]
    };
  }
}
