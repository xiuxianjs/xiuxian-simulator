import { friendRecoveryTips } from '@src/response/friendRecovery';
import { formatGameTime } from '@src/utils/gameTime';
import { useMessage } from '@src/utils/useMessage';
import { parseBackendBlocklist } from '@src/api/bot/queries';
import { parseGuardedSocialQuery } from '@src/api/bot/social-robot-query';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { sendFifthLayerLockedPage } from '@src/response/access/fifthLayer';
import { selects } from '@src/response/config';
import { buildBubble } from '@src/response/presentation';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { PAGE_SIZE } from '@src/constants';
import { onResponse, useEvent } from 'alemonjs';
import { backToFriends, friendQueryFailure } from '../queryView';

function blocklistPage(value: unknown, page: number) {
  const legacy = Array.isArray(value);
  const data = value as { total: number; items: unknown };
  const rows = parseBackendBlocklist(legacy ? value : data.items);
  const count = legacy ? rows.length : data.total;
  const total = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const current = Math.min(page, total);
  const start = (current - 1) * PAGE_SIZE;
  const items = legacy ? rows.slice(start, start + PAGE_SIZE) : rows;

  if (!Number.isSafeInteger(count) || count < 0 || items.length !== Math.min(PAGE_SIZE, count - start)) {
    throw new Error('黑名单分页数据不完整');
  }

  return { items, count, total, current };
}

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const frame = { isPrivate: isPrivateEvent(e), bid: e.UserId, title: '黑名单' };
  const match = (e.MessageText ?? '').trim().match(/^[!！/#＃]?黑名单\s*(\d+)?$/);
  const requested = Number(match?.[1] ?? 1);
  const page = Number.isSafeInteger(requested) && requested > 0 ? requested : 1;
  const failure = friendQueryFailure(e, frame.title, `/黑名单 ${page}`, backToFriends, 'friends.blocklist');
  let result;

  try {
    result = await runRobotBusiness(
      e,
      'friends.blocklist',
      { pageOnly: true, page },
      data => parseGuardedSocialQuery(data, value => blocklistPage(value, page)),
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
  const { access, data } = result.data;

  if (!access.ok) {
    sendFifthLayerLockedPage({ bid: frame.bid, isPrivate: frame.isPrivate, message, title: frame.title, realmName: access.realmName });

    return;
  }
  if (!data) { return; }
  const { items, count, total, current } = data;

  await message.send(
    buildBubble({
      ...frame,
      sections: [
        {
          lines: [
            items.length ? `状态：已拉黑 ${count} 位道友。` : '状态：黑名单为空。',
            ...(items.length
              ? ['说明：解除拉黑后可重新结交，原好友关系不会自动恢复。']
              : friendRecoveryTips('friends.blocklist', '黑名单为空').map(tip => tip.description))
          ]
        },
        ...items.map(item => ({
          title: item.blockedUserName,
          id: item.id,
          suffix: '· 黑名单记录',
          lines: ['状态：已拉黑', `拉黑时间：${formatGameTime(item.createdAt)}`],
          actions: [{ label: '解除拉黑', command: `/取消拉黑 ${item.id}` }]
        }))
      ],
      nav: total > 1 ? { current, total, count, command: '/黑名单 {page}' } : undefined,
      footer: [
        [
          { label: '刷新', command: `/黑名单 ${current}` },
          { label: '好友设置', command: '/好友设置' }
        ],
        [backToFriends]
      ]
    })
  );
});
