import { useMessage } from '@src/utils/useMessage';
/**
 * 杀神榜
 * 指令：/杀神榜
 *
 * 展示煞气 ≥ 30 的玩家列表
 */

import { parseBackendKillGodRanking } from '@src/api/bot/shaqi-queries';
import { MSG_PVP } from '@src/constants/messages';
import { selects } from '@src/response/config';
import { backToRankings, rankingEntry } from '@src/response/leaderboard/view';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { createQuoteMarkdown, FormatGui } from '@src/utils/messageHelper';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { Format, onResponse, useEvent } from 'alemonjs';
export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = isPrivateEvent(e);

  const [, next] = useEvent();
  const sendFailure = async (text: string) => {
    const md = Format.createMarkdown();

    md.addText(text);

    await message.send(FormatGui({ isPrivate, bid, title: '杀神榜', content: md }));
  };
  let result;

  try {
    result = await runRobotBusiness(e, 'pvp.kill-god-ranking', {}, parseBackendKillGodRanking, next, async reply => {
      await sendFailure(reply.text);
    });
  } catch {
    await sendFailure('查看杀神榜失败，请稍后再试');

    return;
  }
  if (result.handled) {
    return;
  }

  const { list, shaQiInfo, robberyRemaining, robberyDailyMax, streakText, hasKillGodTitle, canClaimTitle, myRank } = result.data;
  const pkNavigation = [
    { label: '可打劫道友', command: '/可打劫道友' },
    { label: '争夺历史', command: '/争夺历史' }
  ];
  const md = Format.createMarkdown();

  md.addText(myRank > 0 ? `我的排名：第 ${myRank} 名` : '我的排名：未上榜');
  md.addNewline();

  if (shaQiInfo) {
    md.addText(`煞气：${shaQiInfo.shaQi} · 打劫剩余${robberyRemaining}/${robberyDailyMax}次`);
    md.addNewline();
  }
  if (streakText) {
    md.addBlockquote(Format.createMarkdown().addText(streakText));
  }
  if (list.length === 0) {
    md.addText(MSG_PVP.KILL_GOD_EMPTY);
  }
  for (const entry of list) {
    md.addBlockquote(
      rankingEntry(entry.rank, {
        title: entry.name,
        id: entry.uid,
        lines: [`煞气：${entry.shaQi}`],
        actions: [{ label: '查看资料', command: `/查看信息 ${entry.uid}` }]
      })
    );
  }
  const selfEntry = myRank > 0 ? list.find(entry => entry.rank === myRank) : undefined;
  const myShaQi = selfEntry?.shaQi ?? shaQiInfo?.shaQi;

  // 三种状态都由服务端字段决定，机器人只排版，不推断名次或差距。
  if (hasKillGodTitle) {
    md.addBlockquote(createQuoteMarkdown(['状态：你已持有「杀神」称号 · 可在 /我的称号 佩戴']));
  } else if (canClaimTitle) {
    md.addBlockquote(createQuoteMarkdown(['状态：你当前是杀神榜榜一 · 可领取「杀神」称号'], [{ label: '领取', command: '/领取杀神称号' }]));
  } else if (myRank > 0) {
    md.addBlockquote(createQuoteMarkdown([`状态：当前第 ${myRank} 名${myShaQi === undefined ? '' : ` · 煞气 ${myShaQi}`} · 仅榜一可领`]));
  }

  void message.send(
    FormatGui({
      isPrivate,
      bid,
      title: '杀神榜',
      header: [{ label: '悬赏榜', command: '/悬赏榜' }, ...pkNavigation],
      footer: [
        [
          { label: '洞府仓库', command: '/洞府仓库' },
          ...(hasKillGodTitle ? [{ label: '我的称号', command: '/我的称号' }] : []),
          { label: '打劫记录', command: '/打劫记录' },
          { label: '仇人', command: '/仇人' },
          { label: '煞气', command: '/煞气' }
        ],
        [backToRankings]
      ],
      content: md
    })
  );
});
