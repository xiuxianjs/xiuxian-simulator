import { commandText } from '@src/utils/commandPrefix';
import { markdownButtonLabel } from '@src/utils/buttonLabel';
import { addOptions } from '@src/utils/messageHelper';
import { Format, type FormatMarkDown } from 'alemonjs';
import { STATUS_SYMBOL, type BubbleStatus } from './tokens';

export type BubbleAction = {
  label: string;
  command: string;
  autoEnter?: boolean;
};

export type BubbleSection = {
  /** 正文段落，无引用块边线。 */
  plain?: boolean;
  /** 独立段落前留空行。 */
  paragraph?: boolean;
  /** 对象行：一个引用块只描述一个对象。 */
  title?: string;
  /** 对象编号：跟在加粗名称后、不加粗，如 `#301`。 */
  id?: string | number;
  /** 对象标记：锁定/上架/礼盒等，跟在编号后。 */
  suffix?: string;
  status?: BubbleStatus;
  lines: (string | { bold: string })[];
  /** 按事实行索引放置同行操作。 */
  lineActions?: BubbleAction[][];
  /** 单个行内操作紧接事实文本。 */
  tightLineAction?: boolean;
  /** 对象级操作，跟随所属对象留在同一引用块内。 */
  actions?: BubbleAction[];
  /** 导航列表的按钮从行首开始，说明紧随其后。 */
  actionsFirst?: boolean;
};

/**
 * 引用块：一个对象/一个分组。
 * 顺序固定为「对象行（加粗）→ #编号 → 状态符号 → 对象标记 → 事实行 → 行内按钮」。
 */
export const section = (input: BubbleSection): FormatMarkDown => {
  const md = Format.createMarkdown();
  const status = input.status ?? 'none';
  const symbol = status === 'none' ? '' : STATUS_SYMBOL[status];
  const { lines } = input;

  if (input.title) {
    md.addBold(input.title);
    if (input.id !== undefined && input.id !== '') {
      md.addText(` #${input.id}`);
    }
    if (symbol) {
      md.addText(` ${symbol}`);
    }
    if (input.suffix) {
      md.addText(` ${input.suffix}`);
    }
    if (lines.length > 0) {
      md.addNewline();
    }
  } else if (symbol && lines.length === 0) {
    md.addText(symbol);
  }

  if (input.actionsFirst && input.actions?.length) {
    for (const { label, command, autoEnter } of input.actions) {
      md.addButton(markdownButtonLabel(label), { data: commandText(command), ...(autoEnter === undefined ? {} : { autoEnter }) });
    }
    if (lines.length) {
      md.addText('——');
    }
  }

  lines.forEach((line, index) => {
    if (index > 0) {
      md.addNewline();
    }
    // 无标题时状态符号与首行同行。
    const prefix = index === 0 && !input.title && symbol ? `${symbol} ` : '';

    if (typeof line === 'string') {
      md.addText(prefix + line);
    } else {
      if (prefix) {
        md.addText(prefix);
      }
      md.addBold(line.bold);
    }
    const actions = input.lineActions?.[index];

    if (input.tightLineAction && actions?.length === 1) {
      const { label, command, autoEnter } = actions[0];

      md.addButton(markdownButtonLabel(label), { data: commandText(command), ...(autoEnter === undefined ? {} : { autoEnter }) });
    } else if (actions?.length) {
      addOptions(md, actions, undefined, false);
    }
  });

  if (!input.actionsFirst && input.actions && input.actions.length > 0) {
    md.addNewline();
    addOptions(md, input.actions);
  }

  return md;
};
