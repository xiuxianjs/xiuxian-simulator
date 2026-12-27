import { parseGuildWorkflow } from '@src/api/bot/guild-workflow';
import { selects } from '@src/response/config';
import { runStory, back, records, home } from './view';
import { useMessage } from '@src/utils/useMessage';
import { FormatGui } from '@src/utils/messageHelper';
import { Format, onResponse, useEvent } from 'alemonjs';
import { appendMiddlewareAdvice } from '@src/response/middlewareReply';
import { stageLabels } from './stageLabels';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;
  const [, next] = useEvent();
  const text = (e.MessageText ?? '').trim();

  if (!/^[!！/#＃]?领取宗门主线奖励(?:\s|$)/u.test(text)) {
    return next();
  }
  const match = text.match(/^[!！/#＃]?领取宗门主线奖励(?:\s+(?:([1-4])|第([1-9][0-9]?)关))?$/u);
  const stageIndex = match?.[2] ? Number(match[2]) : match?.[1] ? Number(match[1]) : null;
  const byStage = !match?.[1];

  if (!match) {
    await message.send(
      FormatGui({
        isPrivate,
        bid,
        title: '宗门主线 · 奖励',
        footer: [records, back, home],
        content: Format.createMarkdown().addText('发送「/领取宗门主线奖励」一键领取，或发送「/领取宗门主线奖励 第1关」领取指定关卡。可领取的关卡见奖励明细。')
      })
    );

    return;
  }

  return runStory(
    e,
    'guild.storyline-claim',
    { stageIndex, ...(byStage && { byStage }) },
    (value, uid) => parseGuildWorkflow({ action: 'storyline_claim', ...(stageIndex ? { stageIndex } : {}), byStage }, uid, value),
    data => {
      if (data.partial) {
        const md = Format.createMarkdown()
          .addBold('状态：部分领取')
          .addNewline()
          .addText(`已领取第${stageLabels(data.claimedStages!)}关奖励，获得灵晶${data.spiritCrystal}`)
          .addNewline()
          .addText(`第${data.failedStage}关领取中断：${data.failureReason}`);

        appendMiddlewareAdvice(md, [
          { command: '/宗门主线', description: '已列出的奖励已经到账，后续中断不代表整批回滚；先核对剩余奖励和当前条件，不重复领取已到账关卡' }
        ]);

        return { title: '宗门主线 · 奖励', content: md, footer: [records, home] };
      }
      const claimed = data.claimedStages ?? (byStage && stageIndex ? [data.stageIndex] : undefined);

      const line = claimed?.length ? `已领取第${stageLabels(claimed)}关奖励，获得灵晶${data.spiritCrystal}` : `奖励领取成功，获得灵晶${data.spiritCrystal}`;

      return { title: '宗门主线 · 奖励', sections: [{ lines: ['状态：领取成功', line] }], footer: [records, back, home] };
    }
  );
});
