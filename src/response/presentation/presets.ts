import { rewardLine } from './format';
import { buildBubble, type BubbleInput, type GuiNav } from './bubble';
import type { BubbleAction, BubbleSection } from './sections';
import type { BubbleStatus } from './tokens';
import type { GuiFooter } from '@src/utils/messageHelper';

type Common = Pick<BubbleInput, 'isPrivate' | 'bid' | 'mention' | 'bar'> & { title: string };

/** 列表页：每个条目一个引用块，页面级分页与页脚由调用方给出。 */
export const listBubble = (input: Common & { items: BubbleSection[]; header?: BubbleAction[]; nav?: GuiNav; footer?: GuiFooter }) => {
  return buildBubble({ ...input, sections: input.items });
};

/** 详情页：按分组拆引用块，页面级操作放页脚。 */
export const detailBubble = (input: Common & { groups: BubbleSection[]; header?: BubbleAction[]; footer?: GuiFooter; image?: BubbleInput['image'] }) => {
  return buildBubble({ ...input, sections: input.groups });
};

/** 确认页：保留旧有代价样式，也支持用 risks 分开显示消耗与风险。 */
export const confirmBubble = (
  input: Common & {
    target: string[];
    changes?: string[];
    costs?: string[];
    risks?: string[];
    actions: BubbleAction[];
    actionsInFooter?: boolean;
    back: BubbleAction;
  }
) => {
  const sections: BubbleSection[] = [
    { title: '目标', lines: [...input.target, ...(input.changes ?? [])] },
    {
      title: input.risks === undefined ? '代价' : '确认',
      lines: input.risks === undefined
        ? (input.costs?.length ? input.costs : ['确认后立即结算，不可撤销']).map(line => `⚠️ ${line}`)
        : [...(input.costs ?? []), ...input.risks.map(line => `⚠️ ${line}`)],
      actions: input.actionsInFooter ? undefined : input.actions
    }
  ];

  const footer = input.actionsInFooter ? [...input.actions, input.back] : [input.back];

  return buildBubble({
    isPrivate: input.isPrivate, bid: input.bid, mention: input.mention, title: input.title, sections, footer, bar: input.bar
  });
};

/** 结果页：状态徽章放标题，所得统一 `🎁 获得：` 行。 */
export const resultBubble = (
  input: Common & {
    status: BubbleStatus;
    lines: string[];
    rewards?: string[];
    actions?: BubbleAction[];
    footer?: GuiFooter;
  }
) => {
  const lines = [...input.lines, ...(input.rewards && input.rewards.length > 0 ? [rewardLine(input.rewards)] : [])];

  return buildBubble({
    isPrivate: input.isPrivate,
    bid: input.bid,
    mention: input.mention,
    title: input.title,
    status: input.status,
    sections: [{ lines, actions: input.actions }],
    footer: input.footer,
    bar: input.bar
  });
};

/** 错误/拒绝：徽章 ❌，一行原因，能安全重试时才给重试按钮。 */
export const errorBubble = (input: Common & { reason: string; actions?: BubbleAction[]; footer?: GuiFooter }) => buildBubble({
    isPrivate: input.isPrivate,
    bid: input.bid,
    mention: input.mention,
    title: input.title,
    status: 'fail',
    sections: [{ lines: [input.reason], actions: input.actions }],
    footer: input.footer,
    bar: input.bar
  });

/** 主动通知：正文原样，来源按钮 + 我的通知；不挂全局键盘。 */
export const noticeBubble = (input: Common & { heading?: string; lines: string[]; actions?: BubbleAction[] }) => buildBubble({
    isPrivate: input.isPrivate,
    bid: input.bid,
    mention: input.mention,
    title: input.title,
    // 通知的操作固定单独一行：正文末尾补一个空行，再挂按钮。
    sections: [{
      title: input.heading,
      lines: input.actions && input.actions.length > 0 && input.lines.length > 0 ? [...input.lines, ''] : input.lines,
      actions: input.actions
    }],
    bar: false
  });
