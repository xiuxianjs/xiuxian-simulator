import { ExposeError } from 'alemonjs';
import { currentGroup, decode } from '../response/notification/benefit/contract';
import type { GameEvent } from '../types/event';
import { mutation, observation } from './mutation';
import { checkReference, choice, reference } from './gameplay-contract';
import { boolean, fields, integer, list, object, text } from './schema';

const summary = {
  ...fields(integer, 'members registered limit used remaining nextMembers nextActive nextLimit missingMembers missingActive page pages'),
  dates: list(text),
  active: list(integer)
};
const details = object(
  {
    ...summary,
    players: list(object({ id: integer, name: text, active: list(boolean), date: text }, ['date'])),
    recipient: integer,
    name: text,
    days: integer,
    reference: text,
    granted: boolean
  },
  ['players', 'recipient', 'name', 'days', 'reference', 'granted']
);

async function verifiedGroup(event: GameEvent, args: Record<string, unknown>) {
  const botId = event.Target?.BotId ?? event.BotId;
  const privateChat = event.Target?.scope === 'c2c' && event.name === 'private.message.create';

  if (!botId || !event.UserId || (!privateChat && (event.Target?.scope !== 'group' || args.action !== 'home'))) {
    throw new ExposeError('FORBIDDEN', '群主福利明细与赠送仅限本人私聊');
  }
  const group = await currentGroup(event, botId, privateChat);

  if (!group) {
    throw new ExposeError('FORBIDDEN', '请由当前群主在目标群发送 /群主福利 核验身份，15 分钟内私聊操作');
  }

  return { ...group, ...args };
}

export const groupBenefitActions = {
  get_group_owner_benefit: observation(
    '群主在当前群核验群主福利，只返回活跃和名额汇总，私聊沿用原登记。',
    'account.group-benefit',
    object({}),
    object(summary),
    () => '/群主福利',
    data => {
      const result = decode(data);

      return Object.fromEntries(Object.keys(summary).map(key => [key, result[key as keyof typeof result]]));
    },
    (_, e) => verifiedGroup(e, { action: 'home' })
  ),
  get_group_benefit_records: observation<{ action: string; page?: number }>(
    '群主私聊分页查询本群注册玩家或发放记录。',
    'account.group-benefit',
    object({ action: choice('players', 'history'), page: { type: 'integer', minimum: 1, maximum: 99999999 } }, ['page']),
    details,
    i => `/群主福利 ${i.action === 'players' ? '玩家' : '记录'} ${i.page ?? 1}`,
    decode,
    (i, e) => verifiedGroup(e, { ...i, page: i.page ?? 1 })
  ),
  preview_group_benefit: mutation<{ recipient: number }>(
    '群主私聊预览赠送月卡给本人指定的群内玩家。',
    'account.group-benefit',
    object({ recipient: { type: 'integer', minimum: 1, maximum: 999999999999999 } }),
    details,
    i => '/群主福利 指定 ' + i.recipient,
    decode,
    (i, e) => verifiedGroup(e, { action: 'preview', userId: i.recipient })
  ),
  confirm_group_benefit: mutation<{ reference: string }>(
    '群主核对赠送对象并确认后私聊提交原引用。结果不明时查询发放记录。',
    'account.group-benefit',
    object({ reference }),
    details,
    i => '/群主福利 确认 ' + i.reference,
    decode,
    (i, e) => verifiedGroup(e, { action: 'confirm', reference: i.reference }),
    i => checkReference(i.reference, 'qb')
  )
};
