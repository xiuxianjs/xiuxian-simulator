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
const tabs = [
  {
    label: '综合榜',
    groups: ['实力成长', '道友互动'],
    boards: [
      ['/战力排行榜', '战力榜'],
      ['/同境战力榜', '同境战力榜'],
      ['/灵宠战力榜', '灵宠战力榜'],
      ['/境界排行榜', '境界榜'],
      ['/主线排行榜', '个人主线榜'],
      ['/妖塔排行榜', '妖塔榜'],
      ['/同届新秀榜', '同届新秀榜'],
      ['/通天塔', '通天塔'],
      ['/灵石榜', '灵石榜'],
      ['/灵晶榜', '灵晶榜'],
      ['/珍宝楼商誉榜', '珍宝楼商誉榜'],
      ['/小店排行', '小店榜'],
      ['/圣人排行榜', '圣人榜'],
      ['/人气排行榜', '人气榜']
    ]
  },
  {
    label: '玩法榜',
    groups: ['修仙百业', '竞技与活动', '其他'],
    boards: [
      ['/丹师排行榜', '丹师榜'],
      ['/锻造师榜', '锻造师榜'],
      ['/灵植师榜', '灵植师榜'],
      ['/宝录收藏榜', '宝录收藏榜'],
      ['/登天梯', '登天梯'],
      ['/凶兽排行', '凶兽榜'],
      ['/垂钓 积分榜', '钓仙会'],
      ['/竞技周榜', '竞技周榜'],
      ['/杀神榜', '杀神榜']
    ]
  },
  {
    label: '宗门榜',
    groups: ['宗门榜'],
    boards: [
      ['/宗门实力榜', '宗门实力榜'],
      ['/宗门天骄榜', '宗门天骄榜'],
      ['/宗门等级榜', '宗门等级榜'],
      ['/宗门声望榜', '宗门声望榜'],
      ['/宗门财富榜', '宗门财富榜'],
      ['/宗门灵脉榜', '宗门灵脉榜'],
      ['/宗门活跃榜', '宗门活跃榜'],
      ['/宗门成长榜', '宗门成长榜'],
      ['/灵脉宗门榜', '灵脉宗门榜'],
      ['/宗门主线榜', '宗门主线榜']
    ]
  }
] satisfies { label: string; groups: string[]; boards: [string, string][] }[];

const namedCommands = new Set(tabs.flatMap(tab => tab.boards.map(([command]) => command)));
const pageSize = 5;

export default onResponse(selects, async e => {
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
  const selection = /排行榜\s*(综合榜|玩法榜|宗门榜|2|3)(?:\s+(\d+))?$/u.exec(e.MessageText?.trim() ?? '');
  const tab =
    /^(?:[!！/#＃]\s*)?宗门(?:榜|排行)$/u.test(e.MessageText?.trim() ?? '') || selection?.[1] === '宗门榜' || selection?.[1] === '3'
      ? tabs[2]
      : selection?.[1] === '玩法榜' || selection?.[1] === '2'
        ? tabs[1]
        : tabs[0];
  const items = tab.boards.flatMap(([command, label]) => {
    const item = active.get(command);

    return item ? [{ ...item, label }] : [];
  });

  for (const [command, item] of active) {
    if (!namedCommands.has(command) && tab.groups.includes(item.group)) {
      items.push(item);
    }
  }

  const header = tabs.map(entry => ({ label: entry.label, selected: entry === tab, command: `/排行榜 ${entry.label}` }));

  if (tab === tabs[2] && items.length) {
    const groups = [
      { title: '宗门实力', start: 0, end: 2 },
      { title: '宗门发展', start: 2, end: 6 },
      { title: '宗门竞争', start: 6, end: 10 }
    ];
    const sections = groups.flatMap(({ title, start, end }) => {
      const buttons = tab.boards
        .slice(start, end)
        .filter(([command]) => active.has(command))
        .map(([command, label]) => ({ command, label, autoEnter: false }));

      if (!buttons.length) {
        return [];
      }

      return [
        {
          title,
          lines: buttons.length > 2 ? [' '] : [],
          lineActions: buttons.length > 2 ? [buttons.slice(0, 2)] : [],
          actions: buttons.length > 2 ? buttons.slice(2) : buttons
        }
      ];
    });

    await message.send(
      listBubble({
        isPrivate,
        bid,
        title: '排行榜',
        header,
        items: sections,
        footer: [
          { label: '我的宗门', command: '/我的宗门' },
          { label: '返回', command: '/排行榜' }
        ]
      })
    );

    return;
  }
  const total = Math.max(1, Math.ceil(items.length / pageSize));
  const current = Math.min(total, Math.max(1, Number(selection?.[2] ?? 1)));

  const offset = (current - 1) * pageSize;
  const entries = items.slice(offset, offset + pageSize).map((item, index) => ({
    title: item.label,
    id: offset + index + 1,
    lines: item.description ? [`说明：${item.description}`] : [],
    actions: [{ label: '查看榜单', command: item.command, autoEnter: false }]
  }));

  await message.send(
    listBubble({
      isPrivate,
      bid,
      title: '排行榜',
      header,
      items: entries.length ? entries : [{ lines: ['状态：暂无可用榜单'] }],
      nav: total > 1 ? { current, total, count: items.length, command: `/排行榜 ${tab.label} {page}`, autoEnter: false } : undefined,
      footer: [{ label: '返回我的资料', command: '/我的资料' }]
    })
  );
});
