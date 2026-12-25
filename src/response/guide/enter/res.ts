import { newcomerArrivalAction } from '@src/constants/newcomerGuide';
import { selects } from '@src/response/config';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { buildBubble } from '@src/response/presentation';
import { useMessage } from '@src/utils/useMessage';
import { onResponse, useEvent } from 'alemonjs';

export default onResponse(selects, async event => {
  const [message] = useMessage();
  const [, parentNext] = useEvent();

  try {
    await runRobotBusiness(event, 'guide.enter', {}, () => ({}), parentNext);
  } catch {
    await message.send(
      buildBubble({
        isPrivate: event.isPrivate ?? false,
        bid: event.UserId,
        title: '引气入体',
        status: 'fail',
        sections: [{ lines: ['暂时无法确认引气结果，请稍后核对。'], actions: [newcomerArrivalAction] }]
      })
    );
  }
});
