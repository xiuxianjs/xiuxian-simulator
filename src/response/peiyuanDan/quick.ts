import { onResponse, useEvent } from 'alemonjs';
import type { RobotMiddlewareReply } from '@src/api/bot/middleware-entry';
import { selects } from '@src/response/config';
import { sendMiddlewareReply } from '@src/response/middlewareReply';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { internalCommandText } from '@src/utils/commandPrefix';

const record = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);

function parseQuickReply(value: unknown): RobotMiddlewareReply {
  if (
    !record(value) ||
    typeof value.title !== 'string' ||
    typeof value.heading !== 'string' ||
    typeof value.text !== 'string' ||
    !Array.isArray(value.advice) ||
    value.advice.length !== 0 ||
    !Array.isArray(value.buttons) ||
    !value.buttons.every(button => record(button) && typeof button.label === 'string' && typeof button.command === 'string' && [...button.command].length <= 80)
  ) {
    throw new Error('培元丹汇总响应不完整');
  }

  return value as RobotMiddlewareReply;
}

export default onResponse(selects, async event => {
  const [, next] = useEvent();
  const command = internalCommandText(event.MessageText ?? '').trim();
  const match = /^\/?一键服用(?:\s+(.*))?$/u.exec(command);

  if (!match) {
    next();

    return;
  }

  const tail = match[1] ?? '';
  const decision = /^(确认|取消)\s+(r1_[a-z0-9]+_p_[a-z0-9]+_[0-9a-f]{24})$/u.exec(tail);
  const preview = /^(?:培元丹|陪元丹)(?:\s+([0-9]+))?$/u.exec(tail);
  const args = decision
    ? { mode: decision[1] === '确认' ? 'confirm' : 'cancel', reference: decision[2] }
    : preview && { mode: 'preview', ...(preview[1] ? { quantity: preview[1] } : {}) };

  if (!args) {
    await sendMiddlewareReply(
      event,
      {
        title: '培元丹',
        heading: '',
        text: '用法：/一键服用 培元丹 [正整数颗数]',
        buttons: [{ label: '返回属性面板', command: '/属性面板' }],
        advice: []
      },
      'footer'
    );

    return;
  }

  const result = await runRobotBusiness(event, 'peiyuan.quick', args, parseQuickReply, next);

  if (!result.handled) {
    if (args.mode === 'preview') {
      await sendMiddlewareReply(event, { ...result.data, text: result.data.text + '\n请点击下方「确认」应用本次效果。' }, 'keyboard');
    } else {
      await sendMiddlewareReply(event, result.data, 'footer');
    }
  }
});
