import { formatNumber } from '@src/utils/formatHelper';
import { adviceRenderer } from '@src/response/feedbackRenderer';
import { appendMiddlewareAdvice } from '@src/response/middlewareReply';
import { leaderboardRecoveryTips } from '@src/response/leaderboardRecovery';
import { backToRankings, rankingEntry, rankingView, rankingSelfText, rankingFeedbackMarkdown, rankingFailureMarkdown } from '@src/response/leaderboard/view';
import { useMessage } from '@src/utils/useMessage';
/**
 * 区境界排行榜
 * 指令：/区境界排行榜 [页码]
 * 在归属同一世界服机器人的玩家中，按境界等级降序、修为降序排名，前50名
 */
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotRealmPage } from '@src/api/bot/realm-ranking-queries';
import { selects } from '@src/response/config';
import { FormatGui } from '@src/utils/messageHelper';
import { Format, onResponse, useEvent } from 'alemonjs';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;

  const msg = e.MessageText ?? '';

  const view = rankingView(msg);
  const [, next] = useEvent();
  let response;

  try {
    response = await runRobotBusiness(
      e,
      'leaderboard.realm-region',
      { page: view.page, pageOnly: true },
      data => parseRobotRealmPage(data, view.page, true),
      next,
      adviceRenderer(async reply => {
        await message.send(
          FormatGui({
            isPrivate,
            bid,
            title: reply.title,
            content: rankingFeedbackMarkdown(reply),
            footer: reply.buttons.length ? reply.buttons : undefined
          })
        );
      })
    );
  } catch {
    void message.send(
      FormatGui({ isPrivate, bid, title: '区境界排行榜', content: rankingFailureMarkdown('leaderboard.realm-region', '查看区境界排行榜失败，请稍后再试') })
    );

    return;
  }
  if (response.handled) {
    return;
  }
  const currentUid = e.uid as number;
  const { items: slice, total, page, self, canUseSpar } = response.data;
  const totalPages = Math.max(1, Math.ceil(total / 10));

  const md = Format.createMarkdown();

  const selfText = rankingSelfText(self);

  if (selfText) {
    md.addText(selfText);
    md.addNewline();
  }

  if (slice.length === 0) {
    md.addText('当前区内暂无排行数据');
    appendMiddlewareAdvice(md, leaderboardRecoveryTips('leaderboard.realm-region', '暂无排行数据'));
  } else {
    for (const item of slice) {
      const btns: { label: string; command: string }[] = [{ label: '查看资料', command: `/查看信息 ${item.uid}` }];

      if (canUseSpar && currentUid !== item.uid) {
        btns.push({ label: '比试', command: `/比试 ${item.uid}` });
      }

      if (currentUid && currentUid !== item.uid) {
        btns.push({ label: '点赞', command: `/点赞人气 ${item.uid} regionRealm` });
      }

      md.addBlockquote(
        rankingEntry(item.rank, {
          title: item.name,
          id: item.uid,
          suffix: item.uid === currentUid ? '· 我' : undefined,
          lines: [`境界：${item.realmName}`, `修为：${formatNumber(item.experience)}`],
          actions: btns
        })
      );
    }
  }

  void message.send(
    FormatGui({
      isPrivate,
      bid,
      title: '区境界排行榜',
      content: md,
      header: [
        { label: '全服', command: '/境界排行榜' },
        { label: '本区', selected: true, command: '/区境界排行榜' }
      ],

      footer: [backToRankings],
      nav:
        totalPages > 1
          ? {
              current: page,
              total: totalPages,
              count: total,
              command: '/区境界排行榜 {page}'
            }
          : undefined
    })
  );
});
