import { selects } from '@src/response/config';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { showOnboardingRecovery } from '@src/response/onboarding/context';
import { onResponse, useEvent } from 'alemonjs';

export default onResponse(selects, async event => {
  const [, parentNext] = useEvent();

  try {
    await runRobotBusiness(event, 'guide.enter', {}, () => ({}), parentNext);
  } catch {
    await showOnboardingRecovery(event, new Error('暂时无法确认引气结果，请核对境界和起步资源。'));
  }
});
