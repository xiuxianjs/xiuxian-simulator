import { useMessage } from '@src/utils/useMessage';
import { parseBackendFriendReject } from '@src/api/bot/friend-request-reject';
import { parseGuardedSocialAction } from '@src/api/bot/social-robot-query';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { sendFifthLayerLockedPage } from '@src/response/access/fifthLayerView';
import { selects } from '@src/response/config';
import { buildBubble } from '@src/response/presentation';
import { onResponse, useEvent } from 'alemonjs';
import { friendActionReceipt } from '../actionReceipt';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const receipt = friendActionReceipt(e, 'friends.reject', '拒绝结交');
  const { frame } = receipt;
  const match = (e.MessageText?.trim() ?? '').match(/^[!！/#＃]?拒绝结交\s+(\d+)$/);
  const input = match?.[1]?.trim() ?? '';
  const id = input ? parseInt(input, 10) : null;
  const args = { requestId: id === null ? '' : id.toString() };
  let result;

  try {
    result = await runRobotBusiness(
      e,
      'friends.reject',
      args,
      value => parseGuardedSocialAction(value, parseBackendFriendReject),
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
    await receipt.usage();

    return;
  }
  if (data?.outcome === 'not_found' || data?.outcome === 'processed') {
    await receipt.render({
      title: frame.title,
      heading: '',
      text: data.outcome === 'not_found' ? '申请不存在' : '该申请已处理或已过期',
      buttons: [],
      advice: []
    });

    return;
  }
  if (data?.outcome !== 'rejected' || id === null || !Number.isSafeInteger(id) || id <= 0) {
    await receipt.pending();

    return;
  }
  await message.send(
    buildBubble({
      ...frame,
      status: 'done',
      sections: [
        {
          lines: [
            '状态：已拒绝申请。',
            `已拒绝「${data.listed ? (data.fromUserName ?? '未知用户') : '对方'}」的结交申请`,
            `申请编号：${id}`,
            '说明：本次申请已结束。'
          ]
        }
      ],
      footer: receipt.footer
    })
  );
});
