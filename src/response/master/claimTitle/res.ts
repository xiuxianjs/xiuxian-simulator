import type { RobotMiddlewareReply } from '@src/api/bot/middleware-entry';
import { adviceRenderer } from '@src/response/feedbackRenderer';
import { appendMiddlewareAdvice } from '@src/response/middlewareReply';
import { masterRecoveryTips } from '@src/response/masterRecovery';
import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseMasterClaimTitle } from '@src/api/bot/master-actions';
import { BackendAPIError } from '@src/api/bot/client';
import { selects } from '@src/response/config';
import { FormatGui } from '@src/utils/messageHelper';
import { Format, onResponse, useEvent } from 'alemonjs';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const send = async (
    text: string,
    advice: RobotMiddlewareReply['advice'] = masterRecoveryTips('master.title-claim', text),
    buttons: RobotMiddlewareReply['buttons'] = []
  ) => {
    const status = /已移至/.test(text)
      ? '通过师门成就领取'
      : /已持有|已拥有/.test(text)
        ? '已拥有'
        : /累计出师|未达到领取/.test(text)
          ? '未达条件'
          : /操作繁忙|领取失败|暂时不可用|待核对|超时/.test(text)
            ? '结果待核对'
            : /称号已发放/.test(text)
              ? '领取成功'
              : '领取未完成';
    const content = Format.createMarkdown()
      .addBold('状态：' + status)
      .addNewline()
      .addText(text);

    if (status === '通过师门成就领取') {
      content.addNewline().addText('查看累计出师进度与领取状态，领取后可在我的称号中佩戴。');
    }

    appendMiddlewareAdvice(content, advice);
    await message.send(
      FormatGui({
        isPrivate: e.isPrivate ?? false,
        bid: e.UserId,
        title: '领取师门称号',
        content,
        footer: [
          [
            { label: '师门成就', command: '/成就 师门' },
            { label: '我的称号', command: '/我的称号' },
            ...buttons.filter(b => !['/我的师门', '/我的称号', '/成就 师门'].includes(b.command))
          ],
          [{ label: '返回师门', command: '/我的师门' }]
        ]
      })
    );
  };

  try {
    const result = await runRobotBusiness(
      e,
      'master.title-claim',
      {},
      parseMasterClaimTitle,
      next,
      adviceRenderer(reply => send(reply.text, reply.advice, reply.buttons))
    );

    if (result.handled) {
      return;
    }
    await send(`「${result.data.title}」称号已发放至你的称号列表，可前往我的称号进行佩戴。`);
  } catch (error) {
    await send(error instanceof BackendAPIError && error.code === 'IDEMPOTENCY_IN_PROGRESS' ? '操作繁忙，请稍后再试。' : '领取失败，请稍后再试。');
  }
});
