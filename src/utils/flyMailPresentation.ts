import { Format } from 'alemonjs';
import type { FlyMailScope } from '@src/api/schemas/fly-mail-query';
import { parseGameTime, type GameTimeInput } from './gameTime';
import { createQuoteMarkdown, FormatGui } from './messageHelper';
import { section, type BubbleAction } from '@src/response/presentation/sections';

export const flyMailLabels = { friend: '好友飞信', master: '师门飞信', guild: '宗门飞信', companion: '道侣飞信', team: '队伍飞信' } as const;
export const flyMailViewCommand = (scope: FlyMailScope, conversationId?: number) => scope === 'friend'
    ? conversationId
      ? `/飞信 会话 ${conversationId}`
      : '/飞信'
    : `/飞信 ${{ master: '师门', guild: '宗门', companion: '道侣', team: '队伍' }[scope]}`;

export function flyMailDraft(scope: FlyMailScope, targetUid?: number, conversationId?: number) {
  if (scope === 'friend') {
    return targetUid ? `/发飞信 ${targetUid} ${conversationId ? `[会话:${conversationId}] ` : ''}` : '/我的好友';
  }
  const label = flyMailLabels[scope];

  return `/发${label} `;
}

export function flyMailTime(value: GameTimeInput, now: GameTimeInput = Date.now()) {
  const time = parseGameTime(value);
  const current = parseGameTime(now);

  if (!time || !current) {
    return '时间未知';
  }

  return time.format(time.isSame(current, 'day') ? 'HH:mm' : time.year() === current.year() ? 'MM-DD HH:mm' : 'YYYY-MM-DD HH:mm');
}

type MailMessage = {
  scope: FlyMailScope;
  senderUid: number;
  senderName: string;
  content: string;
  contentReviewed?: boolean;
  createdAt: GameTimeInput;
  conversationId: number;
};
export function flyMailConversationQuote(item: MailMessage, viewerUid?: number) {
  const own = item.senderUid === viewerUid;

  return section({
    title: own ? '我' : item.senderName,
    suffix: own ? '· 发出' : '· 收到',
    lines: [`时间：${flyMailTime(item.createdAt)}`, item.contentReviewed === true ? item.content : '正文暂不可展示。'],
    actions:
      !own && item.senderUid > 0 && item.conversationId > 0
        ? [{ label: '回复', command: flyMailDraft('friend', item.senderUid, item.conversationId), autoEnter: false }]
        : []
  });
}

export function flyMailQuote(item: MailMessage, viewerUid?: number) {
  const own = item.senderUid === viewerUid;
  const label = ['master', 'guild', 'team'].includes(item.scope) ? `回复${flyMailLabels[item.scope].replace('飞信', '')}` : '回复';

  return createQuoteMarkdown(
    [`${own ? '我' : item.senderName} · ${flyMailTime(item.createdAt)}`, '', item.contentReviewed === true ? item.content : '正文暂不可展示。'],
    !own && item.senderUid > 0 && item.conversationId > 0 ? [{ label, command: flyMailDraft(item.scope, item.senderUid) }] : []
  );
}

// The sender-side review marker is absent from legacy outbox records.
export type FlyMailNotice = MailMessage & { messageId: number; senderNameReviewed?: boolean };
export function parseFlyMailNotice(raw: unknown): FlyMailNotice | undefined {
  if (!raw || typeof raw !== 'object') {
    return;
  }
  const item = raw as Record<string, unknown>;

  if (
    typeof item.scope !== 'string' ||
    !Object.hasOwn(flyMailLabels, item.scope) ||
    !['messageId', 'conversationId', 'senderUid'].every(key => typeof item[key] === 'number' && Number.isSafeInteger(item[key]) && Number(item[key]) > 0) ||
    typeof item.senderName !== 'string' ||
    typeof item.content !== 'string' ||
    typeof item.createdAt !== 'string' ||
    !parseGameTime(item.createdAt)
  ) {
    return;
  }

  return item as unknown as FlyMailNotice;
}
export const flyMailPrivateReminder = '请私聊机器人发送 /飞信 查看。';

export function flyMailNoticeQuote(item?: FlyMailNotice, viewerUid?: number, historyTime?: string) {
  const view = {
    label: item?.scope === 'friend' ? '查看会话' : '查看飞信',
    command: item ? flyMailViewCommand(item.scope, item.conversationId) : '/飞信',
    autoEnter: false
  };

  if (item?.contentReviewed !== true) {
    return section({ title: '旧飞信记录', lines: [...(historyTime ? [`时间：${historyTime}`] : []), '状态：正文暂不可展示。'], actions: [view] });
  }

  const own = item.senderUid === viewerUid;
  const sender = item.senderNameReviewed === true ? item.senderName : `道友（UID ${item.senderUid}）`;
  const actions: BubbleAction[] = [view];

  if (!own) {
    actions.push({
      label: '回复',
      command: flyMailDraft(item.scope, item.senderUid, item.conversationId),
      autoEnter: false
    });
  }

  return section({
    title: flyMailLabels[item.scope],
    lines: [
      ...(historyTime
        ? [`时间：${historyTime}`, `发件人：${own ? '我' : sender}`]
        : [`发件人：${own ? '我' : sender}`, `时间：${flyMailTime(item.createdAt)}`]),
      '',
      item.content
    ],
    actions
  });
}

export function flyMailHistoryNoticeData(item?: FlyMailNotice, viewerUid?: number) {
  return FormatGui({
    mention: false,
    bar: false,
    content: Format.createMarkdown().addBlockquote(flyMailNoticeQuote(item, viewerUid))
  }).format.value;
}

export function flyMailNoticeData(raw: unknown, viewerUid: number) {
  const item = parseFlyMailNotice(raw);

  return item?.senderUid === viewerUid ? undefined : flyMailHistoryNoticeData(item, viewerUid);
}
