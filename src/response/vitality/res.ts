import { onResponse, useEvent, type Next } from 'alemonjs';
import type { GameEvent } from '@src/types/event';
import type { RobotMiddlewareReply } from '@src/api/bot/middleware-entry';
import { selects } from '@src/response/config';
import { sendMiddlewareReply } from '@src/response/middlewareReply';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { internalCommandText } from '@src/utils/commandPrefix';
import { companionActivityView } from '@src/response/companion/activityView';

const modes: Readonly<Record<string, string>> = {
  '': 'home',
  调息: 'regulate',
  勾栏: 'visit',
  听曲: 'listen',
  双修: 'dual',
  记录: 'history'
};

const back = { label: '返回怡红院', command: '/怡红院' };
const record = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

function parseReply(value: unknown): RobotMiddlewareReply {
  if (
    !record(value) ||
    typeof value.title !== 'string' ||
    typeof value.heading !== 'string' ||
    typeof value.text !== 'string' ||
    !Array.isArray(value.advice) ||
    value.advice.length !== 0 ||
    !Array.isArray(value.buttons) ||
    !value.buttons.every(
      button => record(button) && typeof button.label === 'string' && typeof button.command === 'string' && [...button.command].length <= 80
    ) ||
    (value.blocks !== undefined &&
      (!Array.isArray(value.blocks) || !value.blocks.every(block => record(block) && typeof block.text === 'string' && block.quoted === true)))
  ) {
    throw new Error('怡红院响应不完整');
  }

  return value as RobotMiddlewareReply;
}

export default onResponse(selects, async e => {
  const [, next] = useEvent();
  const command = internalCommandText(e.MessageText ?? '').trim();
  const match = /^\/?怡红院(?:\s+(.*))?$/u.exec(command);

  if (!match) {
    next();

    return;
  }
  const tail = (match[1] ?? '').trim();
  const confirmation = /^(确认|残谱)\s+(r1_[a-z0-9]+_cv_[a-z0-9]+_[0-9a-f]{24})$/u.exec(tail);
  const args = confirmation
    ? { mode: confirmation[1] === '确认' ? 'confirm' : 'verse', reference: confirmation[2] }
    : { mode: Object.hasOwn(modes, tail) ? modes[tail] : undefined };

  if (!args.mode) {
    await sendMiddlewareReply(e, { title: '怡红院', heading: '', text: '请选择调息、勾栏或听曲。', buttons: [back], advice: [] });

    return;
  }
  await showVitality(e, args, next);
});

export async function showVitality(e: GameEvent, args: Record<string, unknown>, next: Next, dual = false) {
  if (!dual) {
    const result = await runRobotBusiness(e, 'vitality.command', args, parseReply, next);

    if (!result.handled) {
      await sendMiddlewareReply(e, result.data, 'footer');
    }

    return;
  }
  const view = companionActivityView(e, '道侣 · 双修', true);

  try {
    const result = await runRobotBusiness(e, 'vitality.command', args, parseReply, next, view.render, undefined, view.handleError);

    if (!result.handled) {
      await view.renderDual(result.data);
    }
  } catch {
    await view.pending();
  }
}
