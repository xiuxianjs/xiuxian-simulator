import { buildBattleBubble } from '@src/utils/battleMemoryMessage';
import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotTowerChallenge, rankingChallengeArgument } from '@src/api/bot/ranking-robot-query';
import { selects } from '@src/response/config';
import { FormatGui } from '@src/utils/messageHelper';
import { buildBubble } from '@src/response/presentation/bubble';
import { Format, onResponse, useEvent } from 'alemonjs';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;
  let result: ReturnType<typeof parseRobotTowerChallenge>;

  try {
    const loaded = await runRobotBusiness(
      e,
      'ranking.challenge',
      { rankArg: rankingChallengeArgument(e.MessageText || '') },
      parseRobotTowerChallenge,
      next,
      async reply => {
        await message.send(
          FormatGui({
            isPrivate,
            bid,
            title: '',
            content: Format.createMarkdown().addText(reply.text),
            footer: reply.buttons.length ? reply.buttons : undefined
          })
        );
      }
    );

    if (loaded.handled) {
      return;
    }
    result = loaded.data;
  } catch (error) {
    void message.send(
      FormatGui({ isPrivate, bid, title: '', content: Format.createMarkdown().addText(error instanceof Error ? error.message : '挑战排名失败，请稍后再试') })
    );

    return;
  }
  if (result.code === 'PARAM_ERROR') {
    void message.send(buildBubble({ isPrivate, bid, title: '', sections: [{ lines: ['请输入正确的格式：/挑战排名 [排名]'] }] }));

    return;
  }
  const data = result.data;
  const experienceText =
    data.normalExperienceGained === undefined ? `${data.experienceGained}${data.experienceBonusText}` : String(data.normalExperienceGained);
  const lines: (string | { bold: string })[] = [
    { bold: data.battle.winner === 'A' ? '挑战成功！' : '挑战失败' },
    data.message,
    `修为 +${experienceText}  声望 +${data.reputationGained}`,
    `总回合数：${data.battle.rounds}；胜利方：${data.battle.winner === 'A' ? '你方' : '对方'}`
  ];

  if (data.talentExperienceBonus) {
    lines.push(`天赋：修为 +${data.talentExperienceBonus}（已计入）`);
  }
  const sections: { lines: (string | { bold: string })[] }[] = [{ lines }];

  for (const notice of data.treasureEffects ?? []) {
    sections.push({ lines: [notice.description, ...notice.benefits.map(benefit => ({ bold: benefit }))] });
  }
  void message.send(
    buildBattleBubble(
      {
        isPrivate,
        bid,
        title: '',
        sections,
        footer: [
          ...(data.logId ? [{ label: '文字记录', command: `/查看战斗过程 ${data.logId}` }] : []),
          { label: '通天塔', command: '/通天塔' },
          { label: '首通奖励', command: '/首通排名奖励' }
        ]
      },
      [{ id: data.logId }]
    )
  );
});
