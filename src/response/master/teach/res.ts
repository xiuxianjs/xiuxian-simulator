import { footer, trainingFeedback } from '../trainingView';
import { appendMiddlewareAdvice } from '@src/response/middlewareReply';
import { masterRecoveryTips } from '@src/response/masterRecovery';
import { useMessage } from '@src/utils/useMessage';
import { parseTeachMasterCommand, masterMentionBid } from '@src/utils/masterCommand';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseMasterTargetAction } from '@src/api/bot/master-actions';
import { selects } from '@src/response/config';
import { FormatGui } from '@src/utils/messageHelper';
import { Format, onResponse, useMention, useEvent } from 'alemonjs';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const [mention] = useMention();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;
  const parsed = parseTeachMasterCommand(e.MessageText || '');
  const targetBid = await masterMentionBid(mention);
  let data: ReturnType<typeof parseMasterTargetAction>;

  try {
    const loaded = await runRobotBusiness(
      e,
      'master.teach',
      { targetArg: parsed ?? '', ...(targetBid ? { targetBid } : {}) },
      value => parseMasterTargetAction(value, '传功'),
      next,
      trainingFeedback(e, '传功')
    );

    if (loaded.handled) {
      return;
    }
    data = loaded.data;
  } catch {
    void message.send(
      FormatGui({ isPrivate, bid, title: '传功', content: Format.createMarkdown().addText('状态：结果待核对，查看今日次数和原回执。'), footer })
    );

    return;
  }
  if (data.outcome === 'usage') {
    const md = Format.createMarkdown();

    md.addText('满足出师条件后，培养收益关闭。').addNewline();
    md.addText('使用方法：传功 <徒弟UID|@目标>');
    appendMiddlewareAdvice(md, masterRecoveryTips('master.teach', '使用方法：传功'));

    void message.send(FormatGui({ isPrivate, bid, title: '【传功】', content: md, footer }));

    return;
  }
  const md = Format.createMarkdown();

  if (data.message.includes('\n')) {
    data.message
      .split('\n')
      .filter(Boolean)
      .forEach(line => md.addText(line).addNewline());
  } else {
    md.addText(data.message);
  }

  void message.send(FormatGui({ isPrivate, bid, title: '传功', content: md, footer }));
});
