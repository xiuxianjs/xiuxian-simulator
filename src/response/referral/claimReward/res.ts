import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotReferralClaim } from '@src/api/bot/referral-actions-robot-query';
import { selects } from '@src/response/config';
import { buildBubble } from '@src/response/presentation';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { onResponse, useEvent } from 'alemonjs';
import { backToReferral, referralRefusal, viewInvitees } from '../receipt';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const frame = { isPrivate: isPrivateEvent(e), bid: e.UserId, title: '领取邀请奖励' };
  const refusal = referralRefusal(e, 'referral.claim', frame.title, reason => {
    const first = reason.split('\n')[0];

    if (first === '暂无可领取的奖励' || first === '暂无可领取的邀请码奖励') { return '暂无可领取奖励。'; }
    if (/^(旧奖励缺少可恢复快照|已达成奖励快照异常|奖励配置已失效)/.test(first)) { return '领取未完成。'; }

    return '领取结果待核对。';
  });
  let loaded;

  try {
    loaded = await runRobotBusiness(e, 'referral.claim', {}, parseRobotReferralClaim, next, refusal.render, undefined, refusal.handleError);
  } catch {
    await refusal.fallback('本次领取未获完整确认。');

    return;
  }
  if (loaded.handled) { return; }
  const result = loaded.data;

  await message.send(
    buildBubble({
      ...frame,
      status: 'done',
      sections: [
        { lines: ['状态：领取成功。', result.displayMsg] },
        ...(result.rewards.length ? [{ title: '本次获得', lines: result.rewards.map(reward => `奖励：${reward}`) }] : [])
      ],
      footer: [[viewInvitees], [backToReferral]]
    })
  );
});
