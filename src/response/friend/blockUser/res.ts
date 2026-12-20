import { useMessage } from '@src/utils/useMessage';
import { parseBackendBlockUser } from '@src/api/bot/block-user-by-name';
import { parseGuardedSocialAction } from '@src/api/bot/social-robot-query';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { sendFifthLayerLockedPage } from '@src/response/access/fifthLayerView';
import { selects } from '@src/response/config';
import { buildBubble } from '@src/response/presentation';
import { friendRecoveryTips } from '@src/response/friendRecovery';
import { onResponse, useEvent } from 'alemonjs';
import { friendActionReceipt } from '../actionReceipt';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const receipt = friendActionReceipt(e, 'friends.block', '拉黑用户');
  const { frame } = receipt;
  const match = (e.MessageText?.trim() ?? '').match(/^[!！/#＃]?拉黑\s+(.+)$/);
  const input = match?.[1]?.trim() ?? '';
  let result;

  try {
    result = await runRobotBusiness(
      e,
      'friends.block',
      { targetName: input },
      value => parseGuardedSocialAction(value, parseBackendBlockUser),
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
  const { access, data } = result.data;

  if (!access.ok || data?.outcome === 'locked') {
    sendFifthLayerLockedPage({ bid: frame.bid, isPrivate: frame.isPrivate, message, title: frame.title, realmName: data?.realmName ?? access.realmName });

    return;
  }
  if (!input && data === null) {
    const reason = '使用方法：拉黑 <玩家名称>';

    await message.send(
      buildBubble({
        ...frame,
        sections: [
          {
            lines: [
              '状态：请输入要拉黑的道友名称。',
              reason,
              '影响：对方将无法向你发送结交申请，普通好友关系可能同时解除，道侣关系受保护。',
              ...friendRecoveryTips('friends.block', reason).map(tip => tip.description)
            ],
            actions: [{ label: '输入道号', command: '/拉黑 ', autoEnter: false }]
          }
        ],
        footer: receipt.footer
      })
    );

    return;
  }
  if (input && data?.outcome === 'blocked') {
    const text = `已将${data.name ?? '该用户'}加入黑名单`;

    await message.send(
      buildBubble({
        ...frame,
        status: 'done',
        sections: [
          {
            lines: ['状态：已拉黑。', text, '影响：对方将无法向你发送结交申请。', ...friendRecoveryTips('friends.block', text).map(tip => tip.description)]
          }
        ],
        footer: receipt.footer
      })
    );

    return;
  }
  const reasons = {
    target_not_found: '未找到匹配玩家，请检查目标',
    self: '不能拉黑自己',
    target_missing: '该用户不存在',
    full: '黑名单数量已达上限（100人）',
    already_blocked: '该用户已在黑名单中',
    failed: '操作失败，请稍后再试'
  };

  if (data && data.outcome !== 'blocked') {
    await receipt.render({ title: frame.title, heading: '', text: reasons[data.outcome], buttons: [], advice: [] });

    return;
  }
  await receipt.pending();
});
