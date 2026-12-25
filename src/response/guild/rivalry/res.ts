import { useEvent } from 'alemonjs';
import { isPrivateEvent } from '@src/utils/privateEvent';
import type { GameEvent } from '@src/types/event';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { bubbleIssues, buildBubble, type BubbleInput, type BubbleAction, type BubbleSection } from '@src/response/presentation';
import { useMessage } from '@src/utils/useMessage';

import { actionsByName, reference, type Reply, parse, publicLines, privatePages, rivalryCommand } from './contract';
export { rivalryCommand, weeklyNames } from './contract';

const confirmLabels = new Map(
  Object.entries({
    踢馆预览: '开始踢馆',
    攻擂预览: '开始攻擂',
    神兽切磋: '开始对决',
    镖车出发: '立即发车',
    拦截镖车: '开始拦截',
    同门救援: '出战救援',
    同门协助: '授权出战',
    神兽游历: '出发游历',
    确认血脉: '选定血脉',
    确认血脉重选: '确认重选',
    神兽进化: '开启投票',
    投入灵粮: '确认投入',
    供养材料: '确认购买',
    攻擂补给: '领取补给',
    选择镖旗: '兑换镖旗',
    续写奇遇: '选定结局',
    古道探碑: '收录碑文',
    补录残篇: '确认补录',
    商店定向到货: '指定商品'
  })
);

export function rivalryBubble(v: Reply, isPrivate: boolean, bid: string): BubbleInput {
  const privateAction = privatePages.get(v.Title);

  if (!isPrivate && privateAction) {
    return {
      title: '宗门活动',
      bid,
      isPrivate,
      sections: [{ lines: ['私聊机器人发送：' + rivalryCommand(privateAction)] }],
      footer: [{ label: '返回活动', command: rivalryCommand('home') }]
    };
  }
  const kick = v.Title === '宗门踢馆' && !v.Ref;
  const targets: BubbleAction[] = [];
  const actions: BubbleAction[] = [];
  let defense: BubbleAction | undefined;

  for (const b of v.Buttons ?? []) {
    if (!isPrivate && ((v.Title === '投票成功' && b.Action === 'vote') || (v.Title === '照料完成' && b.Action === 'feed'))) {
      continue;
    }
    const button = { label: b.Action === 'peers' ? '推荐对手' : b.Label, command: rivalryCommand(b.Action, b.Target) };

    if (kick && b.Action === 'defend' && !b.Target) {
      defense = button;
    } else if ((kick && b.Action === 'gate') || (v.Title === '我的山门' && !v.Ref && b.Action === 'guard' && b.Target > 0)) {
      targets.push(button);
    } else {
      actions.push(button);
    }
  }

  if (v.Ref) {
    if (v.Title === '踢馆预览') {
      actions.push({ label: '换个对手', command: rivalryCommand('peers') });
    }
    actions.unshift({ label: confirmLabels.get(v.Title) ?? '确认', command: '/宗门活动 确认 ' + v.Ref });
  }
  const sections: BubbleSection[] = [];
  const lines = isPrivate ? (v.Lines ?? []) : publicLines(v.Title, v.Lines ?? []);
  const pursuit = v.Title === '复仇追镖';
  const prefix = pursuit ? '目标：' : '镖车：';

  if (v.Title === '神兽进化' && !v.Ref && lines.filter(line => line.startsWith('效果：')).length === 2) {
    const first = lines.findIndex(line => line.startsWith('效果：')) - 1;

    sections.push({ lines: lines.slice(0, first) });
    sections.push({ lines: lines.slice(first, first + 2) });
    sections.push({ lines: lines.slice(first + 2), actions: actions.splice(0, 3) });
  } else if (v.Title === '神兽对决' && !v.Ref && lines.some(line => line.startsWith('对手：'))) {
    const first = lines.findIndex(line => line.startsWith('对手：'));

    sections.push({ lines: lines.slice(0, first) });
    for (const line of lines.slice(first)) {
      sections.push({ lines: [line], actions: line.startsWith('对手：') ? actions.splice(0, 1) : [] });
    }
  } else if (targets.length) {
    sections.push({ lines, actions: targets.splice(0, 3) });
    while (targets.length) {
      sections.push({ lines: [], actions: targets.splice(0, 3), plain: true });
    }
  } else if (v.Title === '同门救援' && !v.Ref && lines.some(line => line.startsWith('求援：'))) {
    const first = lines.findIndex(line => line.startsWith('求援：'));

    sections.push({ lines: lines.slice(0, first), actions: actions.splice(0, 1) });
    for (const line of lines.slice(first)) {
      sections.push({ lines: [line], actions: actions.splice(0, 1) });
    }
  } else if ((v.Title === '天下镖行' || pursuit) && lines.some(line => line.startsWith(prefix))) {
    const first = lines.findIndex(line => line.startsWith(prefix));

    sections.push({ lines: lines.slice(0, first) });
    for (let i = first; i < lines.length;) {
      let end = i + 1;

      while (end < lines.length && !lines[end].startsWith(prefix)) {
        end++;
      }
      sections.push({ lines: lines.slice(i, end), actions: actions.splice(0, pursuit ? 3 : 2) });
      i = end;
    }
  } else if (v.Title === '宗门灵晶') {
    const last = lines.findIndex(line => line.startsWith('上周：'));

    const current = last < 0 ? lines : lines.slice(0, last);
    const rules = current.findIndex(line => line.startsWith('护援：'));

    sections.push({ lines: rules < 0 ? current : current.slice(0, rules), actions: actions.splice(0, 3) });
    if (rules >= 0) {
      sections.push({ lines: current.slice(rules) });
    }
    if (last >= 0) {
      sections.push({ lines: lines.slice(last), actions: actions.splice(0, 3) });
    }
  } else if (v.Title === '宗门动态') {
    const firstRank = lines.findIndex(line => line.startsWith('踢馆：'));

    sections.push({
      lines: lines.slice(0, firstRank < 0 ? lines.length : firstRank),
      actions: actions.splice(0, Math.min(3, Math.max(0, actions.length - 5)))
    });
    if (firstRank >= 0) {
      sections.push({ lines: lines.slice(firstRank), actions: actions.splice(0, 3) });
    }
  } else {
    sections.push({ lines, actions: actions.splice(0, 3) });
  }

  while (actions.length) {
    sections.push({ lines: [], actions: actions.splice(0, 3), plain: true });
  }
  const input: BubbleInput = {
    title: v.Title === '旗鼓相当' ? '推荐对手' : v.Title,
    bid,
    isPrivate,
    sections,
    footer: [...(defense ? [defense] : []), { label: v.Back === 'rankings' ? '返回宗门榜' : '返回', command: rivalryCommand(v.Back) }]
  };

  if (isPrivate && v.Title === '宗门灵晶' && !v.Ref && lines.some(line => line.startsWith('到账：'))) {
    input.footer = [
      { label: '上古遗珍', command: '/上古遗珍' },
      { label: '时空商店', command: '/时空活动 商店' },
      { label: '返回', command: rivalryCommand(v.Back) }
    ];
  }
  if (v.List) {
    input.nav = { current: v.Current, total: v.Pages, count: v.Count, command: rivalryCommand(v.List) + ' {page}' };
  }
  if (bubbleIssues(input).length) {
    throw Error('宗门活动气泡格式异常');
  }

  return input;
}
export async function guildActivityAction(e: GameEvent, weekly?: { action: string; page: number }) {
  const [, next] = useEvent();
  const [, op, arg, ...rest] = (e.MessageText ?? '')
    .trim()
    .replace(/^[!！/#＃]/u, '')
    .split(/\s+/u);
  let action = actionsByName.get(op);

  const [message] = useMessage();
  const isPrivate = isPrivateEvent(e);
  const bid = e.UserId ?? '';
  const fail = async () => {
    await message.send(
      buildBubble({
        title: weekly ? '宗门榜' : '宗门活动',
        isPrivate,
        bid,
        sections: [{ lines: ['状态：入口已过期或暂时不可用，请刷新查看战绩'] }],
        footer: weekly ? [{ label: '返回宗门榜', command: '/排行榜 宗门榜' }] : [{ label: '返回活动', command: '/宗门活动' }]
      })
    );
  };
  let target = 0,
    ref = '';

  if (!weekly && rest.length) {
    return fail();
  }
  if (weekly) {
    action = weekly.action;
    target = weekly.page;
  } else if (op === '确认') {
    if (!reference.test(arg ?? '') || [...(e.MessageText ?? '')].length > 80) {
      return fail();
    }
    ref = arg;
    action = '';
  } else {
    if (!action || (arg !== undefined && !/^\d+$/u.test(arg))) {
      return fail();
    }
    target = Number(arg ?? 0);
    if (arg !== undefined && action === 'kick') {
      action = 'gate';
    }
    if (action === 'guard' && arg === undefined) {
      action = 'guardList';
    }
    if (arg !== undefined && action === 'defend') {
      action = 'guard';
    }
  }
  if (!Number.isSafeInteger(target) || target < 0) {
    return fail();
  }
  try {
    const loaded = await runRobotBusiness(e, 'guild.rivalry', { action, target, ref, private: isPrivate }, parse, next, fail);

    if (!loaded.handled) {
      await message.send(buildBubble(rivalryBubble(loaded.data, isPrivate, bid)));
    }
  } catch {
    await fail();
  }
}
