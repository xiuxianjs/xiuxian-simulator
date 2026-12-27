import { guildActivityAction, rivalryCommand } from '@src/response/guild/rivalry/res';
import { parseRobotActivityHub } from '@src/api/bot/activity-hub';
import { fishingBossNoticeCommand } from '@src/notification/presentation';
import { selects } from '@src/response/config';
import { checkEncounterAfterPanel } from '@src/response/onlineEncounter/afterPanel';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { isWanhuafangEnabled } from '@src/utils/appConfig';
import { markdownButtonLabel } from '@src/utils/buttonLabel';
import type { BubbleSection } from '@src/response/presentation/sections';
import { presentationCommandFilter } from '@src/utils/featureVisibility';
import { parseGameTime } from '@src/utils/gameTime';
import { FormatGui } from '@src/utils/messageHelper';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { useMessage } from '@src/utils/useMessage';
import { Format, onResponse, useEvent } from 'alemonjs';
import { buildBubble } from '@src/response/presentation/bubble';
/**
 * 产品定位：/我的活动 是机器人的「玩法大厅」，同时承载常驻玩法与运营活动。
 * 下列入口按服务端当前境界规则展示；未开放玩法在天书中预告。
 * 入口可见不代表允许参与：境界、开放时间、次数等资格由目标玩法的服务端校验，
 * 本菜单不复制准入规则。新增同类公共玩法时，也应在大厅提供可发现的入口。
 */
// 个人页的即时事件和时空活动由服务端决定是否显示，其余入口按用途排列。
// 宗门各入口与个人活动使用同一行式。
const PERSONAL_ROWS = [
  { label: '半月活动', command: '/半月活动', introduction: '每月第三个周日开启' },

  // 新人和回归
  { label: '新人狂欢', command: '/新人狂欢', introduction: '初入仙途，寻仙问道' },
  { label: '回归活动', command: '/回归活动', introduction: '查看回归资格与签到奖励' },

  // 日常与成就
  { label: '活跃任务', command: '/日常活跃', introduction: '我修，这仙我修还不成嘛' },
  { label: '我的奇遇', command: '/我的奇遇', introduction: '难道他才是主角' },
  { label: '成就', command: '/成就', introduction: '天才只是见我的门槛' },
  { label: '邀请奖励', command: '/邀请奖励', introduction: '举杯，共饮天上水' },

  // 挑战
  { label: '通天塔', command: '/通天塔', introduction: '既见仙人，为何不拜' },
  { label: '镇妖塔', command: '/妖塔', introduction: '魔可虾，妖亦可虾' },
  { label: '登天梯', command: '/登天梯', introduction: '谁敢言不败，谁敢言无敌' },
  { label: '稻草人', command: '/稻草人', introduction: '查看标准靶与配装试战' },
  { label: '上古遗珍', command: '/上古遗珍', introduction: '夺天地之造化' },
  { label: '沧澜钓仙会', command: '/垂钓 大赛', introduction: '我垂钓诸天万界' },

  // 经营
  { label: '锻造委托', command: '/锻造委托', introduction: '查看发出的委托和待接的订单' },
  { label: '商运', command: '/商运', introduction: '道友就是我粮仓' },
  { label: '珍宝楼', command: '/珍宝楼', introduction: '大佬也得来我这里买神器' },

  // 休闲
  { label: '怡红院', command: '/怡红院', introduction: '调息、勾栏与听曲' },
  { label: '万花坊', command: '/万花坊', introduction: '押灵石，猜大小' },

  // 悬赏与榜单
  { label: '悬赏', command: '/悬赏榜', introduction: '今日恩怨，今日了' },
  { label: '追击榜', command: '/追击榜', introduction: '帮道友追回被劫原物' },
  { label: '劫云榜', command: '/劫云榜', introduction: '落子无悔啊，落子无悔' },
  { label: '杀神榜', command: '/杀神榜', introduction: '管虾不管埋，以虾证道' },
  { label: '风云榜', command: '/排行榜', introduction: '唯有吾，敢称天下第一' }

  // { label: '小店', command: '/小店', introduction: '逛逛道友小店' }, // 小店下架
];

const GUILD_ROWS = [
  { label: '宗门踢馆', command: '/宗门活动 踢馆', introduction: '连闯三关夺旗，赢矿石抵扣' },
  { label: '宗门押镖', command: '/宗门活动 押镖', introduction: '运镖护援争灵晶，遇袭可求援' },
  { label: '天下擂台', command: '/宗门活动 天下擂台', introduction: '攻擂拿残页，为本宗争分' },
  { label: '镇宗神兽', command: '/宗门活动 镇宗神兽', introduction: '每期照料四天得精炼石' },
  { label: '宗门综合榜', command: '/排行榜 宗门榜 综合', introduction: '看本宗排名与灵晶档位' },
  { label: '灵脉攻防战', command: '/灵脉攻防战', introduction: '争夺秘境，为宗门拓土' },
  { label: '宗门榜', command: '/排行榜 宗门榜', introduction: '查看各宗实力与周榜名次' },
  { label: '宗门战报', command: '/宗门活动 宗门战报', introduction: '回顾本宗近期战况' },
  { label: '我的奖励', command: '/宗门活动 战利品', introduction: '查看并领取个人战利品' },
  { label: '宗门活跃', command: '/宗门日常', introduction: '做日常任务，领活跃奖励' },
  { label: '宗门挖矿', command: '/宗门挖矿', introduction: '为宗门采灵石，赚个人贡献' },
  { label: '宗门祭祖', command: '/祭祀祖师', introduction: '献供品，涨活跃，得贡献' },
  { label: '宗门主线', command: '/宗门主线', introduction: '与同门闯关，领灵晶' },
  { label: '宗门战备', command: '/宗门战备', introduction: '提升个人战备与团队战阵' },
  { label: '宗门灵晶', command: '/宗门活动 宗门灵晶', introduction: '查本周预估与上周到账' },
  { label: '宗门商店', command: '/宗门商店', introduction: '用宗门贡献兑换物品' }
];

export default onResponse(selects, async e => {
  if (/^[!！/#＃]?宗门活动\s+/u.test((e.MessageText ?? '').trim())) {
    return guildActivityAction(e);
  }
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = isPrivateEvent(e);
  const isGuild = /^[!！/#＃]?宗门活动$/.test((e.MessageText ?? '').trim());
  const platform = String(e.Platform ?? '').toLowerCase();
  const canSeeWanhuafang = isWanhuafangEnabled() && isPrivate && e.Target?.scope !== 'group' && (platform === 'qq' || platform === 'qq-bot');
  const [, next] = useEvent();
  const loaded = await runRobotBusiness(e, 'activity.hub', isGuild && isPrivate ? { private: true } : {}, parseRobotActivityHub, next, async reply => {
    await message.send(FormatGui({ isPrivate, bid, title: '', content: Format.createMarkdown().addText(reply.text) }));
  });

  if (loaded.handled) {
    return;
  }
  const allowed = await presentationCommandFilter(e);
  const fishingBoss = isGuild ? undefined : fishingBossNoticeCommand(loaded.data.fishingBossEventId);
  const entries = (
    isGuild
      ? GUILD_ROWS
      : [
          ...(fishingBoss ? [{ label: '垂钓奇遇', command: fishingBoss, introduction: '上古龙鲤现身，查看挑战' }] : []),
          ...(loaded.data.springVisible ? [{ label: '新春', command: '/新春', introduction: '三灯选装备，六灯选功法，往周可补' }] : []),
          ...(loaded.data.planeActivityVisible ? [{ label: '时空活动', command: '/时空活动', introduction: '签到与时空任务' }] : []),
          ...PERSONAL_ROWS
        ]
  ).filter(entry => {
    const wanhuafangVisible = entry.command !== '/万花坊' || canSeeWanhuafang;
    const pursuitVisible = entry.command !== '/追击榜' || loaded.data.pursuitAvailable === true;

    return wanhuafangVisible && pursuitVisible && (entry.command === fishingBoss || allowed(entry.command));
  });
  const sections: BubbleSection[] = [];
  const panel = loaded.data.guildDashboard;
  const highlights = new Map<string, string>();

  if (!isGuild && panel && loaded.data.access.hasGuild) {
    const rescue = panel.Buttons.find(b => b.Action === 'rescue' && Number.isSafeInteger(b.Target) && b.Target > 0);
    const line = panel.Lines.find(value => value.startsWith('求援：'));

    if (rescue && line) {
      const target = rivalryCommand('rescue', rescue.Target);

      sections.push({ lines: [line], actions: [{ label: '立即救援', command: target }] });
    }
  }
  if (isGuild && panel) {
    const actions = allowed('/宗门活动 宗门动态') ? [{ label: '宗门动态', command: '/宗门活动 宗门动态', autoEnter: false }] : [];
    const lines: string[] = [];

    for (const item of panel.Buttons.filter(
      b => b &&
        ['rescue', 'answerRing', 'gate', 'evolve', 'journey', 'cars', 'union'].includes(b.Action) &&
        Number.isSafeInteger(b.Target) &&
        b.Target >= 0 &&
        typeof b.Label === 'string'
    ).slice(0, 2)) {
      const target = rivalryCommand(item.Action, item.Target);

      actions.push({ label: markdownButtonLabel(item.Label), command: target, autoEnter: false });
    }
    const priorities = [
      /^求援：/u,
      /^请战：/u,
      /^(踢馆|押镖|擂台|神兽)：.*追平/u,
      ...(isPrivate ? [/^待领取：/u] : []),
      /^追赶：/u,
      /^动员：/u,
      /^追讨：/u,
      /^投票：/u,
      /^冠军：/u,
      /^巡游：/u,
      ...(isPrivate ? [/^次数：/u] : []),
      /^同心：/u
    ];
    const summary = priorities
      .map(pattern => panel.Lines.find(line => pattern.test(line)))
      .filter(Boolean)
      .slice(0, 3);

    for (const line of summary) {
      if (line) {
        lines.push(line);
      }
    }
    for (const prefix of ['周奖：', '达标：']) {
      const fact = panel.Lines.find(line => line.startsWith(prefix));

      if (fact) {
        lines.push(fact);
      }
    }
    // Use the relevant live score instead of repeating it above a generic introduction.
    for (const [prefix, command] of [
      ['踢馆', '/宗门活动 踢馆'],
      ['押镖', '/宗门活动 押镖'],
      ['擂台', '/宗门活动 天下擂台'],
      ['神兽', '/宗门活动 镇宗神兽']
    ]) {
      if (!entries.some(entry => entry.command === command)) {
        continue;
      }
      const score = panel.Lines.find(line => line.startsWith(prefix + '：') && line.includes('追平'));

      if (score) {
        highlights.set(command, score);
      }
    }
    const facts = lines.filter(line => ![...highlights.values()].includes(line));
    const lineActions = facts.map((): typeof actions => []);
    const remaining = actions.filter(button => {
      const matches = facts
        .map((line, index) => ({ line, index }))
        .filter(({ line }) => {
          if (button.command.startsWith('/宗门活动 救援 ')) {
            return line.startsWith('求援：') && line.match(/#(\d+)/u)?.[1] === button.command.split(' ').at(-1);
          }

          return (
            (button.command.startsWith('/宗门活动 接手攻擂 ') && line.startsWith('请战：')) ||
            (button.command === '/宗门活动 宗门同心' && line.startsWith('同心：')) ||
            (button.command === '/宗门活动 神兽进化' && line.startsWith('投票：'))
          );
        });

      if (matches.length !== 1 || lineActions[matches[0].index].length) {
        return true;
      }
      lineActions[matches[0].index].push({ ...button, autoEnter: false });

      return false;
    });

    if (remaining.length || facts.length) {
      sections.push({ lines: facts, lineActions, tightLineAction: true, actions: remaining });
    }
  }

  for (const entry of entries) {
    const lines = [highlights.get(entry.command)?.split('：').slice(1).join('：') ?? entry.introduction];

    if (entry.command === '/灵脉攻防战') {
      const { activeStartAt, activeEndAt } = loaded.data.guildSecretRealmWar;
      const start = parseGameTime(activeStartAt);
      const end = parseGameTime(activeEndAt);

      if (start && end && start.year() > 1 && end.isAfter(start)) {
        const sameDay = start.isSame(end, 'day');
        const date = start.year() === end.year() ? 'MM-DD' : 'YYYY-MM-DD';
        const clock = start.second() || end.second() ? 'HH:mm:ss' : 'HH:mm';

        lines.push(`开放：${start.format(date + ' ' + clock)}–${end.format(sameDay ? clock : date + ' ' + clock)}`);
      }
    }

    sections.push({ lines, actionsFirst: true, actions: [{ label: entry.label, command: entry.command, autoEnter: false }] });
  }
  if (!sections.length) {
    sections.push({ plain: true, lines: ['当前暂无已开放入口，可查阅天书了解解锁条件。'] });
  }

  const header: { label: string; command: string; selected?: boolean }[] = [
    ...(allowed('/个人活动') ? [{ label: '个人', selected: !isGuild, command: '/个人活动' }] : []),
    ...(GUILD_ROWS.some(entry => allowed(entry.command)) ? [{ label: '宗门', selected: isGuild, command: '/宗门活动' }] : [])
  ];

  await checkEncounterAfterPanel(
    e,
    'activity',
    message,
    message.send(
      buildBubble({
        isPrivate,
        bid,
        title: isGuild ? '宗门风云 · 同门共荣' : '修仙界风云',
        header: header.map(button => ({ ...button, autoEnter: false })),
        sections: sections.map(section => ({ ...section, actions: section.actions?.map(button => ({ ...button, autoEnter: false })) }))
      })
    )
  );
});
