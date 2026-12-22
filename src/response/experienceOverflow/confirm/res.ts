import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { selects } from '@src/response/config';
import { onResponse, useEvent } from 'alemonjs';
import { errorBubble, resultBubble } from '@src/response/presentation';

type OverflowConfirmResult = {
  operation: string;
  title: string;
  lines: string[];
  backLabel?: string;
  backCommand?: string;
};

function parseResult(value: unknown): OverflowConfirmResult {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('修为溢出确认响应不完整');
  }
  const data = value as Record<string, unknown>;

  if (
    typeof data.operation !== 'string' ||
    typeof data.title !== 'string' ||
    !Array.isArray(data.lines) ||
    !data.lines.every(line => typeof line === 'string')
  ) {
    throw new Error('修为溢出确认响应不完整');
  }

  return {
    operation: data.operation,
    title: data.title,
    lines: data.lines,
    ...(typeof data.backLabel === 'string' ? { backLabel: data.backLabel } : {}),
    ...(typeof data.backCommand === 'string' ? { backCommand: data.backCommand } : {})
  };
}

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;
  const [, parentNext] = useEvent();
  const text = (e.MessageText || '').trim().replace(/^[/#＃!！]+\s*/, '');
  const match = text.match(/^确认修为溢出\s+(r1_[^\s]+)(?:\s+(安全))?\s*$/);

  if (!match) {
    await message.send(
      errorBubble({
        isPrivate,
        bid,
        title: '修为溢出确认 · 无法确认',
        reason: '状态：确认指令不完整。请从修为溢出提醒气泡中重新选择。',
        actions: [],
        footer: [{ label: '返回', command: '/我' }]
      })
    );

    return;
  }

  try {
    const response = await runRobotBusiness(e, 'experience.overflow-confirm', { reference: match[1], safe: Boolean(match[2]) }, parseResult, parentNext);

    if (response.handled) {
      return;
    }
    const data = response.data;

    await message.send(
      resultBubble({
        isPrivate,
        bid,
        title: data.title,
        status: 'done',
        lines: data.lines,
        footer: [{ label: data.backLabel ?? '返回', command: data.backCommand ?? '/我' }]
      })
    );
  } catch {
    await message.send(
      errorBubble({
        isPrivate,
        bid,
        title: '修为溢出确认 · 结果待核对',
        reason: '状态：暂未确认本次操作结果。请返回原玩法页面核对，不要重复点击确认。',
        actions: [],
        footer: [{ label: '返回', command: '/我' }]
      })
    );
  }
});
