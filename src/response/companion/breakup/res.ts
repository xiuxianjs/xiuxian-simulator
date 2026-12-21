import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotCompanionBreakup } from '@src/api/bot/companion-actions-robot';
import { selects } from '@src/response/config';
import { onResponse, useEvent } from 'alemonjs';
import { breakupEffects, cancelRelationshipChange, relationshipChangeView } from '../relationshipChangeView';

export default onResponse(selects, async e => {
  const confirmed = /^[!！/#＃]?解除道侣\s+确认$/.test((e.MessageText ?? '').trim());
  const [, next] = useEvent();
  const view = relationshipChangeView(e, '解除道侣', confirmed);

  try {
    const response = await runRobotBusiness(e, 'companion.breakup', { confirmed }, parseRobotCompanionBreakup, next, view.render, undefined, view.handleError);

    if (response.handled) {
      return;
    }
    const result = response.data;

    if (result.mode === 'preview') {
      if (confirmed) {
        await view.pending();

        return;
      }
      await view.send(
        [
          { title: result.partnerName, lines: ['状态：待确认解除道侣。', ...breakupEffects, '消耗：无。', '说明：解除后若想恢复道侣关系，需重新结缘。'] },
          { lines: ['确认后立即解除双方道侣关系。'], actions: [{ label: '确认解除', command: '/解除道侣 确认' }] }
        ],
        [[cancelRelationshipChange]]
      );

      return;
    }
    if (!confirmed) {
      await view.pending();

      return;
    }
    await view.send(
      [{ lines: ['状态：解除成功。', result.message, ...breakupEffects] }, { lines: [result.narrativeText] }],
      [[{ label: '我的好友', command: '/我的好友' }], [{ label: '返回我的道侣', command: '/我的道侣' }]]
    );
  } catch {
    await view.pending();
  }
});
