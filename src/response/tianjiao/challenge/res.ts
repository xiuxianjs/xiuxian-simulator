import { BattleFormatGui, buildBattleBubble } from '@src/utils/battleMemoryMessage';
import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { tianjiaoChallengeArgument, parseRobotTianjiaoChallenge } from '@src/api/bot/tianjiao-robot-query';
import { selects } from '@src/response/config';
import { Format, onResponse, useEvent } from 'alemonjs';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;
  const feedback = async (text: string) => {
    await message.send(
      await BattleFormatGui(
        {
          isPrivate,
          bid,
          title: '',
          content: Format.createMarkdown().addText(text),
          footer: [
            { label: '登天奖励', command: '/登天奖励' },
            { label: '登天梯', command: '/登天梯' }
          ]
        },
        []
      )
    );
  };
  let result: ReturnType<typeof parseRobotTianjiaoChallenge>;

  try {
    const loaded = await runRobotBusiness(
      e,
      'tianjiao.challenge',
      { rankArg: tianjiaoChallengeArgument(e.MessageText || '') },
      parseRobotTianjiaoChallenge,
      next,
      reply => feedback(reply.text)
    );

    if (loaded.handled) {
      return;
    }
    result = loaded.data;
  } catch (error) {
    await feedback(error instanceof Error ? error.message : '登天挑战失败');

    return;
  }

  if (result.code === 'NO_MATCH') {
    return;
  }

  const sections: { title?: string; lines: (string | { bold: string })[] }[] = [];

  if (result.code === 'PARAM_ERROR') {
    sections.push({ lines: ['请输入正确的格式：/登天挑战 [排名]', '例如：/登天挑战 1'] });
  } else {
    const lines: (string | { bold: string })[] = [];

    for (const line of result.data.lines) {
      if (line === '') {
        continue;
      }
      lines.push(line === '战斗情况' ? { bold: line } : line);
    }
    sections.push({ title: result.data.title, lines });
  }

  const footer =
    result.code === 'SUCCESS'
      ? [
          ...(result.data.logId ? [{ label: '文字记录', command: `/查看战斗过程 ${result.data.logId}` }] : []),
          { label: '登天奖励', command: '/登天奖励' },
          { label: '登天梯', command: '/登天梯' }
        ]
      : [
          { label: '登天奖励', command: '/登天奖励' },
          { label: '登天梯', command: '/登天梯' }
        ];

  void message.send(buildBattleBubble({ isPrivate, bid, title: '', sections, footer }, [{ id: result.code === 'SUCCESS' ? result.data.logId : undefined }]));
});
