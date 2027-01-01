import { randomUUID } from 'node:crypto';
import { guestStep, lessonMenuChoice, lessonResult, lessonFlow, lessonOffer, teachingButtons } from './telemetry';
import { trackAction } from '@src/analytics';
import trackFeature, { trackFeatureOutcome } from '../mwFeatureTrack';
import { getCommandPrefix, internalCommandText } from '@src/utils/commandPrefix';
import { guideText } from './aiNarration';
import { isGameEventEnabled } from '@src/utils/eventPolicy';
import { createContext, configureContext, Format, logger, ResultCode } from 'alemonjs';
import { parseOnboarding, type OnboardingView } from '@src/api/bot/onboarding';
import { requestRobotBusiness } from '@src/api/bot/robot-business';
import type { GameEvent } from '@src/types/event';
import { FormatGui, createQuoteMarkdown } from '@src/utils/messageHelper';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { useMessage } from '@src/utils/useMessage';
import { sendMiddlewareReply } from '../middlewareReply';
import { section } from '../presentation';

import {
  canonicalOnboardingCommand as canonical,
  isOnboardingAddressed,
  isOnboardingHelp,
  isOnboardingResolution,
  onboardingDisplayLines,
  onboardingFooter,
  onboardingButtonVersion,
  onboardingChoices
} from './policy';
import { appendOnboardingBranchMenu, appendOnboardingEntries } from './branchMenu';
import { hasBoundReturnChoices, onboardingKeyboard } from './keyboard';
import { createOnboardingMenu, menuPagePattern, menuPageFallback, type OnboardingMenuPage } from './menu-pages';

const onboarding = createContext({
  name: 'xiuxian-onboarding',
  events: ['message.create', 'private.message.create', 'interaction.create', 'private.interaction.create'],
  // UID-owned progress is authoritative across conversations. Only explicitly
  // addressed commands below are claimed; ordinary group conversation passes.
  scope: ['Platform', 'UserId'],
  expiresIn: '30m',
  onError: 'keep',
  initialState: (payload: unknown) => payload as { view: OnboardingView; uid?: number; receiptId?: string },
  handlers: {
    async listen(event, state, action) {
      const gameEvent = event as GameEvent;
      const text = String(gameEvent.MessageText ?? '');

      if (menuPagePattern.test(text)) {
        action.pass();

        return;
      }

      if (!isGameEventEnabled(gameEvent) || !isOnboardingAddressed(gameEvent, state.view)) {
        action.pass();

        return;
      }
      const command = canonical(text, getCommandPrefix());
      const buttonVersion = onboardingButtonVersion(gameEvent, getCommandPrefix());

      if (command === '教学详情' && state.view.summary?.length && (buttonVersion === undefined || buttonVersion === state.view.version)) {
        if (state.uid) {
          gameEvent.uid = state.uid;
          lessonMenuChoice(state.uid, state, 'detail', 'opened');
          trackAction(state.uid, 'onboarding_detail', teachingCategory(state.view.phase), 'success', state.view.version, {
            ...lessonFlow,
            receiptId: state.receiptId,
            checkinAtMs: state.view.checkinAtMs,
            screen: state.view.screen
          });
        }
        await showOnboarding(gameEvent, { ...state.view, summary: undefined }, undefined, undefined, 'detail');

        return;
      }
      if (isOnboardingResolution(command, state.view) && buttonVersion === undefined) {
        action.close();
        action.pass();

        return;
      }

      if (command === '退出引导' && state.uid && (buttonVersion === undefined || buttonVersion === state.view.version)) {
        lessonMenuChoice(state.uid, state, 'exit', 'requested');
      }
      if (command === '继续引导' || command === '退出引导' || isOnboardingHelp(command)) {
        action.pass();

        return;
      }
      // Direct optional-lesson entries use the existing router and its normal checks.
      // Keep legacy versioned /继续引导 ... play callbacks on the original path.
      if (
        state.view.phase.startsWith('milestone.') &&
        buttonVersion === undefined &&
        state.view.entries?.some(entry => canonical(entry.command) === command && !canonical(entry.command).startsWith('继续引导 '))
      ) {
        action.close();
        action.pass();

        return;
      }
      const choice = onboardingChoices(state.view).find(button => canonical(button.command) === command);

      // Ordinary commands keep their own validation. A versioned or malformed
      // teaching callback must never fall through to a fresh business action.
      if (!choice && buttonVersion === undefined) {
        action.close();
        action.pass();

        return;
      }
      gameEvent.MessageText = internalCommandText(text);
      const startedAt = performance.now();
      let awaitingAction = false;

      try {
        // AI or another conversation can advance the UID-owned cursor without
        // updating this local Context. A plain gameplay entry must not be
        // swallowed by its old teaching choice. Versioned choices still go
        // through the server's stale-action validation.
        if (choice && buttonVersion === undefined && state.view.phase.startsWith('milestone.')) {
          const current = await requestRobotBusiness(gameEvent, 'onboarding.view', {}, parseOnboarding);

          if (!current.success || current.branch !== 'business') {
            for (const reply of current.middleware.replies) {
              await sendMiddlewareReply(gameEvent, reply);
            }

            return;
          }
          if (current.data.version !== state.view.version || current.data.phase !== state.view.phase || current.data.status !== state.view.status) {
            gameEvent.MessageText = text;
            action.close();
            action.pass();

            return;
          }
        }
        const execute = buttonVersion !== null && (choice !== undefined || buttonVersion !== undefined);

        awaitingAction = execute;

        const result = await requestRobotBusiness(
          gameEvent,
          execute ? 'onboarding.action' : 'onboarding.view',
          execute ? { version: buttonVersion ?? state.view.version, command: choice?.command ?? internalCommandText(text).trim() } : {},
          parseOnboarding
        );

        awaitingAction = false;
        const uid = result.middleware.identity.account.playerId;

        if (uid !== null) {
          gameEvent.uid = uid;
        }
        // Context consumes this command before the normal feature middleware.
        // Refreshes, blocked input and router pass-throughs are not actions.
        if (execute && uid !== null) {
          const receipt = result.success && result.branch === 'business' ? result.data : undefined;

          trackAction(
            uid,
            'onboarding_button_action',
            teachingCategory(state.view.phase),
            receipt && ['success', 'pending'].includes(receipt.outcome ?? '') ? 'success' : 'fail',
            buttonVersion ?? state.view.version,
            {
              ...lessonFlow,
              receiptId: state.receiptId,
              checkinAtMs: receipt?.checkinAtMs ?? state.view.checkinAtMs,
              screen: state.view.screen,
              source: gameEvent.name.includes('interaction') ? 'interaction' : 'command',
              outcome: receipt?.outcome ?? 'unknown',
              next: receipt?.screen,
              elapsedMs: Math.round(performance.now() - startedAt)
            }
          );
          lessonResult(uid, command, receipt, buttonVersion ?? state.view.version, { ...state, elapsedMs: Math.round(performance.now() - startedAt) });
          trackFeature(gameEvent, Boolean(receipt && (!receipt.outcome || ['success', 'pending'].includes(receipt.outcome))), startedAt, uid);
        }
        if (!execute && uid !== null) {
          trackAction(uid, 'onboarding_blocked', teachingCategory(state.view.phase), 'fail', state.view.version, {
            ...lessonFlow,
            receiptId: state.receiptId,
            checkinAtMs: state.view.checkinAtMs,
            screen: state.view.screen
          });
        }
        if (result.success && result.branch === 'business') {
          if (!execute) {
            result.data.feedback.push('请选择下方操作，或暂离引导后体验其他玩法。');
          }
          await showOnboarding(gameEvent, result.data);
        } else {
          for (const reply of result.middleware.replies) {
            await sendMiddlewareReply(gameEvent, reply);
          }
        }
      } catch (error) {
        if (awaitingAction) {
          lessonResult(gameEvent.uid, command, undefined, buttonVersion ?? state.view.version, state);
          trackFeatureOutcome(gameEvent, false, startedAt);
        }
        await showOnboardingRecovery(gameEvent, error);
      } finally {
        gameEvent.MessageText = text;
      }
    }
  }
});

export const onboardingContent = configureContext({ contexts: { onboarding } });

export function listenOnboarding(view: OnboardingView, uid?: number, receiptId?: string): void {
  onboarding.listen({ view, uid, receiptId });
}

type TeachingMessage = Parameters<ReturnType<typeof useMessage>[0]['send']>[0];

// Framework send failures may be result codes rather than rejected promises.
// A fallback only resends presentation, never the already-issued game command.
type TeachingDelivery = Awaited<ReturnType<ReturnType<typeof useMessage>[0]['send']>>;

function teachingDeliveryError(error: unknown) {
  if (typeof error === 'string') {
    return { message: error.slice(0, 300) };
  }
  if (!error || typeof error !== 'object') {
    return {};
  }
  const { code, message } = error as { code?: unknown; message?: unknown };

  return {
    code: typeof code === 'number' || typeof code === 'string' ? code : undefined,
    message: typeof message === 'string' ? message.slice(0, 300) : undefined
  };
}

function teachingCategory(phase: string): `教学/${string}` {
  return `教学/${/^[a-z0-9_.-]{1,60}$/.test(phase) ? phase : 'unknown'}`;
}

export async function sendTeachingMessage(
  event: GameEvent,
  bubble: TeachingMessage,
  lines: string[],
  afterDelivery?: (receipts: TeachingDelivery) => Promise<void>,
  phase = 'unknown',
  identity?: Promise<number | undefined>,
  view?: OnboardingView,
  receiptId = randomUUID(),
  source: 'followup' | 'direct' | 'detail' = 'direct',
  onRendered?: () => void
): Promise<void> {
  let buttons: ReturnType<typeof teachingButtons> | undefined;
  const [message] = useMessage(event, 'business', format => {
    buttons = teachingButtons(format.value, view, phase);
  });
  const deliveryContext = { platform: event.Platform, isPrivate: isPrivateEvent(event) };
  // A positive transport receipt does not mean the player read the message.
  const report = (format: 'bubble' | 'text', outcome: 'ok' | 'exception' | 'empty' | 'rejected') => {
    if (phase === 'name' || phase === 'gender') {
      guestStep(phase, format, outcome);

      return;
    }
    const record = (uid?: number) => {
      if (!uid || !Number.isSafeInteger(uid) || uid < 1) {
        if (phase === 'registration' || phase === 'recovery') {
          guestStep(phase, format, outcome);
        }

        return;
      }
      const meta = {
        ...lessonFlow,
        source: source === 'detail' ? source : view?.resumeFrom ? 'home' : source,
        resumeFrom: view?.resumeFrom,
        receiptId,
        checkinAtMs: view?.checkinAtMs,
        screen: view?.screen ?? phase,
        version: view?.version
      };

      if (format === 'bubble') {
        if (view && source !== 'detail') {
          lessonOffer(uid, view, meta, outcome === 'ok', buttons);
        }
        trackAction(uid, 'onboarding_screen', teachingCategory(phase), 'success', view?.version ?? 0, meta);
        trackAction(
          uid,
          'onboarding_button_render',
          teachingCategory(phase),
          buttons && buttons.renderedActions === buttons.expectedActions && buttons.renderedEntries === buttons.expectedEntries ? 'success' : 'fail',
          buttons?.rendered ?? 0,
          { ...meta, ...buttons }
        );
      }
      trackAction(uid, `onboarding_${format}_delivery`, teachingCategory(phase), outcome === 'ok' ? 'success' : 'fail', 0, {
        ...meta,
        outcome,
        status: view?.status,
        block: view?.blockReason,
        operation: view?.outcome,
        stars: view?.stars
      });
    };

    if (identity) {
      void identity.then(record).catch(() => undefined);
    } else {
      record(event.uid);
    }
  };
  const delivered = async (payload: TeachingMessage, format: 'bubble' | 'text'): Promise<boolean> => {
    let receipts: TeachingDelivery;

    try {
      receipts = await message.send(payload);
    } catch (error) {
      report(format, 'exception');
      logger.warn('[onboarding] 消息发送异常', { ...deliveryContext, format, error: teachingDeliveryError(error) });

      return false;
    }
    const failed = receipts.filter(receipt => receipt.code !== ResultCode.Ok);

    if (receipts.length === 0 || failed.length > 0) {
      report(format, receipts.length ? 'rejected' : 'empty');
      logger.warn('[onboarding] 消息未确认送达', {
        ...deliveryContext,
        format,
        receiptCount: receipts.length,
        failedReceipts: failed.map(receipt => ({ code: receipt.code, error: teachingDeliveryError(receipt.message) }))
      });

      return false;
    }
    report(format, 'ok');
    if (format === 'bubble' && buttons?.missingKinds.length === 0) {
      onRendered?.();
    }
    if (afterDelivery) {
      try {
        await afterDelivery(receipts);
      } catch (error) {
        logger.warn('[onboarding] 消息送达后的处理异常', { ...deliveryContext, format, error: teachingDeliveryError(error) });
      }
    }

    return true;
  };

  if (await delivered(bubble, 'bubble')) {
    return;
  }
  const text = ['按钮气泡未确认送达，以下为同一教学进度的文字版；可手动发送末尾指令。', ...lines].join('\n');

  if (!(await delivered({ format: Format.create().addText(text) }, 'text'))) {
    logger.warn('[onboarding] 按钮与文字消息均未确认送达；保留当前上下文，不重放教学操作。');
  }
}

export async function showOnboarding(
  event: GameEvent,
  view: OnboardingView,
  introduction?: string,
  page?: OnboardingMenuPage,
  source: 'direct' | 'detail' = 'direct'
): Promise<void> {
  view = {
    ...view,
    title: await guideText(view.title),
    lines: await Promise.all(view.lines.map(guideText)),
    summary: view.summary && (await Promise.all(view.summary.map(guideText))),
    feedback: await Promise.all(view.feedback.map(guideText))
  };
  if (introduction) {
    introduction = await guideText(introduction);
  }
  const directory = view.branchMenu ? (page ?? createOnboardingMenu(view, event)) : undefined;

  if (directory) {
    view = directory.view;
  }
  const md = Format.createMarkdown();

  if (introduction) {
    md.addBlockquote(createQuoteMarkdown(introduction.split('\n')));
  }
  const feedback = view.summary?.length ? view.summary : view.feedback;

  if (feedback.length) {
    md.addBlockquote(createQuoteMarkdown(feedback.flatMap(line => line.split('\n'))));
  }
  const displayLines = view.branchMenu ? [] : onboardingDisplayLines(view);

  if (displayLines.length) {
    md.addBlockquote(section({ lines: displayLines, actions: view.entries?.map(entry => ({ ...entry, autoEnter: false })) }));
  }
  if (view.branchMenu) {
    appendOnboardingBranchMenu(md, view.branchMenu);
  }
  if (!displayLines.length) {
    appendOnboardingEntries(md, view.entries);
  }
  const active = view.status === 'active' || view.status === 'soft';
  const buttons = onboardingFooter(view);
  const receiptId = randomUUID();

  // Each action opens a fresh Context instance; carry the current server view
  // explicitly instead of assuming state survives a handler transition.
  if (active) {
    listenOnboarding(view, event.uid, receiptId);
  } else {
    onboarding.cancel();
  }
  const choices = buttons.flat().map(button => (button.label.includes(button.command) ? button.label : `${button.label} · ${button.command}`));
  const native = event.Platform === 'qq-bot' && !view.branchMenu && (active || hasBoundReturnChoices(view));
  const bubble = FormatGui({
    isPrivate: isPrivateEvent(event),
    bid: event.UserId,
    title: view.title,
    content: md,
    nav: directory?.nav,
    footer: native ? undefined : buttons,
    bar: false
  });

  if (native) {
    bubble.format.addButtonGroup(onboardingKeyboard(buttons, view));
  }

  await sendTeachingMessage(
    event,
    bubble,
    [
      view.title,
      ...(introduction ? [introduction] : []),
      ...view.feedback,
      ...(view.branchMenu
        ? [...view.branchMenu.lines, ...view.branchMenu.items.map(item => `${item.name}：${item.description} · ${item.command}`)]
        : onboardingDisplayLines(view)),
      ...(view.entries ?? []).map(entry => `${entry.label} · ${entry.command}`),
      ...menuPageFallback(directory),
      '可选指令：',
      ...choices
    ],
    undefined,
    view.phase,
    undefined,
    view,
    receiptId,
    source
  );
}

// Recovery is presentation only. It never repeats a gameplay request, even
// when the previous action or prologue reward has already committed.
export async function showOnboardingRecovery(event: GameEvent, error: unknown, introduction?: string): Promise<void> {
  if (introduction) {
    introduction = await guideText(introduction);
  }
  const md = Format.createMarkdown();

  if (introduction) {
    md.addBlockquote(createQuoteMarkdown(introduction.split('\n')));
  }
  md.addText('先核对当前进度，避免重复操作。').addNewline();
  const reason = error instanceof Error ? error.message : '教学进度暂时无法确认，请稍后继续。';

  md.addText(reason);
  await sendTeachingMessage(
    event,
    FormatGui({
      isPrivate: isPrivateEvent(event),
      bid: event.UserId,
      title: '系统 · 操作暂未确认',
      content: md,
      footer: [[{ label: '核对当前进度 · /继续引导', command: '/继续引导' }], [{ label: '暂离教学 · /退出引导', command: '/退出引导' }]],
      bar: false
    }),
    [
      '系统 · 操作暂未确认',
      ...(introduction ? [introduction] : []),
      '先核对当前进度，避免重复操作。',
      reason,
      '可选指令：',
      '核对当前进度 · /继续引导',
      '暂离教学 · /退出引导'
    ],
    undefined,
    'recovery'
  );
}

export async function startOnboardingAfterPrologue(event: GameEvent, introduction: string, entered = false): Promise<boolean> {
  const result = await requestRobotBusiness(event, 'onboarding.view', {}, parseOnboarding);

  const uid = result.middleware.identity.account.playerId;

  if (uid !== null) {
    event.uid = uid;
  }
  if (result.success && result.branch === 'business') {
    if (result.data.status === 'active' || result.data.status === 'soft') {
      await showOnboarding(event, entered && result.data.phase === 'checkin' ? { ...result.data, title: '引气成功' } : result.data, introduction);

      return true;
    }

    return false;
  }

  // Do not discard captcha/maintenance replies and fall back to a broad menu.
  // A deliberately silent middleware refusal (e.g. mute limits) stays silent.
  if (result.middleware.replies.length) {
    await showOnboardingRecovery(event, new Error('教学入口暂被系统检查拦截。请先处理下方提示，再继续引导。'), introduction);
    for (const reply of result.middleware.replies) {
      await sendMiddlewareReply(event, reply);
    }
  }

  return true;
}
