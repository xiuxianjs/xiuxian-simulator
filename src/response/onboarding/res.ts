import { lessonResult } from './telemetry';
import { getCommandPrefix, internalCommandText } from '@src/utils/commandPrefix';
import { onResponse, useEvent, type Next } from 'alemonjs';
import { selects } from '../config';
import { runRobotBusiness } from '../robotBusiness';
import { trackFeatureWithIdentity } from '../mwFeatureTrack';
import { parseOnboarding } from '@src/api/bot/onboarding';
import { showOnboarding, showOnboardingRecovery } from './context';
import { canonicalOnboardingCommand, onboardingButtonVersion } from './policy';

import type { GameEvent } from '@src/types/event';
import { menuPagePattern, onboardingMenuPage } from './menu-pages';
import { isGameEventEnabled } from '@src/utils/eventPolicy';

export async function handleOnboardingResponse(event: GameEvent, next: Next): Promise<void> {
  if (/^[!！]/.test((event.MessageText ?? '').trimStart())) {
    next();

    return;
  }
  const command = canonicalOnboardingCommand(event.MessageText ?? '', getCommandPrefix());
  const pageRequest = (event.MessageText ?? '').match(menuPagePattern);

  if (pageRequest) {
    if (!isGameEventEnabled(event)) {
      next();

      return;
    }
    const page = onboardingMenuPage(pageRequest[1], Number(pageRequest[2]), event);

    trackFeatureWithIdentity(event, Boolean(page));
    if (page) {
      await showOnboarding(event, page.view, undefined, page);
    } else {
      await showOnboardingRecovery(event, new Error('目录已失效或不属于当前会话，请发送 /继续引导 重新查看。'));
    }

    return;
  }
  const buttonVersion = onboardingButtonVersion(event, getCommandPrefix());
  const control = command === '继续引导' || command === '退出引导';

  if (!control && buttonVersion === undefined) {
    next();

    return;
  }

  event.MessageText = internalCommandText(event.MessageText ?? '');
  let received = false;

  try {
    const action = !control && typeof buttonVersion === 'number';
    const result = await runRobotBusiness(
      event,
      command === '退出引导' ? 'onboarding.exit' : action ? 'onboarding.action' : 'onboarding.view',
      action ? { version: buttonVersion, command: event.MessageText?.trim() } : {},
      parseOnboarding,
      next
    );

    received = true;
    lessonResult(event.uid, command, result.handled ? undefined : result.data, buttonVersion ?? undefined);
    if (!result.handled) {
      await showOnboarding(event, result.data);
    }
  } catch (error) {
    if (!received) {
      lessonResult(event.uid, command, undefined, buttonVersion ?? undefined);
    }
    await showOnboardingRecovery(event, error);
  }
}

export default onResponse(selects, async event => {
  const [, next] = useEvent();

  await handleOnboardingResponse(event, next);
});
