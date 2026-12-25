import { guildActivityAction, weeklyNames } from '@src/response/guild/rivalry/res';
import { commandCharacterLength } from '@src/utils/commandPrefix';
import { mentionsRetiredFeature } from '@src/response/retiredFeatures';
import { adviceRenderer } from '@src/response/feedbackRenderer';
import { rankingFeedbackMarkdown, rankingFailureMarkdown } from './view';
import { useMessage } from '@src/utils/useMessage';
import { BUBBLE_LIMITS, listBubble } from '@src/response/presentation';
import { selects } from '@src/response/config';
import { parseLeaderboardMenu } from '@src/api/bot/leaderboard-catalog';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { FormatGui } from '@src/utils/messageHelper';
import { Format, onResponse, useEvent } from 'alemonjs';

type Board = [command: string, label: string];
type RankingTab = {
  label: string;
  groups: string[];
  sections: { title: string; boards: Board[] }[];
};

const tabs: RankingTab[] = [
  {
    label: '综合榜',
    groups: ['实力成长', '道友互动'],
    sections: [
      {
        title: '修为战力',
        boards: [
          ['/战力排行榜', '战力榜'],
          ['/同境战力榜', '同境战力榜'],
          ['/境界排行榜', '境界榜'],
          ['/灵宠战力榜', '灵宠战力榜']
        ]
      },
      {
        title: '历练成长',
        boards: [
          ['/主线排行榜', '个人主线榜'],
          ['/同届新秀榜', '同届新秀榜'],
          ['/妖塔排行榜', '妖塔榜'],
          ['/通天塔', '通天塔']
        ]
      },
      {
        title: '财富经营',
        boards: [
          ['/灵石榜', '灵石榜'],
          ['/灵晶榜', '灵晶榜'],
          ['/小店排行', '小店榜'],
          ['/珍宝楼商誉榜', '珍宝楼商誉榜']
        ]
      },
      {
        title: '道友声望',
        boards: [
          ['/圣人排行榜', '圣人榜'],
          ['/人气排行榜', '人气榜']
        ]
      }
    ]
  },
  {
    label: '玩法榜',
    groups: ['修仙百业', '竞技与活动', '其他'],
    sections: [
      {
        title: '修仙百业',
        boards: [
          ['/丹师排行榜', '丹师榜'],
          ['/锻造师榜', '锻造师榜'],
          ['/灵植师榜', '灵植师榜']
        ]
      },
      {
        title: '收藏垂钓',
        boards: [
          ['/宝录收藏榜', '宝录收藏榜'],
          ['/垂钓 积分榜', '钓仙会']
        ]
      },
      {
        title: '竞技挑战',
        boards: [
          ['/登天梯', '登天梯'],
          ['/竞技周榜', '竞技周榜'],
          ['/凶兽排行', '凶兽榜'],
          ['/杀神榜', '杀神榜']
        ]
      }
    ]
  },
  {
    label: '宗门榜',
    groups: ['宗门榜'],
    sections: [
      {
        title: '宗门实力',
        boards: [
          ['/宗门实力榜', '宗门实力榜'],
          ['/宗门天骄榜', '宗门天骄榜']
        ]
      },
      {
        title: '宗门发展',
        boards: [
          ['/宗门等级榜', '宗门等级榜'],
          ['/宗门声望榜', '宗门声望榜'],
          ['/宗门财富榜', '宗门财富榜'],
          ['/宗门灵脉榜', '宗门灵脉榜']
        ]
      },
      {
        title: '宗门周榜',
        boards: weeklyNames.map((name): Board => ['/排行榜 宗门榜 ' + name, '宗门' + name + '榜'])
      },
      {
        title: '宗门竞争',
        boards: [
          ['/宗门活跃榜', '宗门活跃榜'],
          ['/宗门成长榜', '宗门成长榜'],
          ['/灵脉宗门榜', '灵脉宗门榜'],
          ['/宗门主线榜', '宗门主线榜']
        ]
      }
    ]
  }
];

const namedCommands = new Set(tabs.flatMap(tab => tab.sections.flatMap(section => section.boards.map(([command]) => command))));

function boardSection(title: string, boards: Board[]) {
  const buttons = boards.map(([command, label]) => ({ command, label, autoEnter: false }));
  const lineActions: (typeof buttons)[] = [];

  while (buttons.length > BUBBLE_LIMITS.sectionButtons) {
    lineActions.push(buttons.splice(0, 2));
  }

  return { title, lines: lineActions.map(() => ' '), lineActions, actions: buttons };
}

export default onResponse(selects, async e => {
  const weekly = /^[!！/#＃]?排行榜\s+宗门榜\s+(\S+?)(?:\s+(上周))?(?:\s+(\d+))?$/u.exec(e.MessageText?.trim() ?? '');

  if (weekly && weeklyNames.includes(weekly[1])) {
    return guildActivityAction(e, { action: (weekly[2] ? 'prev' : 'week') + weeklyNames.indexOf(weekly[1]), page: Number(weekly[3] ?? 1) });
  }
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;

  const md = Format.createMarkdown();

  let menu: Awaited<ReturnType<typeof parseLeaderboardMenu>>;

  try {
    const [, parentNext] = useEvent();
    const response = await runRobotBusiness(
      e,
      'leaderboard.menu',
      {},
      parseLeaderboardMenu,
      parentNext,
      adviceRenderer(async reply => {
        rankingFeedbackMarkdown(reply, md);
        await message.send(FormatGui({ isPrivate, bid, title: '排行榜', content: md, footer: reply.buttons.length ? reply.buttons : undefined }));
      })
    );

    if (response.handled) {
      return;
    }
    menu = response.data;
  } catch (error) {
    rankingFailureMarkdown('leaderboard.menu', error instanceof Error ? error.message : '排行榜加载失败', md);
    void message.send(FormatGui({ isPrivate, bid, title: '排行榜', content: md }));

    return;
  }

  const active = new Map(
    menu.items
      .filter(
        item => !mentionsRetiredFeature(item.command) &&
          !mentionsRetiredFeature(item.label) &&
          commandCharacterLength(item.command) <= BUBBLE_LIMITS.commandCharacters
      )
      .map(item => [item.command, item])
  );
  const selection = /排行榜\s*(综合榜|玩法榜|宗门榜|2|3)(?:\s+\d+)?$/u.exec(e.MessageText?.trim() ?? '');
  const tab =
    /^(?:[!！/#＃]\s*)?宗门(?:榜|排行)$/u.test(e.MessageText?.trim() ?? '') || selection?.[1] === '宗门榜' || selection?.[1] === '3'
      ? tabs[2]
      : selection?.[1] === '玩法榜' || selection?.[1] === '2'
        ? tabs[1]
        : tabs[0];
  const items = tab.sections.flatMap(({ title, boards }) => {
    const available = boards.filter(([command]) => active.has(command));

    return available.length ? [boardSection(title, available)] : [];
  });

  // Keep newly advertised boards reachable before a dedicated group is assigned.
  const extra: Board[] = [];

  for (const [command, item] of active) {
    if (!namedCommands.has(command) && tab.groups.includes(item.group)) {
      extra.push([command, item.label]);
    }
  }
  if (extra.length) {
    items.push(boardSection('其他榜单', extra));
  }

  await message.send(
    listBubble({
      isPrivate,
      bid,
      title: '排行榜',
      header: tabs.map(entry => ({ label: entry.label, selected: entry === tab, command: `/排行榜 ${entry.label}` })),
      items: items.length ? items : [{ lines: ['状态：暂无可用榜单'] }],
      footer:
        tab.label === '宗门榜'
          ? [
              { label: '我的宗门', command: '/我的宗门' },
              { label: '返回', command: '/排行榜' }
            ]
          : [{ label: '返回我的资料', command: '/我的资料' }]
    })
  );
});
