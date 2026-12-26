import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseBackendCompanionOathPreview } from '@src/api/bot/companion-oath-preview';
import { selects } from '@src/response/config';
import { onResponse, useEvent } from 'alemonjs';
import { oathEffects, cancelRelationshipChange, relationshipChangeView } from '../relationshipChangeView';

export default onResponse(selects, async e => {
  const reference = /^[!！/#＃]?升级誓约\s+确认\s+(r1_[a-z0-9]+_o_[a-z0-9]+_[a-f0-9]{24})$/.exec((e.MessageText ?? '').trim())?.[1];
  const confirmed = Boolean(reference);
  const [, next] = useEvent();
  const view = relationshipChangeView(e, '升级誓约', confirmed);

  try {
    const response = await runRobotBusiness(
      e,
      reference ? 'companion.oath-confirm-reference' : 'companion.oath-prepare-reference',
      reference ? { reference } : {},
      value => {
        const row = value as Record<string, unknown>;

        if (reference) {
          if (row.success !== true || typeof row.message !== 'string' || !row.message.trim()) {
            throw new Error('誓约升级回执无效');
          }

          return { mode: 'result' as const, message: row.message };
        }
        if (
          typeof row.reference !== 'string' ||
          !/^r1_[a-z0-9]+_o_[a-z0-9]+_[a-f0-9]{24}$/.test(row.reference) ||
          [...('/升级誓约 确认 ' + row.reference)].length > 80
        ) {
          throw new Error('誓约预览无效');
        }

        return { mode: 'preview' as const, reference: row.reference, ...parseBackendCompanionOathPreview(row.preview) };
      },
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
          { lines: ['时限：60 秒内有效，关系或材料变化后请重新预览。'], actions: [{ label: '确认升级', command: '/升级誓约 确认 ' + result.reference }] }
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
          title: '高级誓约',
          lines: ['状态：升级成功。', result.message, '誓约：高级誓约已生效。', ...oathEffects, '收益：后续按高级誓约结算祝福与纪念日奖励。']
        }
      ],
      [[{ label: '查看道侣任务', command: '/道侣任务' }], [{ label: '返回我的道侣', command: '/我的道侣' }]]
    );
  } catch {
    await view.pending();
  }
});
