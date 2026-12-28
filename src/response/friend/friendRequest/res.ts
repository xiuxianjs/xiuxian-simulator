import { formatGameTime } from '@src/utils/gameTime';
import { useMessage } from '@src/utils/useMessage';
import { parseBackendFriendRequests } from '@src/api/bot/queries';
import { parseGuardedSocialQuery } from '@src/api/bot/social-robot-query';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { sendFifthLayerLockedPage } from '@src/response/access/fifthLayer';
import { selects } from '@src/response/config';
import { buildBubble } from '@src/response/presentation';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { onResponse, useEvent } from 'alemonjs';
import { backToFriends, friendQueryFailure, friendQueryPage } from '../queryView';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e.UserId;
  const isPrivate = isPrivateEvent(e);
  const [, next] = useEvent();
  const frame = { isPrivate, bid, title: '结交申请' };
  const match = (e.MessageText ?? '').trim().match(/^[!！/#＃]?好友申请\s*(\d+)?$/);
  const requested = Number(match?.[1] ?? 1);
  const page = Number.isSafeInteger(requested) && requested > 0 ? requested : 1;
  const failure = friendQueryFailure(e, frame.title, `/好友申请 ${page}`, backToFriends, 'friends.requests');
  let result;

  try {
    result = await runRobotBusiness(
      e,
      'friends.requests',
      { pageOnly: true, page },
      data => parseGuardedSocialQuery(data, value => friendQueryPage(value, page, parseBackendFriendRequests)),
      next,
      failure.render,
      undefined,
      failure.handleError
    );
  } catch {
    await failure.failure();

    return;
  }
  if (result.handled) { return; }
  const { access, data: pending } = result.data;

  if (!access.ok) {
    sendFifthLayerLockedPage({ bid, isPrivate, message, title: frame.title, realmName: access.realmName });

    return;
  }
  if (!pending) { return; }
  const { items, count, total, current } = pending;

  await message.send(
    buildBubble({
      ...frame,
      sections: [
        { lines: [count ? `状态：${count} 条待处理结交申请。` : '状态：暂无待处理的结交申请。', '说明：申请自提交起1小时内有效。'] },
        ...items.map(request => ({
          title: request.fromUserName,
          id: request.fromUserId,
          lines: [
            '状态：待处理',
            `申请编号：${request.id}`,
            `境界：${request.fromUserRealm}`,
            `申请时间：${formatGameTime(request.createdAt)}`,
            ...(request.message ? [`附言：${request.message}`] : [])
          ],
          actions: [
            { label: '查看信息', command: `/查看信息 ${request.fromUserId}` },
            { label: '同意', command: `/同意结交 ${request.id}` },
            { label: '拒绝', command: `/拒绝结交 ${request.id}` }
          ]
        }))
      ],
      nav: total > 1 ? { current, total, count, command: '/好友申请 {page}' } : undefined,
      footer: [[{ label: '刷新申请', command: `/好友申请 ${current}` }], [backToFriends]]
    })
  );
});
