import { friendRecoveryTips } from '@src/response/friendRecovery';
import { useMessage } from '@src/utils/useMessage';
import { parseBackendFriends } from '@src/api/bot/queries';
import { parseGuardedSocialQuery } from '@src/api/bot/social-robot-query';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { PAGE_SIZE } from '@src/constants';
import { sendFifthLayerLockedPage } from '@src/response/access/fifthLayer';
import { selects } from '@src/response/config';
import { buildBubble, type BubbleSection } from '@src/response/presentation';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { onResponse, useEvent } from 'alemonjs';
import { backToSocial, friendQueryFailure, friendRequests } from '../queryView';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e.UserId;
  const isPrivate = isPrivateEvent(e);
  const [, next] = useEvent();
  const match = (e.MessageText?.trim() ?? '').match(/^[!！/#＃]?我的好友\s*(\d+)?$/);
  const page = match?.[1] ? parseInt(match[1], 10) : 1;
  const frame = { isPrivate, bid, title: '我的好友' };

  if (!Number.isFinite(page)) {
    await message.send(
      buildBubble({
        ...frame,
        sections: [{ lines: ['状态：页码超出可查询范围'], actions: [{ label: '返回好友第一页', command: '/我的好友 1' }] }],
        footer: [[backToSocial]]
      })
    );

    return;
  }
  const backendPage = page >= 2 ** 63 ? 0 : page;
  const retry = Number.isSafeInteger(page) && page > 0 ? page : 1;
  const failure = friendQueryFailure(e, frame.title, `/我的好友 ${retry}`, backToSocial, 'friends.overview');
  let result;

  try {
    result = await runRobotBusiness(
      e,
      'friends.overview',
      { page: backendPage, pageSize: PAGE_SIZE },
      data => parseGuardedSocialQuery(data, parseBackendFriends),
      next,
      failure.render,
      undefined,
      failure.handleError
    );
  } catch {
    await failure.failure();

    return;
  }
  if (result.handled) {
    return;
  }
  const { access, data } = result.data;

  if (!access.ok) {
    sendFifthLayerLockedPage({ bid, isPrivate, message, title: frame.title, realmName: access.realmName });

    return;
  }
  if (!data) {
    return;
  }
  const { list, total, maxFriends, currentPage, pageSize } = data;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const sections: BubbleSection[] = [
    {
      lines: [
        total === 0 ? '状态：暂无好友。' : list.length ? '状态：已加载好友。' : '状态：本页暂无好友。',
        `好友数量：${total}/${maxFriends}`,
        ...(!list.length ? friendRecoveryTips('friends.overview', total === 0 ? '暂无好友' : '本页暂无好友').map(tip => `说明：${tip.description}`) : [])
      ],
      actions: !list.length && total > 0 ? [{ label: '返回好友第一页', command: '/我的好友 1' }] : undefined
    }
  ];

  for (const friend of list) {
    const id = friend.friendId;

    sections.push({
      title: friend.friendName,
      id,
      lines: [`关系：${friend.relationText}`, `灵犀：${friend.spiritBondLevel}（${friend.intimacy}）`, '查看：', '互动：'],
      lineActions: [
        [],
        [],
        [
          { label: '查看信息', command: `/查看信息 ${id}` },
          { label: '查看灵田', command: `/查看灵田 ${id}` }
        ],
        [
          { label: '赠送', command: `/赠送 ${id}` },
          { label: '飞信', command: `/发飞信 ${id} `, autoEnter: false },
          ...(access.canUseSpar ? [{ label: '比试', command: `/比试 ${id}` }] : [])
        ]
      ],
      actions: [
        ...(friend.canProposeCompanion ? [{ label: '结为道侣', command: `/结为道侣 ${friend.friendName}` }] : []),
        { label: '删除好友', command: `/删除好友 ${id}` }
      ]
    });
  }
  await message.send(
    buildBubble({
      ...frame,
      header: [{ label: '随机好友', command: '/随机好友' }, { label: '结交', command: '/结交 ', autoEnter: false }, friendRequests],
      sections,
      nav: total > 0 && currentPage > 0 && currentPage <= pages ? { current: currentPage, total: pages, count: total, command: '/我的好友 {page}' } : undefined,
      footer: [
        [
          { label: '刷新', command: `/我的好友 ${currentPage > 0 && currentPage <= pages ? currentPage : 1}` },
          { label: '赠礼记录', command: '/赠礼记录' },
          { label: '飞信收件', command: '/飞信' },
          { label: '黑名单', command: '/黑名单' }
        ],
        [backToSocial]
      ]
    })
  );
});
