import { PAGE_SIZE } from '@src/constants';

/** 页码单独标记，不能把访友 UID、地块号或灵种名称当成页码。 */
export function parseCavePage(text: string) {
  const match = text.trim().match(/\s+页(?:\s+(\S+))?\s*$/);
  const value = Number(match?.[1] ?? 1);
  const page = Number.isFinite(value) ? Math.max(1, Math.floor(value)) : value === Infinity ? Number.MAX_SAFE_INTEGER : 1;

  return { text: match ? text.trim().slice(0, match.index).trimEnd() : text.trim(), page };
}

/** 仅裁剪气泡展示；数据和可执行动作仍来自同一次服务端查询。 */
export function paginateCaveItems<T>(items: T[], requestedPage: number | undefined, command: string) {
  const total = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const page = Math.min(total, Number.isFinite(requestedPage) ? Math.max(1, Math.floor(requestedPage!)) : 1);

  return {
    items: items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    nav: total > 1 ? { current: page, total, count: items.length, command } : undefined
  };
}

export function cavePageForPlot(plots: Array<{ plotIndex: number }>, plotIndex?: number) {
  const index = plots.findIndex(plot => plot.plotIndex === plotIndex);

  return Math.floor(Math.max(0, index) / PAGE_SIZE) + 1;
}

// Only strip a valid return location. Never let a page number become a quantity or plot target.
export function caveActionLocation(input: string) {
  const text = input.trim();
  const match = text.match(/ (操作 页|页|地块) ([1-9]\d*)$/);

  if (!match || !/^[!！/#＃]?(?:一键(?:打理灵田|收割|(?:灵田)?(?:加速|催熟))|灵田加速)/.test(text) || !Number.isSafeInteger(Number(match[2]))) {
    return { text, suffix: '' };
  }
  const detail = match[1] === '地块';

  return {
    text: text.slice(0, match.index),
    suffix: match[0],
    page: detail ? undefined : Number(match[2]),
    selectedPlotIndex: detail ? Number(match[2]) : undefined,
    showOperations: match[1] === '操作 页'
  };
}
