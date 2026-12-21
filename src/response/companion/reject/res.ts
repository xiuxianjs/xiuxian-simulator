import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotCompanionRejection } from '@src/api/bot/companion-actions-robot';
import { selects } from '@src/response/config';
import { onResponse, useEvent } from 'alemonjs';
import { proposalView } from '../proposalView';

export default onResponse(selects, async e => {
  const [, next] = useEvent();
  const match = (e.MessageText ?? '').trim().match(/^[!！/#＃]?拒绝道侣(?:\s+(.+))?$/);

  if (!match) {
    return next();
  }
  const name = match[1]?.trim() ?? '';
  const view = proposalView(e, 'companion.reject', '拒绝道侣申请');

  try {
    const response = await runRobotBusiness(e, 'companion.reject', { name }, parseRobotCompanionRejection, next, view.render, undefined, view.handleError);

    if (response.handled) {
      return;
    }
    await view.send([{ lines: ['状态：已拒绝道侣申请。', response.data.message, '说明：本次申请已结束。'] }]);
  } catch {
    await view.pending();
  }
});
