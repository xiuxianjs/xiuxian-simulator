import { parseTargetSuggestions, targetSuggestionsBubble } from '@src/response/targetSuggestions';
import { friendRecoveryTips } from '@src/response/friendRecovery';
import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { MSG_FRIEND } from '@src/constants/messages';
import { sendFifthLayerLockedPage } from '@src/response/access/fifthLayerView';
import { parseBackendFriendWorkflow } from '@src/api/bot/social-workflows';
import type { TargetSelector } from '@src/api/schemas/social-workflows';
import { selects } from '@src/response/config';
import { buildBubble } from '@src/response/presentation';
import { onResponse, useMention, useEvent } from 'alemonjs';
import { friendActionReceipt } from '../actionReceipt';
import { backToFriends } from '../queryView';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [mention] = useMention();
  const [, next] = useEvent();
  const receipt = friendActionReceipt(e, 'friends.remove', '删除好友');
  const { frame } = receipt;
  const match = (e.MessageText?.trim() ?? '').match(/^[!！/#＃]?删除好友\s+(.+?)(\s+确认)?$/);
  const parsed = match ? { targetArg: match[1].trim(), confirmed: Boolean(match[2]) } : null;
  let selector: TargetSelector = {};

  if (parsed) {
    const numeric = /^\d+$/.test(parsed.targetArg.trim()) ? Number(parsed.targetArg.trim()) : 0;

    if (Number.isFinite(numeric) && numeric > 0) {
      selector = { targetUid: numeric.toString() };
    } else {
      const targetMention = await mention.findOne();

      if (targetMention?.count && targetMention.data?.UserId) { selector = { targetBid: targetMention.data.UserId }; }
    }
  }
  let result;

  try {
    result = await runRobotBusiness(
      e,
      'friends.remove',
      { confirmed: parsed?.confirmed ?? false, ...(!parsed?.confirmed ? { suggestTargets: true } : {}), ...selector },
      value => parseTargetSuggestions(value, raw => parseBackendFriendWorkflow(raw, 'remove')),
      next,
      receipt.render,
      undefined,
      receipt.handleError
    );
  } catch {
    await receipt.pending();

    return;
  }
  if (result.handled) { return; }
  if (result.data.mode === 'suggestions') {
    await message.send(targetSuggestionsBubble(e, '删除好友', result.data.ids, result.data.reason, undefined, [[backToFriends]]));

    return;
  }
  const workflow = result.data.result;

  if (workflow.outcome === 'locked' || workflow.removal?.outcome === 'locked') {
    sendFifthLayerLockedPage({
      bid: frame.bid,
      isPrivate: frame.isPrivate,
      message,
      title: frame.title,
      realmName: workflow.removal?.realmName ?? workflow.realmName ?? '未知'
    });

    return;
  }
  const targetId = Number(workflow.targetId);
  const target = workflow.target;

  if (!parsed || !Number.isSafeInteger(targetId) || targetId <= 0 || !target) {
    const reason = !parsed ? '使用方法：删除好友 <好友UID|@目标>' : '请输入有效的好友UID，或直接 @目标';

    await message.send(
      buildBubble({
        ...frame,
        sections: [{ lines: ['状态：请选择有效好友。', reason, ...friendRecoveryTips('friends.remove', reason).map(tip => tip.description)] }],
        footer: receipt.footer
      })
    );

    return;
  }
  if (target.id !== targetId || (selector.targetUid !== undefined && Number(selector.targetUid) !== targetId)) {
    await receipt.pending();

    return;
  }
  if (!parsed.confirmed && workflow.outcome === 'confirmation_required') {
    await message.send(
      buildBubble({
        ...frame,
        sections: [
          {
            title: target.name ?? '道友',
            id: targetId,
            lines: ['状态：等待确认删除。', '影响：确认后解除双方好友关系，重新结交须再次申请。', '限制：道侣关系受保护，删除时由服务端重新核对当前关系。'],
            actions: [
              { label: '确认删除', command: `/删除好友 ${targetId} 确认` },
              { label: '查看信息', command: `/查看信息 ${targetId}` }
            ]
          }
        ],
        footer: receipt.footer
      })
    );

    return;
  }
  const removal = workflow.removal;

  if (!parsed.confirmed || workflow.outcome !== 'result' || !removal) {
    await receipt.pending();

    return;
  }
  if (removal.outcome === 'removed') {
    await message.send(
      buildBubble({
        ...frame,
        status: 'done',
        sections: [
          { title: target.name ?? '道友', id: targetId, lines: ['状态：已删除好友。', '结果：双方好友关系已解除。', '说明：如需恢复往来，可重新结交。'] }
        ],
        footer: receipt.footer
      })
    );

    return;
  }
  const messages = {
    self: MSG_FRIEND.CANNOT_OPERATE_SELF,
    not_friend: MSG_FRIEND.NOT_YOUR_FRIEND,
    companion: MSG_FRIEND.IS_COMPANION,
    failed: MSG_FRIEND.DELETE_FAILED
  };

  await receipt.render({ title: frame.title, heading: '', text: messages[removal.outcome], buttons: [], advice: [] });
});
