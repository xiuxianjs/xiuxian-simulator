import { adviceRenderer } from '@src/response/feedbackRenderer';
import type { RobotMiddlewareReply } from '@src/api/bot/middleware-entry';
import { leaderboardRecoveryTips } from '@src/response/leaderboardRecovery';
import { appendMiddlewareAdvice } from '@src/response/middlewareReply';
import { backToRankings, rankingEntry, rankingSelfText, rankingFeedbackMarkdown } from '@src/response/leaderboard/view';
import { useMessage } from '@src/utils/useMessage';
/**
 * 主线排行榜
 * 指令：/主线排行榜 [页码]
 * 按历史累计最高🌟排名前50
 */
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseStorylineRankingQuery } from '@src/api/bot/storyline-ranking-queries';
import { selects } from '@src/response/config';
import { FormatGui } from '@src/utils/messageHelper';
import { Format, onResponse, useEvent, logger } from 'alemonjs';
export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;
  const msg = e.MessageText || '';
  const [, parentNext] = useEvent();
  const sendFailure = adviceRenderer(async (reply: RobotMiddlewareReply) => {
    await message.send(FormatGui({ isPrivate, bid, title: '主线排行榜', content: rankingFeedbackMarkdown(reply), footer: reply.buttons }));
  });
  const response = await runRobotBusiness(
    e,
    'leaderboard.storyline',
    { input: msg, top50: true },
    value => {
      if (value && typeof value === 'object' && 'outcome' in value && value.outcome === 'ignored') {
        return { ignored: true as const };
      }
      const query = parseStorylineRankingQuery(value);

      if (!query.leaderboard) {
        throw new Error('查询接口资格与榜单不一致');
      }

      return { ignored: false as const, data: query.leaderboard };
    },
    parentNext,
    sendFailure
  ).catch(async error => {
    logger.error('查询主线排行榜失败:', error);
    await sendFailure({
      title: '',
      heading: '',
      text: error instanceof Error ? error.message : '查询主线排行榜失败',
      buttons: [],
      advice: leaderboardRecoveryTips('leaderboard.storyline', '查询失败')
    });

    return { handled: true as const };
  });

  if (response.handled) {
    return;
  }
  if (response.data.ignored) {
    await sendFailure({
      title: '',
      heading: '',
      text: '页码无效，请从榜首重新查看。',
      buttons: [],
      advice: leaderboardRecoveryTips('leaderboard.storyline', '参数无效')
    });

    return;
  }
  const result = { data: response.data.data };
  const currentUid = e.uid as number;
  const md = Format.createMarkdown();

  const items = result.data.items.filter(row => row.rank <= 50).slice(0, 10);

  const selfText = rankingSelfText(result.data.self);

  if (selfText) {
    md.addText(selfText);
    md.addNewline();
  }
  if (items.length === 0) {
    md.addText('暂无排行数据');
    appendMiddlewareAdvice(md, leaderboardRecoveryTips('leaderboard.storyline', '暂无排行数据'));
  } else {
    for (const item of items) {
      const btns: { label: string; command: string }[] = [{ label: '查看资料', command: `/查看信息 ${item.uid}` }];

      if (currentUid && currentUid !== item.uid) {
        btns.push({ label: '点赞', command: `/点赞人气 ${item.uid} storyline` });
      }

      md.addBlockquote(
        rankingEntry(item.rank, {
          title: item.name,
          id: item.uid,
          suffix: item.uid === currentUid ? '· 我' : undefined,
          lines: [`星数：${item.totalStars}`],
          actions: btns
        })
      );
    }
  }

  void message.send(
    FormatGui({
      isPrivate,
      bid,
      title: '主线排行榜',
      content: md,

      footer: [backToRankings],
      nav:
        result.data.totalPages > 1
          ? {
              current: result.data.page,
              total: result.data.totalPages,
              count: result.data.total,
              command: '/主线排行榜 {page}'
            }
          : undefined
    })
  );
});
