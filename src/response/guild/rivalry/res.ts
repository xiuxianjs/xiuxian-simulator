import { createBackendRequestContext } from '@src/api/bot/context';
import { compactLines } from './compactLines';
import { placeFactActions } from './factActions';
import { rivalryNavigation } from './navigation';
import { rivalryBlocks } from './layout';
import { useEvent } from 'alemonjs';
import { isPrivateEvent } from '@src/utils/privateEvent';
import type { GameEvent } from '@src/types/event';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { bubbleIssues, buildBubble, type BubbleInput, type BubbleAction, type BubbleSection } from '@src/response/presentation';
import { useMessage } from '@src/utils/useMessage';

import { actionsByName, reference, type Reply, parse, publicLines, privatePages, rivalryCommand } from './contract';
export { rivalryCommand, weeklyNames } from './contract';

export function rivalryBubble(v: Reply, isPrivate: boolean, bid: string): BubbleInput {
  const privateAction = privatePages.get(v.Title);

  if (!isPrivate && privateAction) {
    return {
      title: '宗门活动',
      bid,
      isPrivate,
      sections: [{ lines: ['私聊机器人发送：' + rivalryCommand(privateAction)] }],
      footer: [{ autoEnter: false, label: '返回活动', command: rivalryCommand('home') }]
    };
  }
  const kick = v.Title === '宗门踢馆' && !v.Ref;
  const { back, buttons: options } = rivalryNavigation(v);
  const buttons = options.filter(b => isPrivate || !((v.Title === '投票成功' && b.Action === 'vote') || (v.Title === '照料完成' && b.Action === 'feed')));

  type Button = NonNullable<Reply['Buttons']>[number];
  const buttonLabel = (b: Button) => {
    if (b.Action === 'stone') {
      return '供养·3000灵石';
    }
    if (b.Action === 'crystal' || b.Action === 'trade') {
      return '购粮·500灵晶';
    }
    if (b.Action === 'peers') {
      return '推荐对手';
    }
    if (b.Action === 'spar' && b.Label !== '练习') {
      return '对决' + b.Label;
    }

    return b.Label;
  };
  const sources = new Map<BubbleAction, Button>();
  const toAction = (b: Button) => {
    const action = { label: buttonLabel(b), command: rivalryCommand(b.Action, b.Target), autoEnter: false };

    sources.set(action, b);

    return action;
  };
  const defense = kick && buttons.find(b => b.Action === 'defend' && !b.Target);
  const body = buttons.filter(b => b !== defense);
  const grouped = !v.Ref && v.Title !== '神兽进化' && v.Title !== '宗门灵晶';
  const actions: BubbleAction[] = grouped ? [] : body.map(toAction);

  const sections: BubbleSection[] = [];
  const visible = isPrivate ? (v.Lines ?? []) : publicLines(v.Title, v.Lines ?? []);

  const lines = v.Ref ? visible : compactLines(v.Title, visible);

  if (v.Title === '神兽进化' && !v.Ref && lines.filter(line => line.startsWith('效果：')).length === 2) {
    const first = lines.findIndex(line => line.startsWith('效果：')) - 1;

    sections.push({ lines: lines.slice(0, first) });
    sections.push({ lines: lines.slice(first, first + 2) });
    sections.push({ lines: lines.slice(first + 2), actions: actions.splice(0, 3) });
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
  } else if (grouped) {
    for (const block of rivalryBlocks(v.Title, lines, body)) {
      sections.push({ lines: block.lines, actions: block.buttons.map(toAction), plain: !block.lines.length });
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
    sections: v.Ref ? sections : placeFactActions(v.Title, sections, sources),
    footer: [...(defense ? [toAction(defense)] : []), { autoEnter: false, label: back === 'rankings' ? '返回宗门榜' : '返回', command: rivalryCommand(back) }]
  };

  if (isPrivate && v.Title === '宗门灵晶' && !v.Ref && lines.some(line => line.startsWith('到账：'))) {
    input.footer = [
      { autoEnter: false, label: '上古遗珍', command: '/上古遗珍' },
      { autoEnter: false, label: '时空商店', command: '/时空活动 商店' },
      { autoEnter: false, label: '返回', command: rivalryCommand(back) }
    ];
  }
  if (v.List) {
    input.nav = { autoEnter: false, current: v.Current, total: v.Pages, count: v.Count, command: rivalryCommand(v.List) + ' {page}' };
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
        footer: weekly
          ? [{ autoEnter: false, label: '返回宗门榜', command: '/排行榜 宗门榜' }]
          : [{ autoEnter: false, label: '返回活动', command: '/宗门活动' }]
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
    let loaded = await runRobotBusiness(e, 'guild.rivalry', { action, target, ref, private: isPrivate }, parse, next, fail);

    if (!loaded.handled && loaded.data.Ref && (isPrivate || !privatePages.has(loaded.data.Title))) {
      if (ref || !reference.test(loaded.data.Ref)) {
        return fail();
      }
      loaded = await runRobotBusiness(
        e,
        'guild.rivalry',
        { action: '', target: 0, ref: loaded.data.Ref, private: isPrivate },
        parse,
        next,
        fail,
        createBackendRequestContext(e, 'guild.rivalry.finish'),
        undefined,
        false
      );
      if (!loaded.handled && loaded.data.Ref) {
        return fail();
      }
    }
    if (!loaded.handled) {
      await message.send(buildBubble(rivalryBubble(loaded.data, isPrivate, bid)));
    }
  } catch {
    await fail();
  }
}
