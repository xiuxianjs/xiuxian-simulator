import { useMessage } from '@src/utils/useMessage';
/**
 * 查看战斗过程
 * 指令：查看战斗过程 [战斗日志ID]
 */

import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotBattleLog } from '@src/api/bot/battle-log-query';
import { selects } from '@src/response/config';
import { FormatGui } from '@src/utils/messageHelper';
import { buildBattleBubble } from '@src/utils/battleMemoryMessage';
import { Format, onResponse, useEvent } from 'alemonjs';
export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;
  const regex = /^(!|！|\/|#|＃)?查看战斗过程\s+(.+)$/;
  const messageText = e.MessageText ?? '';
  const match = messageText.match(regex);

  const logId = String(match?.[2] ?? '').trim();
  const [, next] = useEvent();
  let response;

  try {
    response = await runRobotBusiness(
      e,
      'battle.log',
      { logId },
      data => parseRobotBattleLog(data, logId),
      next,
      async reply => {
        await message.send(FormatGui({ isPrivate, bid, title: reply.title, content: Format.createMarkdown().addText(reply.text) }));
      }
    );
  } catch (error) {
    const text = error instanceof Error ? `查看战斗过程失败：${error.message}` : '查看战斗过程失败';

    void message.send(FormatGui({ isPrivate, bid, title: '', content: Format.createMarkdown().addText(text) }));

    return;
  }
  if (response.handled) {
    return;
  }
  if (!response.data.text && response.data.memoryShare) {
    void message.send(buildBattleBubble({ isPrivate, bid, title: '战斗回忆', sections: [{ lines: ['此记录可在战斗回忆中查看。'] }] }, [{ id: logId }]));

    return;
  }
  void message.send(
    buildBattleBubble(
      {
        isPrivate,
        bid,
        title: '战斗过程',
        sections: [{ lines: response.data.text ? response.data.text.split('\n') : [''] }]
      },
      [{ id: logId }]
    )
  );
});
