import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotCompanionProposalAction } from '@src/api/bot/companion-actions-robot';
import { formatGameTime } from '@src/utils/gameTime';
import { selects } from '@src/response/config';
import { onResponse, useEvent } from 'alemonjs';
import { proposalView } from '../proposalView';
import { backToCompanion } from '../queryView';

export default onResponse(selects, async e => {
  const [, next] = useEvent();
  const match = (e.MessageText ?? '').trim().match(/^[!！/#＃]?同意道侣(?:\s+(.+))?$/);

  if (!match) {
    return next();
  }
  const name = match[1]?.trim() ?? '';
  const view = proposalView(e, 'companion.accept', '道侣申请');

  try {
    const response = await runRobotBusiness(e, 'companion.accept', { name }, parseRobotCompanionProposalAction, next, view.render, undefined, view.handleError);

    if (response.handled) {
      return;
    }
    const data = response.data;

    if (data.mode === 'list') {
      await view.send(
        [
          {
            lines: [
              data.received.length ? `状态：收到 ${data.received.length} 条待处理申请。` : '状态：暂无待处理的道侣申请。',
              '说明：申请有效期24小时，同意后双方结为道侣，消耗申请人的誓约道具；拒绝后结束该申请。'
            ]
          },
          ...data.received.map(p => ({
            title: p.fromName,
            id: p.proposerId,
            lines: ['状态：待本人处理', `申请编号：${p.proposalId}`, `灵契值：${p.intimacy}`, `申请时间：${formatGameTime(p.createdAt)}`],
            actions: [
              { label: '同意结缘', command: `/同意道侣 ${p.fromName}` },
              { label: '拒绝结缘', command: `/拒绝道侣 ${p.fromName}` }
            ]
          }))
        ],
        [[backToCompanion]]
      );

      return;
    }
    await view.send([{ lines: ['状态：已同意道侣申请。', data.message, '说明：可返回我的道侣查看当前关系。'] }]);
  } catch {
    await view.pending(!name);
  }
});
