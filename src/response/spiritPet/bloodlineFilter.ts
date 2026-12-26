import { bubbleIssues, buildBubble, type BubbleInput } from '@src/response/presentation';
import { bloodlines } from './statPresentation';

function bloodlineSection(base: string, grade: string, state = '') {
  const choices = bloodlines.map(name => ({
    label: name || '不限',
    command: name ? `${base} ${name}` : base
  }));

  return {
    lines: [`筛选：${state ? `${state} · ` : ''}${grade ? `${grade}血脉` : '全部血脉'}`],
    lineActions: [choices.slice(0, 3)],
    actions: choices.slice(3)
  };
}

export function bloodlineArguments(grade: string) {
  return grade ? { bloodline: bloodlines.indexOf(grade) } : {};
}

type FilterOptions = { base: string; grade: string; state?: string; page: number; menu?: boolean };

export function bloodlineList(input: BubbleInput, { base, grade, state, page, menu }: FilterOptions) {
  const filter = bloodlineSection(base, grade, state);
  const back = `${base}${grade ? ` ${grade}` : ''} ${page}`;

  if (menu) {
    return buildBubble({
      ...input,
      title: `${input.title} · 血脉筛选`,
      sections: [filter],
      nav: undefined,
      footer: [{ label: '返回列表', command: back }]
    });
  }

  const full = { ...input, sections: [filter, ...input.sections] };
  const overBudget = (bubble: BubbleInput) => bubbleIssues(bubble).some(issue => issue.code === 'TOO_MANY_BUTTONS');

  if (!overBudget(full)) {
    return buildBubble(full);
  }

  // 满页时保留每只灵宠的操作。状态按钮也可在筛选页切换。
  const compact = {
    ...input,
    sections: [{
      lines: filter.lines,
      actions: [{ label: '血脉筛选', command: `${back} 筛选` }]
    }, ...input.sections]
  };

  if (overBudget(compact) && compact.header?.length) {
    compact.header = [];
    compact.sections[0].actions = [{ label: '状态与血脉筛选', command: `${back} 筛选` }];
  }

  return buildBubble(compact);
}
