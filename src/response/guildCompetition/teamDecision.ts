import { buildBubble } from '@src/response/presentation';
import { useMessage } from '@src/utils/useMessage';
import type { GameEvent } from '@src/types/event';

type Change = { name: string; userId: number; from: number; to: number };
type Preview = { reference: string; changes: Change[]; size: number; role: string };
const referencePattern = /^r1_[a-z0-9]+_ct_[a-z0-9]+_[a-f0-9]{24}$/;

export function decisionArgs(text: string, command: string, args: object) {
  const input = text.trim().replace(/^[!！/#＃]?/, '');
  const ref = input
    .slice(command.length)
    .trim()
    .match(/^确认\s+(\S+)$/)?.[1];

  if (ref && referencePattern.test(ref)) {
    return { reference: ref };
  }
  if (input.slice(command.length).trim().startsWith('确认')) {
    return { reference: 'invalid' };
  }

  return { ...args, preview: true };
}

function changes(value: unknown): Change[] {
  if (
    !Array.isArray(value) ||
    !value.length ||
    value.length > 6 ||
    !value.every(
      row => row &&
        typeof row.name === 'string' &&
        Number.isSafeInteger(row.userId) &&
        row.userId > 0 &&
        [row.from, row.to].every(n => Number.isInteger(n) && n >= 0 && n <= 6) &&
        (row.from !== 0 || row.to !== 0)
    )
  ) {
    throw new Error('队伍变化不完整');
  }

  return value;
}

export function teamPreview(value: unknown): Preview | undefined {
  if (!value || typeof value !== 'object' || !('outcome' in value) || value.outcome !== 'preview') {
    return;
  }
  const quote = (value as { quote?: Preview }).quote;

  if (
    !quote ||
    typeof quote.reference !== 'string' ||
    !referencePattern.test(quote.reference) ||
    !Number.isInteger(quote.size) ||
    quote.size < 0 ||
    quote.size > 6 ||
    typeof quote.role !== 'string' ||
    !quote.role
  ) {
    throw new Error('队伍预览不完整');
  }

  return { ...quote, changes: changes(quote.changes) };
}

function lines(rows: Change[]) {
  return rows.map(row => {
    const name = (row.name.trim() ? row.name : '成员') + ' #' + row.userId;
    const position = row.from && row.to ? `${row.from}号位 → ${row.to}号位` : row.from ? `移出${row.from}号位` : `加入${row.to}号位`;

    return name + ' · ' + position;
  });
}

export function teamView(event: GameEvent, command: string) {
  const [message] = useMessage(event);
  const show = async (details: string[], confirm?: string) => {
    await message.send(
      buildBubble({
        title: '宗门大比 · ' + command,
        bid: event.UserId,
        isPrivate: event.isPrivate ?? false,
        sections: [{ lines: details, ...(confirm ? { actions: [{ label: '确认操作', command: confirm }] } : {}) }],
        footer: [[{ label: confirm ? '取消并返回' : '返回大比', command: '/宗门大比' }], [{ label: '返回宗门', command: '/我的宗门' }]]
      })
    );
  };

  return {
    show,
    preview: (quote: Preview) => {
      const confirm = '/' + command + ' 确认 ' + quote.reference;

      if ([...confirm].length > 80) {
        throw new Error('确认编号无效');
      }
      const impact = command.startsWith('添加')
        ? '参赛期间限制职位调整。'
        : command.startsWith('调整')
          ? '目标位置有人时交换出战位置。'
          : '移出后恢复职位调整权限。';

      return show(
        ['状态：待确认', '操作权限：' + quote.role + ' · 当前队伍 ' + quote.size + '/6人', ...lines(quote.changes), impact, '60秒内有效，取消不改变队伍。'],
        confirm
      );
    },
    result: (receipt: { message: string }, text: string) => {
      const data = receipt as { teamChanges?: unknown; teamSize?: number };
      const details = data.teamChanges === undefined ? [] : lines(changes(data.teamChanges));

      if (data.teamSize !== undefined && Number.isInteger(data.teamSize)) {
        details.push('当前队伍：' + data.teamSize + '/6人');
      }

      return show(['状态：操作成功', text, ...details]);
    },
    failure: (text: string) => {
      const status = /确认.*(?:失效|无效|过期|不属于)|重新预览/.test(text)
        ? '确认失效'
        : /权限|位置|未报名|报名阶段|未加入|已满|已在|不在本宗门|队伍为空|暂无可添加/.test(text)
          ? '条件未达成'
          : '结果待核对';

      return show(['状态：' + status, text, ...(status === '结果待核对' ? ['请查看大比队伍核对结果。'] : [])]);
    }
  };
}
