import { selects } from '@src/response/config';
import { resultBubble } from '@src/response/presentation';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { useMessage } from '@src/utils/useMessage';
import { logger, onResponse, useEvent } from 'alemonjs';

function parseReadCount(data: unknown): number {
  const count = (data as { count?: unknown } | null)?.count;

  if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0) {
    throw new Error('通知已读回执无效');
  }

  return count;
}

export default onResponse(selects, async e => {
  const [, next] = useEvent();

  if (!/^[!！/#＃]?一键通知已读$/u.test((e.MessageText ?? '').trim())) {
    return next();
  }

  const [message] = useMessage();
  const bubble = {
    isPrivate: isPrivateEvent(e),
    bid: e.UserId,
    title: '一键通知已读',
    bar: false as const,
    footer: [
      [{ label: '通知设置', command: '/通知设置' }],
      [
        { label: '返回通知列表', command: '/我的通知' },
        { label: '返回资料', command: '/我的资料' }
      ]
    ]
  };
  const pending = () => message.send(
      resultBubble({
        ...bubble,
        status: 'warn',
        lines: ['状态：已读结果待核对。', '本次已读：数量待确认。', '说明：请返回通知列表核对，历史记录仍保留。']
      })
    );

  let result;

  try {
    result = await runRobotBusiness(e, 'notifications.mark-all-read', {}, parseReadCount, next, async () => {
      await pending();
    });
  } catch (error) {
    logger.error('批量标记通知已读失败', error);
    await pending();

    return;
  }
  if (result.handled) {
    return;
  }
  await message.send(
    resultBubble({
      ...bubble,
      status: result.data > 0 ? 'done' : 'skip',
      lines: [
        result.data > 0 ? '状态：已读成功。' : '状态：暂无未读通知。',
        `本次已读：${result.data} 条`,
        '说明：历史记录仍保留，可继续查阅。邮件附件仍需自行领取。'
      ]
    })
  );
});
