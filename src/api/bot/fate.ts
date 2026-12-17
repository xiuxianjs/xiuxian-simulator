import type { RobotMiddlewareReply } from './middleware-entry';

export type FatePanel = { pending: boolean; line: string };

const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

export function parseFatePanel(value: unknown): FatePanel | undefined {
  if (value === undefined) {
    return;
  }
  if (!record(value) || typeof value.pending !== 'boolean' || typeof value.line !== 'string') {
    throw new Error('改命状态不完整');
  }

  return { pending: value.pending, line: value.line };
}

const buttons = (v: unknown) => Array.isArray(v) && v.every(b => record(b) && typeof b.label === 'string' && typeof b.command === 'string' && [...b.command].length <= 80);

export function parseFateReply(v: unknown): RobotMiddlewareReply {
  if (
    !record(v) ||
    typeof v.title !== 'string' ||
    typeof v.heading !== 'string' ||
    typeof v.text !== 'string' ||
    !buttons(v.buttons) ||
    !Array.isArray(v.advice) ||
    v.advice.length ||
    (v.blocks !== undefined &&
      (!Array.isArray(v.blocks) ||
        !v.blocks.every(b => record(b) && typeof b.text === 'string' && b.quoted === true && (b.inlineButtons === undefined || buttons(b.inlineButtons)))))
  ) {
    throw new Error('改命回执不完整');
  }

  return v as RobotMiddlewareReply;
}
