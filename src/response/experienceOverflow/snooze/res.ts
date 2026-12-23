import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { selects } from '@src/response/config';
import { onResponse, useEvent } from 'alemonjs';
import { resultBubble } from '@src/response/presentation';

type SnoozeResult = {
  snoozed: boolean;
  until?: string;
  message?: string;
};

function parseResult(value: unknown): SnoozeResult {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('修为溢出提醒设置响应不完整');
  }
  const data = value as Record<string, unknown>;

  if (typeof data.snoozed !== 'boolean') {
    throw new Error('修为溢出提醒设置响应不完整');
  }

  return {
    snoozed: data.snoozed,
    ...(typeof data.until === 'string' ? { until: data.until } : {}),
    ...(typeof data.message === 'string' ? { message: data.message } : {})
  };
}

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;
  const [, parentNext] = useEvent();

  try {
    const response = await runRobotBusiness(e, 'experience.overflow-snooze', {}, parseResult, parentNext);

    if (response.handled) {
      return;
    }
    if (!response.data.snoozed) {
      throw new Error(response.data.message ?? '今日提醒未关闭');
    }

    await message.send(
      resultBubble({
        isPrivate,
        bid,
        title: '修为溢出提醒',
        status: 'done',
        lines: [
          response.data.message ?? '今日修为溢出将不再提醒，明日自动恢复。',
          ...(response.data.until ? [`恢复时间：${response.data.until}`] : [])
        ],
        footer: [{ label: '返回', command: '/我' }]
      })
    );
  } catch {
    await message.send(
      resultBubble({
        isPrivate,
        bid,
        title: '修为溢出提醒',
        status: 'warn',
        lines: ['状态：暂时无法关闭今日提醒，请稍后再试。'],
        footer: [{ label: '返回', command: '/我' }]
      })
    );
  }
});
