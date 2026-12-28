import { adviceRenderer } from '@src/response/feedbackRenderer';
import { appendMiddlewareAdvice } from '@src/response/middlewareReply';
import { leaderboardRecoveryTips } from '@src/response/leaderboardRecovery';
import { backToRankings, rankingEntry, rankingView, rankingSelfText, rankingFeedbackMarkdown, rankingFailureMarkdown } from '@src/response/leaderboard/view';
import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotPopularityPage } from '@src/api/bot/popularity-queries';
import { selects } from '@src/response/config';
import { FormatGui } from '@src/utils/messageHelper';
import { Format, onResponse, useEvent } from 'alemonjs';
export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;
  const msg = e.MessageText ?? '';
  const [, next] = useEvent();
  const view = rankingView(msg);
  let response;

  try {
    response = await runRobotBusiness(
      e,
      'leaderboard.popularity',
      { page: view.page, pageOnly: true },
      data => parseRobotPopularityPage(data, view.page),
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
      FormatGui({ isPrivate, bid, title: '人气排行榜', content: rankingFailureMarkdown('leaderboard.popularity', '查看人气排行榜失败，请稍后再试') })
    );

    return;
  }
  if (response.handled) {
    return;
  }
  const { items: slice, self, page, total } = response.data;
  const totalPages = Math.max(1, Math.ceil(total / 10));
  const md = Format.createMarkdown();

  const selfText = rankingSelfText(self);

  if (selfText) {
    md.addText(selfText);
    md.addNewline();
  }

  if (slice.length === 0) {
    md.addText('暂无人气排行数据');
    appendMiddlewareAdvice(md, leaderboardRecoveryTips('leaderboard.popularity', '暂无排行数据'));
  } else {
    for (const item of slice) {
      md.addBlockquote(
        rankingEntry(item.rank, {
          title: item.name,
          id: item.uid,
          lines: [`人气：${item.popularity}`],
          actions: [{ label: '查看资料', command: `/查看信息 ${item.uid}` }]
        })
      );
    }
  }

  void message.send(
    FormatGui({
      isPrivate,
      bid,
      title: '人气排行榜',
      content: md,

      footer: [backToRankings],
      nav:
        totalPages > 1
          ? {
              current: page,
              total: totalPages,
              count: total,
              command: '/人气排行榜 {page}'
            }
          : undefined
    })
  );
});
