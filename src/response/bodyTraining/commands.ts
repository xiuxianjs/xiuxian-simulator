import type { TrainingAction } from './model';

export type Pane = '我的炼体' | '身况' | '开始' | '药力' | '关材' | '预设' | '淬身谱' | '回执';
export type Command =
  | { kind: 'view'; pane: Pane; page: number }
  | { kind: 'history'; before: number; page: number; id?: number }
  | { kind: 'preview' | 'action'; input: TrainingAction }
  | { kind: 'convert'; item: { itemId: number; quantity: number } }
  | { kind: 'confirm'; confirmationRef: string }
  | { kind: 'invalid'; message: string };

export const validRef = (s: string) => /^r1_[a-z0-9]{1,13}_bt_[a-z0-9]{1,13}_[a-f0-9]{24}$/.test(s);
const panes: Pane[] = ['身况', '开始', '药力', '关材', '预设', '淬身谱', '回执'];
const integer = (s: string | undefined, min = 1) => /^\d+$/.test(s ?? '') && Number.isSafeInteger(Number(s)) && Number(s) >= min;
const invalid = (message: string): Command => ({ kind: 'invalid', message });

export function parseTrainingCommand(text: string): Command {
  if (/^\s*[/#＃!！]?(?:我的炼体|炼体|百脉淬身)\s*$/u.test(text)) { return { kind: 'view', pane: '我的炼体', page: 1 }; }
  const raw = text.replace(/^\s*[/#＃!！]?百脉淬身(?=\s|$)/u, '').trim();
  const [verb, ...args] = raw.split(/\s+/);

  if (!verb) { return { kind: 'view', pane: '身况', page: 1 }; }
  if (verb === '账本' && args.length <= 2 && args.every((s, i) => integer(s, i === 0 ? 0 : 1))) {
    return { kind: 'history', before: Number(args[0] ?? 0), page: Number(args[1] ?? 1) };
  }
  if (verb === '账单' && args.length === 3 && args.every((s, i) => integer(s, i === 0 ? 0 : 1))) {
    return { kind: 'history', before: Number(args[0]), page: Number(args[1]), id: Number(args[2]) };
  }
  if ((verb === '开始' || verb === '开炉') && args.length === 2 && integer(args[0]) && ['1', '2', '4', '8', '16'].includes(args[1])) {
    return { kind: 'preview', input: { action: 'start', stageId: Number(args[0]), multiplier: Number(args[1]) } };
  }
  const pane = (verb === '炉况' ? '身况' : verb === '开炉档位' ? '开始' : verb) as Pane;

  if (panes.includes(pane) && (!args.length || (args.length === 1 && integer(args[0])))) {
    return { kind: 'view', pane, page: Number(args[0] ?? 1) };
  }
  if (verb === '确认' && args.length === 1 && validRef(args[0])) { return { kind: 'confirm', confirmationRef: args[0] }; }
  if (verb === '突破' && args.length === 1 && integer(args[0])) { return { kind: 'preview', input: { action: 'breakthrough', stageId: Number(args[0]) } }; }
  if (verb === '转化' && args.length === 2 && args.every(s => integer(s))) {
    return { kind: 'convert', item: { itemId: Number(args[0]), quantity: Number(args[1]) } };
  }
  if ((verb === '转化' || verb === '留药') && args.length >= 2 && args.length % 2 === 0) {
    const items: NonNullable<TrainingAction['items']> = [];

    for (let i = 0; i < args.length; i += 2) {
      if (!integer(args[i]) || !integer(args[i + 1], verb === '留药' ? 0 : 1) || items.some(item => item.itemId === Number(args[i]))) {
        return invalid('请填写不同的物品编号及整数数量。');
      }
      items.push({ itemId: Number(args[i]), quantity: Number(args[i + 1]) });
    }

    return { kind: 'preview', input: { action: verb === '转化' ? 'convert' : 'reserve', items } };
  }
  if (verb === '应兆' && args.length === 2 && integer(args[0]) && ['左', '右'].includes(args[1])) {
    return { kind: 'action', input: { action: 'choose', sessionId: Number(args[0]), choice: args[1] === '右' ? 1 : 0 } };
  }
  if (verb === '定招' && args.length === 1 && /^[左右]{6}$/.test(args[0])) {
    return { kind: 'action', input: { action: 'preset', presets: Array.from(args[0], side => (side === '右' ? 1 : 0)) } };
  }
  if (verb === '补读' && args.length === 3 && integer(args[0], 0) && integer(args[1]) && /^[01]$/.test(args[2])) {
    return { kind: 'action', input: { action: 'read', realm: Number(args[0]), omenId: Number(args[1]), outcome: Number(args[2]) } };
  }

  return invalid('请从身况选择操作。转化可连续填写多个「物品编号 数量」，定招填写六个左或右。');
}
