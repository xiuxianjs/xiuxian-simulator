import { useMessage } from '@src/utils/useMessage';
import { parseBackendFriendMutation } from '@src/api/bot/friend-request-actions';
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
  const receipt = friendActionReceipt(e, 'friends.accept', '同意结交');
  const { frame } = receipt;
  const match = (e.MessageText?.trim() ?? '').match(/^[!！/#＃]?同意结交\s+(\d+)$/);
  const input = match?.[1]?.trim() ?? '';
  const id = input ? parseInt(input, 10) : null;
  const args = { requestId: id === null ? '' : id.toString() };
  let result;

  try {
    result = await runRobotBusiness(
      e,
      'friends.accept',
      args,
      value => parseGuardedSocialAction(value, parseBackendFriendMutation),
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

  if (!access.ok) {
    sendFifthLayerLockedPage({ bid: frame.bid, isPrivate: frame.isPrivate, message, title: frame.title, realmName: access.realmName });

    return;
  }
  if (!input && data === null) {
    await receipt.usage();

    return;
  }
  if (data && !data.success && data.requestId === id && Number.isSafeInteger(id) && id !== null && id > 0) {
    await receipt.render({ title: frame.title, heading: '', text: data.message, buttons: [], advice: [] });

    return;
  }
  if (!data?.success || !Number.isSafeInteger(id) || id === null || id <= 0 || data.requestId !== id) {
    await receipt.pending();

    return;
  }
  await message.send(
    buildBubble({
      ...frame,
      status: 'done',
      sections: [{ lines: ['状态：已成为好友。', `已同意「${data.fromUserName}」的结交申请`, `申请编号：${data.requestId}`, '你们已成为好友。'] }],
      footer: receipt.footer
    })
  );
});
