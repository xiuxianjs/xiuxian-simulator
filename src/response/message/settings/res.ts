import { commandText } from '@src/utils/commandPrefix';
import { markdownButtonLabel } from '@src/utils/buttonLabel';
import { describeNotificationGroup } from '@src/notification/channel';
import type { NotificationTarget } from '@src/types/notification';
import { useMessage } from '@src/utils/useMessage';
import App from '@src/response-apps/message/settings/app';
import { selects } from '@src/response/config';
import { groupSection } from '@src/response/groupSubscription/view';
import { section, type BubbleAction, type BubbleSection } from '@src/response/presentation/sections';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { FormatGui } from '@src/utils/messageHelper';
import { Format, onResponse, useEvent } from 'alemonjs';

const categories = ['战斗', '修炼', '社交', '通知'] as const;
const footer = [
  [{ label: '自动任务', command: '/任务面板 自动' }],
  [
    { label: '回仙途百事', command: '/更多' },
    { label: '返回资料', command: '/我的资料' }
  ]
];

const setting = (title: string, state: string, description: string, actions: BubbleAction[]): BubbleSection => ({
  title,
  lines: ['状态：' + state, '说明：' + description],
  actions
});

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const match = (e.MessageText ?? '').trim().match(/^[!！/#＃]?(我的设置|群订阅)(?:\s+(战斗|修炼|社交|通知|\d+))?$/u);

  if (!match) {
    return next();
  }
  const [, entry, argument] = match;
  const page =
    argument && /^\d+$/.test(argument)
      ? Math.min(categories.length, Math.max(1, Number(argument)))
      : argument
        ? categories.indexOf(argument as (typeof categories)[number]) + 1
        : entry === '群订阅'
          ? 4
          : 1;
  const category = categories[page - 1];
  const bid = e.UserId;
  const isPrivate = isPrivateEvent(e);
  const inGroup = !isPrivate && Boolean(e.ChannelId);
  const frame = { isPrivate, bid, title: '修行设置' };
  const failure = () => message.send(
      FormatGui({
        ...frame,
        content: Format.createMarkdown().addBlockquote(section({ lines: ['状态：获取设置失败，请稍后再试。'] })),
        footer: [[{ label: '重试', command: '/我的设置 ' + page }], ...footer.slice(1)]
      })
    );

  try {
    const result = await App({ event: e, next, includeGroup: inGroup });

    if (!result) {
      return;
    }
    if (result.code !== 'OK') {
      await failure();

      return;
    }

    const config = result.data;
    const md = Format.createMarkdown();

    for (const row of [categories.slice(0, 2), categories.slice(2)]) {
      row.forEach((item, index) => {
        if (index > 0) {
          md.addText(' ');
        }
        md.addButton(markdownButtonLabel(item, category === item), { data: commandText('/我的设置 ' + item), autoEnter: false });
      });
      md.addNewline();
    }
    md.addNewline();
    const sections: BubbleSection[] = [];

    if (category === '战斗') {
      const isAuto = config.dungeonBattleMode === 'auto';
      const noMental = config.teamDungeonNoMental;

      sections.push(
        setting('秘境战法', isAuto ? '自动' : '手动', isAuto ? '挑战后自动战斗至通关或失败。' : '每层手动确认继续挑战，可随时撤退保全收益。', [
          { label: isAuto ? '改为手动' : '改为自动', command: isAuto ? '/配置秘境模式 手动' : '/配置秘境模式 自动' }
        ]),
        setting('组队精力', noMental ? '不消耗' : '正常消耗', '不消耗精力时，不获得收益、不消耗次数；单人挑战仍按原规则结算。', [
          { label: noMental ? '正常消耗' : '不消耗', command: noMental ? '/配置组队精力 消耗' : '/配置组队精力 不消耗' }
        ])
      );
    } else if (category === '修炼') {
      const overflowConfirmation = config.experienceOverflowConfirmation !== false;

      sections.push(
        setting('闭关设置', config.meditationAutoBoost ? '自动加速已开启' : '自动加速已关闭', '在修行静室查看闭关条件及自动加速设置。', [
          { label: '查看洞府', command: '/我的洞府' }
        ]),
        setting(
          '修为溢出确认',
          overflowConfirmation ? '开启' : '关闭',
          overflowConfirmation ? '修为将超过上限时先确认；确认后仍只入账到上限。' : '修为超过上限时直接按上限入账，不再二次确认。',
          [{ label: overflowConfirmation ? '关闭' : '开启', command: `/配置修为溢出确认 ${overflowConfirmation ? '关闭' : '开启'}` }]
        ),
        {
          title: '购置确认',
          lines: [
            `灵晶：${config.confirmSpiritCrystal > 0 ? `≥ ${config.confirmSpiritCrystal}` : '关闭'}`,
            `道晶：${config.confirmDaoCrystal > 0 ? `≥ ${config.confirmDaoCrystal}` : '关闭'}`,
            '说明：商城或珍宝楼购买总价达到阈值时，需二次确认。'
          ],
          actions: [
            { label: '灵晶确认额', command: '/配置灵晶确认' },
            { label: '道晶确认额', command: '/配置道晶确认' }
          ]
        }
      );
    } else if (category === '社交') {
      const friend = config.autoApproveFriendTeam;
      const invited = config.teamInviteEnabled;
      const hidden = config.hideProfile;
      const autoAcceptLabels = { none: '关闭', all: '所有人', friend: '仅好友', companion: '仅道侣' };
      const accept = config.teamAutoAcceptInvite;

      sections.push(
        setting('好友自动入队', friend ? '开启' : '关闭', '开启后，好友申请加入你的队伍时自动通过审批。', [
          { label: friend ? '关闭' : '开启', command: `/配置好友自动审批进队 ${friend ? '关闭' : '开启'}` }
        ]),
        setting('接受组队邀请', invited ? '开启' : '关闭', '关闭后，其他队长将无法向你发送队伍邀请。', [
          { label: invited ? '关闭' : '开启', command: `/配置接受队伍邀请 ${invited ? '关闭' : '开启'}` }
        ]),
        setting(
          '自动赴约',
          autoAcceptLabels[accept] ?? '关闭',
          '符合条件的队伍邀请将自动同意并直接入队。',
          Object.entries(autoAcceptLabels)
            .filter(([key]) => key !== accept)
            .map(([, label]) => ({ label, command: '/配置自动同意队伍邀请 ' + label }))
        ),
        setting('隐去行迹', hidden ? '开启' : '关闭', '开启后，他人仅能查看你的基本信息。', [
          { label: hidden ? '关闭' : '开启', command: `/配置信息隐藏 ${hidden ? '关闭' : '开启'}` }
        ])
      );
    } else {
      sections.push(groupSection(e, inGroup, config.subscription));
      if (inGroup) {
        try {
          if (config.groupSnapshotUnavailable) {
            throw new Error('群通道缓存不可用');
          }
          const scope = e.Target?.scope === 'channel' || e.SpaceId?.startsWith('GUILD:') ? 'channel' : 'group';
          const target: NotificationTarget = { platform: String(e.Platform), BotId: e.BotId, scope, targetId: String(e.ChannelId) };
          const lines = await describeNotificationGroup(target, bid, config.groupSnapshot ?? null);

          if (lines.length) {
            sections.push({ title: '本群通道', lines });
          }
        } catch {
          sections.push({ title: '本群通道', lines: ['状态：群通道状态暂时无法确认。'] });
        }
        sections.push({ lines: ['说明：通知优先发往订阅群，无法投递时尝试已知私聊地址，也可在通知记录中查阅。'] });
      }
      sections.push({
        title: '个人通知',
        lines: ['说明：查看各类主动通知开关与历史记录。'],
        actions: [
          { label: '通知设置', command: '/通知设置' },
          { label: '通知记录', command: '/我的通知' }
        ]
      });
    }

    for (const item of sections) {
      md.addBlockquote(section(item)).addNewline();
    }
    await message.send(
      FormatGui({
        ...frame,
        header: [
          { label: '我的称号', command: '/我的称号' },
          { label: '藏经阁', command: '/更多 游戏资料' },
          { label: '账号安护', command: '/安全中心' }
        ],
        content: md,
        nav: { current: page, total: categories.length, command: '/我的设置 {page}', autoEnter: false },
        footer
      })
    );
  } catch {
    await failure();
  }
});
