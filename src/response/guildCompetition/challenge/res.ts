import { BattleFormatGui } from '@src/utils/battleMemoryMessage';
import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { competitionChallengeArguments, parseRobotCompetitionChallenge } from '@src/api/bot/competition-challenge-robot-query';
import { selects } from '@src/response/config';
import type { GuiButton } from '@src/utils/messageHelper';
import { FormatGui } from '@src/utils/messageHelper';
import { Format, onResponse, useEvent } from 'alemonjs';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;

  const [, next] = useEvent();
  const sendFailure = async (text: string) => {
    const md = Format.createMarkdown();

    const status = text.includes('次数已用完')
      ? '次数已达上限'
      : /未报名|未加入|不能挑战|不能重复|未配置参赛|淘汰赛阶段|指令格式|没有可用/.test(text)
        ? '条件未达成'
        : '结果待核对';

    md.addText('状态：' + status)
      .addNewline()
      .addText(text);
    if (status === '结果待核对') {
      md.addNewline().addText('请查看战斗记录核对结果，避免重复挑战。');
    }
    await message.send(
      FormatGui({
        isPrivate,
        bid,
        title: '宗门大比 · 挑战',
        content: md,
        footer: [[{ label: '查看战斗记录', command: '/宗门大比战斗记录 1' }], [{ label: '返回大比', command: '/宗门大比' }]]
      })
    );
  };
  const loaded = await runRobotBusiness(
    e,
    'competition.challenge',
    competitionChallengeArguments(e.MessageText ?? ''),
    parseRobotCompetitionChallenge,
    next,
    async reply => {
      await sendFailure(reply.text);
    }
  ).catch(async error => {
    await sendFailure(error instanceof Error ? error.message : '挑战失败');

    return { handled: true as const };
  });

  if (loaded.handled) {
    return;
  }
  if (loaded.data.outcome === 'usage') {
    await sendFailure('指令格式：/挑战宗门 [宗门ID]');

    return;
  }
  const battleLogId = loaded.data.battleLogId;

  const footer: GuiButton[] = [];

  if (battleLogId) {
    footer.push({ label: '查看战报', command: `/查看战斗过程 ${battleLogId}` });
  }
  if (!battleLogId) {
    footer.push({ label: '战斗记录', command: '/宗门大比战斗记录 1' });
  }
  footer.push({ label: '挑战列表', command: '/可挑战宗门列表' });

  const md = Format.createMarkdown();

  md.addText('状态：挑战已结算').addNewline();
  for (const line of loaded.data.details) {
    md.addText(line).addNewline();
  }
  md.addText(loaded.data.message);

  await message.send(
    await BattleFormatGui(
      {
        isPrivate,
        bid,
        title: '宗门大比 - 挑战',
        content: md,
        footer: [footer, [{ label: '返回大比', command: '/宗门大比' }]]
      },
      [{ id: battleLogId }]
    )
  );
});
