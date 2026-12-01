import { type MessageReceipt, getCurrentEvent } from 'alemonjs';
type Scope = { Platform?: string; BotId?: string; ChannelId?: string; UserId?: string };
export type GameOffer = {
  optionalBind?: string[];
  retryPolicy?: 'original' | 'lookup';
  decisionNotice?: string;
  businessCancellation?: boolean;
  notice?: string;
  arguments?: Record<string, string | number>;
  action: string;
  reference: string;
  label: string;
  messageId: string;
  shown: boolean;
  submitted: boolean;
};
type LessonChoice = { version: number; phase: string; actions: { label: string; command: string }[] };
type Session = {
  lesson?: LessonChoice;
  deliveredLesson?: LessonChoice;
  selectedPlayTopic?: string;
  dialogueChoices?: string[];
  dialogueMessageId?: string;
  play?: { topic?: string; lastAction: string; argumentsJson: string; outcome: string };
  lastGameMessageId?: string;
  replyReferences?: string[];
  offers?: GameOffer[];
  receipts?: string[];
  mode?: 'guidance' | 'gameplay';
  registrationName?: string;
  narrator: string;
  state: unknown;
  updated: number;
  exchanges: string[];
};
const sessions = new Map<string, Session>();
const key = (event: Scope) => JSON.stringify([event.Platform, event.BotId, event.ChannelId, event.UserId]);

export function guidanceSession(event: Scope = getCurrentEvent() ?? {}): Session | undefined {
  const id = key(event);
  const session = sessions.get(id);

  if (session && Date.now() - session.updated > 30 * 60_000) {
    sessions.delete(id);

    return undefined;
  }

  return session;
}
export function rememberGuidance(state: unknown, narrator = '系统'): void {
  const event = getCurrentEvent();

  if (!event?.UserId) {
    return;
  }
  const id = key(event);
  const previous = guidanceSession(event);

  sessions.delete(id);
  sessions.set(id, {
    lesson: previous?.lesson,
    deliveredLesson: previous?.deliveredLesson,
    selectedPlayTopic: previous?.selectedPlayTopic,
    dialogueChoices: previous?.dialogueChoices,
    dialogueMessageId: previous?.dialogueMessageId,
    play: previous?.play,
    lastGameMessageId: event.MessageId,
    replyReferences: previous?.replyReferences,
    offers: previous?.offers,
    receipts: previous?.receipts,
    mode: previous?.mode ?? 'guidance',
    registrationName: (state as { accountExists?: boolean })?.accountExists ? undefined : previous?.registrationName,
    narrator,
    state,
    updated: Date.now(),
    exchanges: previous?.exchanges ?? []
  });
  if (sessions.size > 1000) {
    sessions.delete(sessions.keys().next().value!);
  }
}
export function noteGuidance(text: string, event: Scope = getCurrentEvent() ?? {}): void {
  const session = guidanceSession(event);

  if (!session) {
    return;
  }
  session.updated = Date.now();
  session.exchanges.push(text.slice(0, 2000));
  session.exchanges = session.exchanges.slice(-8);
}
export function endGuidance(event: Scope): void {
  sessions.delete(key(event));
}

export function rememberRegistrationName(name: string): void {
  const session = guidanceSession();

  if (session) {
    session.registrationName = name;
    noteGuidance('服务端已核对道号：' + name + '；尚未创建角色，等待玩家选择性别。');
  }
}

export function isGuidanceRequest(text: string): boolean {
  return (
    !/^\s*[/#!！＃]/u.test(text) && (Boolean(guidanceSession()) || /修仙|道号|序章|引气入体|新手引导|登记角色|注册角色|带我(?:继续|接着)?修行/u.test(text))
  );
}

// Conversation context only. Original provider receipts remain authoritative;
// large results must be queried again instead of storing a truncated payload.
export function rememberGameplay(action: string, result: unknown, narrator = '系统', input?: unknown, topic?: string): void {
  const previous = guidanceSession();

  if (!previous) {
    rememberGuidance({ protocol: 'plugin-play.v1', action }, narrator);
  }
  const session = guidanceSession();

  if (!session) {
    return;
  }
  session.mode = 'gameplay';
  const row = result as { ok?: boolean; data?: { success?: boolean }; error?: { outcome?: string } };
  const serializedInput = input === undefined ? '' : JSON.stringify(input);

  session.play = {
    topic: topic ?? session.selectedPlayTopic ?? session.play?.topic,
    lastAction: action,
    argumentsJson: serializedInput.length > 12000 ? '' : serializedInput,
    outcome: row?.ok === true && row.data?.success !== false ? 'returned' : (row?.error?.outcome ?? 'rejected_or_unknown')
  };
  session.lastGameMessageId = getCurrentEvent()?.MessageId;
  const serialized = JSON.stringify(result) ?? 'null';

  let receipt = JSON.stringify({
    action,
    ...(input !== undefined && serializedInput.length <= 12000 ? { arguments: input } : {}),
    ...(serializedInput.length > 12000 ? { argumentsOmitted: true } : {}),
    receipt: serialized.length <= 12000 ? result : { omitted: true, reason: '结果较大，后续操作前重新查询对应玩法。' }
  });

  // Bound each entry before applying the history budget. Otherwise one large
  // input/result pair evicts every older receipt and then evicts itself.
  if (receipt.length > 12000) {
    receipt = JSON.stringify({
      action,
      outcome: session.play.outcome,
      omitted: true,
      reason: '调用参数与回执较大，后续操作前重新查询原结果；不能据此重复提交。'
    });
  }

  session.receipts = [...(session.receipts ?? []), receipt];
  while (session.receipts.length > 8 || session.receipts.join('').length > 16000) {
    session.receipts.shift();
  }
  noteGuidance(`玩法回执：${action}，具体结果见工具回执数据。`);
}

/** Delivered game reply identities only; never a business authorization. */
export function rememberGameReply(receipt: MessageReceipt, event: Scope = getCurrentEvent() ?? {}): void {
  const session = guidanceSession(event);

  if (!session || !receipt?.id) {
    return;
  }
  session.replyReferences = [
    ...new Set([...(session.replyReferences ?? []), receipt.id, receipt.referenceId].filter((id): id is string => typeof id === 'string' && Boolean(id)))
  ].slice(-32);
}

export function gameConversationContinuation() {
  const session = guidanceSession();
  const state = session?.state as { flow?: string; dialogue?: { choices?: unknown[] } } | undefined;

  return {
    active: Boolean(session),
    ...(typeof state?.flow === 'string' ? { flow: state.flow } : {}),
    hasNameDraft: Boolean(session?.registrationName),
    choices: [...new Set([...(state?.dialogue?.choices ?? []), ...(session?.dialogueChoices ?? [])])]
      .filter((choice): choice is string => typeof choice === 'string')
      .slice(0, 100)
  };
}

/** Record only navigation text that has an actual successful platform receipt. */
export function rememberDeliveredDialogue(text: string): void {
  const session = guidanceSession();

  if (!session) {
    return;
  }
  const messageId = getCurrentEvent()?.MessageId;
  const previous = session.dialogueMessageId === messageId ? (session.dialogueChoices ?? []) : [];
  const labels = [...text.matchAll(/\[\[([^\]\n[]{1,80})\]\]/gu)].map(match => match[1].trim()).filter(label => label && !/^[/#!！＃]/u.test(label));

  session.dialogueChoices = [...new Set([...previous, ...labels])].slice(0, 100);
  session.dialogueMessageId = messageId;
  if (session.lesson) {
    const actions = session.lesson.actions.filter(action => labels.includes(action.command.replace(/^\//u, '')));

    if (actions.length) {
      session.deliveredLesson = { ...session.lesson, actions };
    } else if (previous.length === 0) {
      session.deliveredLesson = undefined;
    }
  }
}
