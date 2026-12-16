import { backToRankings, rankingEntry, rankingView, rankingSelfText } from '@src/response/leaderboard/view';
import { useMessage } from '@src/utils/useMessage';
/**
 * 妖塔排行榜
 * 指令：/妖塔排行榜 [页码]
 * 按历史累计最高🌟排名前50
 */
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseTowerRanking } from '@src/api/bot/tower-ranking-queries';
import { sendDemonTowerLockedPage } from '@src/response/demonTower/access';
import { selects } from '@src/response/config';
import { FormatGui } from '@src/utils/messageHelper';
import { Format, onResponse, useEvent } from 'alemonjs';
export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;
  const msg = e.MessageText ?? '';

  const [, next] = useEvent();
  const loaded = await runRobotBusiness(e, 'demon-tower.ranking', { pageText: String(rankingView(msg).page), top50: true }, parseTowerRanking, next);

  if (loaded.handled) {
    return;
  }
  const result = loaded.data;
  const currentUid = e.uid as number;

  if (!result.access.ok || !result.leaderboard) {
    sendDemonTowerLockedPage({ bid, isPrivate, message, realmName: result.access.realmName ?? '未知', title: '妖塔排行榜' });

    return;
  }
  const d = result.leaderboard;

  const items = d.list.filter(row => row.rank <= 50).slice(0, 10);
  const md = Format.createMarkdown();

  const selfText = rankingSelfText(d.self);

  if (selfText) {
    md.addText(selfText);
    md.addNewline();
  }

  if (items.length === 0) {
    md.addText('暂无排行数据');
  } else {
    for (const item of items) {
      const btns: { label: string; command: string }[] = [{ label: '查看资料', command: `/查看信息 ${item.playerId}` }];

      if (currentUid && currentUid !== item.playerId) {
        btns.push({ label: '点赞', command: `/点赞人气 ${item.playerId} demonTower` });
      }

      md.addBlockquote(
        rankingEntry(item.rank, {
          title: item.name,
          id: item.playerId,
          suffix: item.playerId === currentUid ? '· 我' : undefined,
          lines: [`星数：${item.totalStars} · 最高层：${item.highestLayer}`],
          actions: btns
        })
      );
    }
  }

  void message.send(
    FormatGui({
      isPrivate,
      bid,
      title: '妖塔排行榜',
      content: md,

      footer: [backToRankings],
      nav:
        d.totalPages > 1
          ? {
              current: d.page,
              total: d.totalPages,
              count: d.total,
              command: '/妖塔排行榜 {page}'
            }
          : undefined
    })
  );
});
