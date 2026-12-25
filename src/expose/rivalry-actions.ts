import { getCurrentEvent } from 'alemonjs';
import { actionsByName, parse, privatePages, publicLines, rivalryCommand, weeklyNames } from '../response/guild/rivalry/contract';
import { isPrivateEvent } from '../utils/privateEvent';
import { mutation, observation } from './mutation';
import { checkReference, choice, positiveId, reference } from './gameplay-contract';
import { integer, list, object, page, text } from './schema';

const result = object(
  {
    title: text,
    lines: list(text),
    buttons: list(object({ label: text, action: text, target: integer })),
    current: integer,
    pages: integer,
    count: integer,
    confirmationRef: text,
    back: text,
    list: text
  },
  ['current', 'pages', 'count', 'confirmationRef', 'back', 'list']
);

function decode(data: unknown) {
  const v = parse(data);
  const personal = isPrivateEvent(getCurrentEvent());
  const hidden = privatePages.get(v.Title);

  if (!personal && hidden) {
    return { title: '宗门活动', lines: ['私聊机器人发送：' + rivalryCommand(hidden)], buttons: [] };
  }

  return {
    title: v.Title,
    lines: personal ? v.Lines : publicLines(v.Title, v.Lines ?? []),
    buttons: (v.Buttons ?? []).map(b => ({ label: b.Label, action: b.Action, target: b.Target })),
    current: v.Current,
    pages: v.Pages,
    count: v.Count,
    back: v.Back,
    list: v.List,
    confirmationRef: v.Ref || undefined
  };
}

const weekly = weeklyNames.flatMap((_, i) => ['week' + i, 'prev' + i]);

export const rivalryActions = {
  guild_rivalry: mutation<{ action: string; target?: number }>(
    '宗门活动，含踢馆、押镖、擂台、神兽及战利品。首次查 dashboard，后续按 buttons 原 action 和 target 选择；涉及操作须玩家明确指定。返回 confirmationRef 时尚未确认。',
    'guild.rivalry',
    object({ action: choice(...new Set(actionsByName.values())), target: { ...positiveId, minimum: 0 } }, ['target']),
    result,
    i => rivalryCommand(i.action, i.target),
    decode,
    (i, e) => ({
      action: i.target && i.action === 'kick' ? 'gate' : i.target && i.action === 'defend' ? 'guard' : i.action,
      target: i.target ?? 0,
      ref: '',
      private: isPrivateEvent(e)
    })
  ),
  confirm_guild_rivalry: mutation<{ confirmationRef: string }>(
    '仅在玩家看过原宗门活动预览并确认后提交。',
    'guild.rivalry',
    object({ confirmationRef: reference }),
    result,
    i => '/宗门活动 确认 ' + i.confirmationRef,
    decode,
    (i, e) => ({ action: '', target: 0, ref: i.confirmationRef, private: isPrivateEvent(e) }),
    i => checkReference(i.confirmationRef, 'gr')
  ),
  get_guild_rivalry_ranking: observation<{ action: string; page?: number }>(
    '宗门周榜。week 为本周，prev 为上周，0 至 4 依次为踢馆、押镖、擂台、神兽、综合。',
    'guild.rivalry',
    object({ action: choice(...weekly), page }, ['page']),
    result,
    i => rivalryCommand(i.action) + ' ' + (i.page ?? 1),
    decode,
    (i, e) => ({ action: i.action, target: i.page ?? 1, ref: '', private: isPrivateEvent(e) })
  )
};
