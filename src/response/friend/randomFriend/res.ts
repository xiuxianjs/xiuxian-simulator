import { parseBackendRandomFriend } from '@src/api/bot/random-friend-queries';
import { sendFifthLayerLockedPage } from '@src/response/access/fifthLayer';
import { selects } from '@src/response/config';
import { friendRecoveryTips } from '@src/response/friendRecovery';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { buildBubble, type BubbleSection } from '@src/response/presentation';
import { useMessage } from '@src/utils/useMessage';
import { logger, onResponse, useEvent } from 'alemonjs';

function adviceSections(tips: ReturnType<typeof friendRecoveryTips>): BubbleSection[] {
  return tips.map(tip => ({
    lines: [tip.description],
    actions: [{ label: tip.label, command: tip.command }]
  }));
}

/**
 * 随机好友推荐指令
 * 指令：/随机好友
 */
export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;
  const [, next] = useEvent();

  try {
    const result = await runRobotBusiness(e, 'friends.random', {}, parseBackendRandomFriend, next);

    if (result.handled) {
      return;
    }

    if (!result.data.access.ok) {
      sendFifthLayerLockedPage({ bid, isPrivate, message, title: '随机好友', realmName: result.data.access.realmName ?? '未知' });

      return;
    }

    if (!result.data.player) {
      const reason = '当前没有可以推荐的道友，请稍后再试';

      void message.send(
        buildBubble({
          isPrivate,
          bid,
          title: '随机推荐道友',
          sections: [{ lines: [reason] }, ...adviceSections(friendRecoveryTips('friends.random', reason))]
        })
      );

      return;
    }

    const { uid: targetUid, mid, name } = result.data.player;
    const realmName = result.data.player.realmName ?? '无境界';
    const activeTitle = result.data.player.activeTitle ?? '无';

    void message.send(
      buildBubble({
        isPrivate,
        bid,
        title: '随机推荐道友',
        sections: [
          {
            title: name,
            id: targetUid,
            lines: [...(mid ? [`MID：${mid}`] : []), `称号：${activeTitle}`, `境界：${realmName}`, '说明：茫茫人海，缘来是你，不妨结为道友，共赴仙途'],
            actions: [
              { label: '结交', command: `结交 ${targetUid}` },
              { label: '查看', command: `查看信息 ${targetUid}` },
              { label: '比试', command: `比试 ${targetUid}` }
            ]
          }
        ]
      })
    );
  } catch (error) {
    logger.error('[随机好友] 错误:', error);

    void message.send(
      buildBubble({
        isPrivate,
        bid,
        title: '随机推荐道友',
        status: 'fail',
        sections: [{ lines: [error instanceof Error ? error.message : '推荐道友失败，请稍后再试'] }]
      })
    );
  }
});
