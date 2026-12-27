import { useMessage } from '@src/utils/useMessage';
/**
 * 凶兽排行指令
 * 指令：#凶兽排行
 */
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotWorldBossRanking } from '@src/api/bot/world-boss-robot-query';
import { backToRankings, rankingEntry } from '@src/response/leaderboard/view';
import { selects } from '@src/response/config';
import { FormatGui } from '@src/utils/messageHelper';
import { Format, onResponse, useEvent } from 'alemonjs';
export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;

  const [, next] = useEvent();
  const sendFailure = async (text: string) => {
    const md = Format.createMarkdown();

    md.addText(text);
    await message.send(FormatGui({ isPrivate, bid, title: '', content: md }));
  };
  const loaded = await runRobotBusiness(e, 'world-boss.ranking', {}, parseRobotWorldBossRanking, next, async reply => {
    await sendFailure(reply.text);
  }).catch(async error => {
    await sendFailure(error instanceof Error ? error.message : '查询排行失败');

    return { handled: true as const };
  });

  if (loaded.handled) {
    return;
  }
  const md = Format.createMarkdown();

  const { stageName, ranking, myRank, myDamage, challengeAttempts = 0 } = loaded.data;

  md.addText(`🏆 凶兽伤害排行 · ${stageName}`);
  md.addNewline();
  md.addNewline();

  if (ranking.length === 0) {
    md.addBlockquote(Format.createMarkdown().addText('暂无挑战记录'));
  } else {
    for (const item of ranking) {
      md.addBlockquote(rankingEntry(item.rank, { title: item.name, lines: [`伤害：${item.damage}`] }));
      md.addNewline();
    }
  }

  md.addNewline();
  if (myRank) {
    md.addBlockquote(Format.createMarkdown().addText(`我的排名：第 ${myRank} 名`).addNewline().addText(`我的伤害：${myDamage}`));
  } else {
    md.addBlockquote(Format.createMarkdown().addText('我的排名：暂未参与'));
  }

  md.addNewline();

  md.addNewline();

  void message.send(
    FormatGui({
      isPrivate,
      bid,
      title: '凶兽排行',
      content: md,
      footer: [
        [
          { label: '凶兽信息', command: '/凶兽' },
          ...(challengeAttempts > 0 ? [{ label: '挑战凶兽', command: '/挑战凶兽' }] : []),
          ...(challengeAttempts > 1 ? [{ label: '打完剩余', command: '/挑战凶兽 全部' }] : [])
        ],
        [backToRankings]
      ]
    })
  );
});
