import { routine, partOfRoutine } from './routine';
import type { TaskPanelView } from '@src/api/schemas/task-panel-view';
import { buildBubble, type BubbleAction, type BubbleSection } from '@src/response/presentation';

export const errands = { label: '今日待办', command: '/任务面板 待办' };
const category = { label: '返回任务面板', command: '/任务面板' };

export const receiptFooter = [[{ ...errands, label: '查看待办' }], [category]];

// Leave room for refresh, categories, home and (on longer lists) both page arrows.
function paginate(rows: Row[]) {
  if (rows.reduce((sum, row) => sum + row.actions.length, 0) <= 7) {
    return [rows];
  }
  const pages: Row[][] = [[]];
  let used = 0;

  for (const row of rows) {
    if (used && used + row.actions.length > 5) {
      pages.push([]);
      used = 0;
    }
    pages[pages.length - 1].push(row);
    used += row.actions.length;
  }

  return pages;
}

type Row = { lines: string[]; actions: BubbleAction[]; priority: number };

// 只合并服务端已给出的相同指令。付费、选择、授权代办和个人操作不互相替代。
export function errandsBubble(
  view: TaskPanelView,
  page: number,
  frame: { isPrivate: boolean; bid: string },
  receipt?: { sections: BubbleSection[]; status: string },
  miningBlocked = false
) {
  const rows: Row[] = [];
  const daily = new Set<string>();
  let reserveDaily = false;
  const commands = new Map<string, Row>();
  const issues = new Set<string>();
  const progress = new Set<string>();
  const totals: string[] = [];
  const unavailable = new Set<string>();

  for (const tab of view.tabs) {
    if (!tab.visible || tab.tabKey === 'auto') {
      continue;
    }
    for (const item of tab.items) {
      if (!item.visible || item.status === 'COMPLETED') {
        continue;
      }
      if (item.status === 'ERROR') {
        issues.add(item.label);

        continue;
      }
      const line = `${item.label} · ${item.statusText}`;

      if (item.status === 'UNAVAILABLE') {
        unavailable.add(line);
        continue;
      }
      // The actionable rows below already link to each task. Keep the two totals as text.
      if (tab.tabKey === 'activity' && item.status === 'IN_PROGRESS' && ['/日常活跃', '/周常活跃'].includes(item.command ?? '')) {
        totals.push(line);
        continue;
      }
      if (!item.command) {
        if (item.status === 'ACTIONABLE' || item.status === 'IN_PROGRESS') {
          progress.add(line);
        }
        continue;
      }
      if (partOfRoutine(item.command)) {
        reserveDaily = true;
        if (!(miningBlocked && tab.tabKey === 'guild' && item.label === '宗门采矿')) {
          daily.add(line);
        }
        continue;
      }
      const shortcut = item.command.startsWith('/一键领取') || item.command === '/领取宗门俸禄' || item.actionLabel === '领取';
      const priority = item.status === 'IN_PROGRESS' ? 3 : shortcut ? 0 : tab.tabKey === 'activity' || tab.tabKey === 'guild' ? 1 : 2;
      const previous = commands.get(item.command);

      if (previous) {
        if (!previous.lines.includes(line)) {
          previous.lines.push(line);
        }
        previous.priority = Math.min(previous.priority, priority);
        previous.actions.push(...(item.options ?? []));
        continue;
      }
      const row: Row = {
        lines: [line],
        actions: [{ label: item.actionLabel ?? item.label, command: item.command }, ...(item.options ?? [])],
        priority
      };

      commands.set(item.command, row);
      rows.push(row);
    }
  }
  const shortcuts = rows.filter(row => row.priority === 0).length;
  const choices = rows.filter(row => row.priority === 1 || row.priority === 2).length;
  const inProgress = rows.length - shortcuts - choices + progress.size;
  const warnings = issues.size ? [`未查到：${[...issues].join('、')}，请刷新核对`] : [];

  if (receipt) {
    const counts = [shortcuts && `快捷办理 ${shortcuts} 项`, choices && `自选 ${choices} 项`, inProgress && `进行中 ${inProgress} 项`].filter(Boolean);
    const lines = [
      ...(issues.size > 3 ? [`${issues.size} 项待办未查到，请打开今日待办核对`] : warnings),
      ...(daily.size ? ['仍待核对：' + (daily.size > 3 ? `${daily.size} 项日常` : [...daily].join('、'))] : []),
      ...(counts.length ? ['剩余待办 · ' + counts.join(' · ')] : []),
      ...(!counts.length && !daily.size && !issues.size && totals.length ? totals : [])
    ];

    let status = receipt.status;

    if (issues.size || daily.size) {
      if (status === '全部完成') {
        status = '部分完成';
      }
      if (status === '暂无可领') {
        status = '结果待核对';
      }
    }

    return buildBubble({
      ...frame,
      title: '一键日常',
      sections: [{ plain: true, lines: ['状态：' + status] }, ...receipt.sections, { plain: true, lines: lines.length ? lines : ['暂无剩余待办'] }],
      footer: receiptFooter
    });
  }
  if (reserveDaily) {
    rows.unshift({ lines: [...daily], actions: [routine], priority: 0 });
  }
  rows.sort((a, b) => a.priority - b.priority);
  // Keep a command on its primary row, even when it also appears as an option elsewhere.
  const seen = new Set(commands.keys());

  for (const row of rows) {
    row.actions = row.actions.filter(({ command }, index) => {
      if (index === 0) {
        return true;
      }
      if (seen.has(command) || partOfRoutine(command)) {
        return false;
      }
      seen.add(command);

      return true;
    });
  }
  const pages = paginate(rows);
  const total = pages.length;
  const current = Math.min(total, Number.isSafeInteger(page) && page > 0 ? page : 1);
  const summary = [
    `快捷办理 ${shortcuts + (reserveDaily ? 1 : 0)} 项 · 自选 ${choices} 项 · 进度 ${inProgress} 项`,
    ...warnings,
    ...(totals.length ? [totals.join(' · ')] : []),
    ...(progress.size ? ['进行中', ...progress] : []),
    ...(unavailable.size ? ['暂不可办', ...unavailable] : [])
  ];

  return buildBubble({
    ...frame,
    title: '今日待办 · 含周常',
    sections: [
      { plain: true, lines: summary },
      ...pages[current - 1].map(({ lines, actions, priority }) => ({
        title: priority === 0 ? '快捷办理' : priority === 3 ? '进行中' : '自选任务',
        lines,
        actions
      })),
      ...(!rows.length && !issues.size && !daily.size ? [{ lines: ['本次查询没有可操作的待办。'] }] : [])
    ],
    nav: total > 1 ? { current, total, count: rows.length, command: '/任务面板 待办 {page}', autoEnter: false } : undefined,
    footer: [[{ label: '刷新待办', command: current === 1 ? errands.command : `${errands.command} ${current}` }], [category]]
  });
}
