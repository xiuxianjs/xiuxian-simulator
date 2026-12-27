import { commandText } from '@src/utils/commandPrefix';
import { guideText } from './onboarding/aiNarration';
import { markdownButtonLabel } from '@src/utils/buttonLabel';
import type { GameEvent } from '@src/types/event';
import type { RobotMiddlewareResult } from '@src/api/bot/middleware-entry';
import { newcomerArrivalAction } from '@src/constants/newcomerGuide';
import { FormatGui } from '@src/utils/messageHelper';
import { trackAction } from '@src/analytics';
import { Format } from 'alemonjs';
import { sendMiddlewareReply } from './middlewareReply';
import { sendTeachingMessage, startOnboardingAfterPrologue, showOnboardingRecovery } from './onboarding/context';

// Guide progress, skip/continue and rewards have already completed in the API.
// Keep the former local presentation without repeating any guide request.
export default async (event: GameEvent, result: RobotMiddlewareResult): Promise<boolean> => {
  const action = result.guide;

  // Restoring a mortal cursor only offers the action. Do not start the
  // next lesson or request a promotion until the player taps the button.
  if (result.reason === 'GUIDE' && !action && result.replies.length) {
    for (const reply of result.replies) {
      if (reply.buttons.some(button => button.command === '/引气入体')) {
        const lines = [reply.heading, reply.text, reply.quote].filter((line): line is string => Boolean(line));
        const buttons = reply.buttons.map(button => ({ ...button, autoEnter: true }));

        await sendTeachingMessage(
          event,
          FormatGui({
            isPrivate: event.isPrivate ?? event.name.startsWith('private.'),
            bid: event.UserId,
            title: reply.title,
            content: Format.createMarkdown().addText(lines.join('\n')),
            bar: buttons
          }),
          [reply.title, ...lines, ...buttons.map(button => button.command)],
          undefined,
          'arrival',
          Promise.resolve(result.identity?.account.playerId ?? event.uid)
        );
        continue;
      }
      // Use a dedicated bar so the default home shortcut cannot hide /我 (重试).
      await sendMiddlewareReply(event, { ...reply, buttons: reply.buttons.map(button => ({ ...button, autoEnter: true })) });
    }

    return false;
  }
  if (result.reason !== 'GUIDE' || !action || action.action === 'cleared') {
    return true;
  }
  // Keep legacy receipts distinct from the explicit entry and from delivery.
  const uid = result.identity?.account.playerId;

  if (uid && (action.action === 'entered' || action.action === 'completed' || action.action === 'skipped' || action.action === 'promotion-failed')) {
    event.uid = uid;
    trackAction(uid, 'onboarding_arrival', `教学/${action.action}`, action.action === 'promotion-failed' ? 'fail' : 'success');
  }
  // The service appends the guide presentation after any maintenance pre-notice.
  for (const reply of result.replies.slice(0, -1)) {
    await sendMiddlewareReply(event, reply);
  }
  const presentation = action.presentation;

  if (action.action === 'completed' || action.action === 'skipped' || action.action === 'entered') {
    try {
      if (await startOnboardingAfterPrologue(event, presentation.text, action.action === 'entered')) {
        return false;
      }
    } catch (error) {
      // The old award is already committed. Preserve its receipt and show a
      // narrow recovery entry instead of silently falling back to six menus.
      await showOnboardingRecovery(event, error, presentation.text);

      return false;
    }
  }
  const text = await guideText(presentation.text);
  const md = Format.createMarkdown();

  if (presentation.heading) {
    md.addBold(presentation.heading);
    md.addNewline();
  }
  md.addText(text);
  for (const [index, advice] of presentation.advice.entries()) {
    if (index === 0) {
      md.addNewline();
    }
    md.addButton(markdownButtonLabel(commandText(advice.command)), { data: commandText(advice.command) });
    md.addText(`：${advice.description}`);
    md.addNewline();
  }
  await sendTeachingMessage(
    event,
    FormatGui({
      isPrivate: event.isPrivate ?? event.name.startsWith('private.'),
      bid: event.UserId,
      title: presentation.title,
      content: Format.createMarkdown().addBlockquote(md),
      bar: presentation.showActionBar ? [newcomerArrivalAction] : false
    }),
    [
      presentation.title,
      presentation.heading,
      text,
      ...presentation.advice.map(advice => `${commandText(advice.command)}：${advice.description}`),
      ...(presentation.showActionBar ? [commandText(newcomerArrivalAction.command)] : [])
    ].filter(Boolean),
    undefined,
    'prologue'
  );

  return false;
};
