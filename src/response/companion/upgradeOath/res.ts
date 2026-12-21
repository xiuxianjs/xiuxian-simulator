import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotCompanionOathUpgrade } from '@src/api/bot/companion-actions-robot';
import { selects } from '@src/response/config';
import { onResponse, useEvent } from 'alemonjs';
import { oathEffects, cancelRelationshipChange, relationshipChangeView } from '../relationshipChangeView';

export default onResponse(selects, async e => {
  const confirmed = /^[!！/#＃]?升级誓约\s+确认$/.test((e.MessageText ?? '').trim());
  const [, next] = useEvent();
  const view = relationshipChangeView(e, '升级誓约', confirmed);

  try {
    const response = await runRobotBusiness(
      e,
      'companion.upgrade-oath',
      { confirmed },
      parseRobotCompanionOathUpgrade,
      next,
      view.render,
      undefined,
      view.handleError
    );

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
          {
            title: result.partnerName,
            id: result.partnerId,
            lines: [
              '状态：待确认升级誓约。',
              '誓约：普通誓约 → 高级誓约',
              `誓约祝福：+${result.currentBlessingPercent}% → +${result.upgradedBlessingPercent}%`,
              ...oathEffects
            ]
          },
          { lines: ['说明：确认时按当前关系、库存及资格校验。'], actions: [{ label: '确认升级', command: '/升级誓约 确认' }] }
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
      [
        {
          title: result.partnerName,
          lines: ['状态：升级成功。', result.message, '誓约：高级誓约已生效。', ...oathEffects, '收益：后续按高级誓约结算祝福与纪念日奖励。']
        }
      ],
      [[{ label: '查看道侣任务', command: '/道侣任务' }], [{ label: '返回我的道侣', command: '/我的道侣' }]]
    );
  } catch {
    await view.pending();
  }
});
