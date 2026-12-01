import { newcomerArrivalAction } from '@src/constants/newcomerGuide';
import { selects } from '@src/response/config';
import { sendMiddlewareReply } from '@src/response/middlewareReply';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { onResponse, useEvent } from 'alemonjs';

export default onResponse(selects, async event => {
  const [, parentNext] = useEvent();

  try {
    await runRobotBusiness(event, 'guide.skip', {}, () => ({}), parentNext);
  } catch {
    await sendMiddlewareReply(event, {
      title: '引气入体',
      heading: '',
      text: '暂时无法确认引气结果，请稍后核对。',
      buttons: [newcomerArrivalAction],
      advice: []
    });
  }
});
