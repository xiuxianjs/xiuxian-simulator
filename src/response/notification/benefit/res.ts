import { onResponse, useEvent } from 'alemonjs';
import { currentGroup, decode, decodeBenefitPage, type View } from './contract';
import { selects } from '@src/response/config';
import { buildBubble, type BubbleInput } from '@src/response/presentation';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { useMessage } from '@src/utils/useMessage';

const home = { label: '返回福利', command: '/群主福利' };
const players = { label: '注册玩家', command: '/群主福利 玩家 1' };
const history = { label: '发放记录', command: '/群主福利 记录 1' };
const displayName = (value: string) => value.replace(/[^\p{L}\p{N}·]/gu, '').slice(0, 16) || '道友';

function parse(text: string) {
  const parts = text
    .trim()
    .replace(/^[/#＃!！]/, '')
    .split(/\s+/);

  if (parts.length === 1) {
    return { action: 'home' };
  }
  const [, cmd, arg] = parts;

  if (parts.length <= 3 && (cmd === '玩家' || cmd === '记录') && (!arg || /^[1-9]\d{0,7}$/.test(arg))) {
    return { action: cmd === '玩家' ? 'players' : 'history', page: Number(arg || 1) };
  }
  if (parts.length === 3 && cmd === '指定' && /^[1-9]\d{0,14}$/.test(arg)) {
    return { action: 'preview', userId: Number(arg) };
  }
  if (parts.length === 3 && cmd === '确认' && /^r1_[a-z0-9]+_qb_[a-z0-9]+_[0-9a-f]{24}$/.test(arg)) {
    return { action: 'confirm', reference: arg };
  }

  return undefined;
}

function render(v: View | ReturnType<typeof decodeBenefitPage>, action: string, privateChat: boolean): BubbleInput {
  const common = { isPrivate: privateChat, bar: false as const };

  if ('kind' in v) {
    const roster = v.kind === 'players';
    const sections = roster
      ? v.players.map(p => ({
          title: displayName(p.name),
          id: p.id,
          lines: [
            `活跃：${p.active.filter(Boolean).length}天 · ${p.active.flatMap((active, i) => (active ? [v.dates[i].slice(3) + '日'] : [])).join(' ') || '近7天未活跃'}`
          ],
          actions: v.remaining ? [{ label: '指定月卡', command: `/群主福利 指定 ${p.id}` }] : []
        }))
      : v.players.map(p => ({ title: '月卡', id: p.id, lines: [`时间：${p.date}`] }));

    return {
      ...common,
      title: roster ? `本群注册 · ${v.dates[0]} 至 ${v.dates[6]}` : '月卡发放记录',
      sections: sections.length ? sections : [{ lines: [roster ? '状态：暂无本群注册玩家' : '状态：暂无发放记录'] }],
      nav: v.pages > 1 ? { current: v.page, total: v.pages, command: `/群主福利 ${roster ? '玩家' : '记录'} {page}` } : undefined,
      footer: [home]
    };
  }
  if (action === 'preview' || action === 'confirm') {
    if (!Number.isSafeInteger(v.recipient) || !Number.isSafeInteger(v.days) || (action === 'preview' ? !v.reference || !v.name : !v.granted)) {
      throw new Error('月卡结果无效');
    }

    return {
      ...common,
      title: v.granted ? '月卡已发放' : '确认赠送月卡',
      sections: [
        {
          title: displayName(v.name ?? '道友'),
          id: v.recipient,
          lines: [
            `权益：月卡 × ${v.days}天`,
            `本月剩余：${v.remaining}人`,
            v.granted ? '结果：已到账，重复确认不会再次发放' : '说明：占用本群1个名额，确认后不可撤回'
          ]
        }
      ],
      footer: v.granted ? [history, home] : [{ label: '确认赠送', command: `/群主福利 确认 ${v.reference}` }, players, home]
    };
  }
  const lines = [
    `群人数：${v.members}人 · 本群注册：${v.registered}人`,
    `今日活跃：${v.active[6]}人`,
    `本月名额：${v.limit}人 · 已发${v.used}人 · 剩余${v.remaining}人`
  ];

  if (v.nextLimit) {
    lines.push(`下一档：${v.nextLimit}人 · 群人数需${v.nextMembers}人，还差${v.missingMembers}人 · 日活需${v.nextActive}人，还差${v.missingActive}人`);
  }
  lines.push(
    '',
    '近7日活跃（含今天）',
    ...v.dates.map((d, i) => `${d}：${v.active[i]}人`),
    '',
    '统计：本群注册玩家每日成功使用游戏指令，每人计一次。每月1日重置名额。'
  );
  if (!privateChat) {
    lines.push('请在15分钟内私聊本机器人发送 /群主福利，选择玩家并确认赠送月卡。');
  }

  return { ...common, title: '群主福利', sections: [{ lines }], footer: privateChat ? [players, history] : undefined };
}

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const privateChat = e.Target?.scope === 'c2c';
  const botId = e.Target?.BotId ?? e.BotId;
  const tip = (text: string) => message.send(
      buildBubble({
        isPrivate: privateChat,
        bid: e.UserId,
        title: '群主福利',
        sections: [{ lines: [text] }],
        bar: false,
        footer: privateChat ? [home] : undefined
      })
    );
  const input = parse(e.MessageText ?? '');

  if (e.Platform !== 'qq-bot' || !botId || !e.UserId || (!privateChat && e.Target?.scope !== 'group')) {
    await tip('请先在 QQ 群内发送 /群主福利。');

    return;
  }
  if (!input) {
    await tip('请发送 /群主福利，从注册玩家中选择月卡领取人。');

    return;
  }
  const group = await currentGroup(e, botId, privateChat).catch(() => null);

  if (!group) {
    await tip(
      group === false
        ? '仅当前群主可以使用。'
        : group === null
          ? '暂时无法核实群身份或人数，请稍后重试。'
          : '请先在要管理的 QQ 群内发送 /群主福利，再回到私聊。'
    );

    return;
  }
  if (!privateChat && input.action !== 'home') {
    await tip('请私聊本机器人发送 /群主福利，查看名单或指定月卡。');

    return;
  }
  try {
    const { action } = input;
    const pageOnly = action === 'players' || action === 'history';
    const result = await runRobotBusiness(
      e,
      'account.group-benefit',
      { ...group, ...input, ...(pageOnly ? { pageOnly: true } : {}) },
      raw => pageOnly ? decodeBenefitPage(raw, action) : decode(raw),
      next
    );

    if (!result.handled) {
      await message.send(buildBubble({ ...render(result.data, input.action, privateChat), bid: e.UserId }));
    }
  } catch {
    await tip(input.action === 'confirm' ? '发放结果暂未确认，请先查看发放记录。' : '暂时无法查看群主福利，请稍后重试。');
  }
});
