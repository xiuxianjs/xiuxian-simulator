import { commandText } from '@src/utils/commandPrefix';
import { markdownButtonLabel } from '@src/utils/buttonLabel';
import { useMessage } from '@src/utils/useMessage';
import type { GameEvent } from '@src/types/event';
import { FormatGui } from '@src/utils/messageHelper';
import { Format } from 'alemonjs';
import { buildBubble } from '@src/response/presentation/bubble';

function normalizeTaskAlias(input: string) {
  return String(input ?? '')
    .trim()
    .replace(/\s+/g, ' ');
}

export function sendPage(e: GameEvent, title: string, content: ReturnType<typeof Format.createMarkdown>) {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;

  void message.send(FormatGui({ isPrivate, bid, title, content }));
}

export function sendTextBubble(e: GameEvent, title: string, text: string) {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;

  void message.send(buildBubble({ isPrivate, bid, title, sections: [{ plain: true, lines: [text] }] }));
}
export function renderOverview(
  e: GameEvent,
  slots: {
    alias: string;
    steps: string[];
  }[],
  options: { slotCount: number; maxSteps: number; isMonthCard: boolean }
) {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;
  const lines: string[] = [`你可以选择设置${options.slotCount}个连锁任务，`, `每个任务最多${options.maxSteps}个行为。`];
  const lineActions: { label: string; command: string }[][] = [[], []];

  if (options.isMonthCard) {
    lines.push('✅月卡权益已生效。');
    lineActions.push([]);
  }
  lines.push('例：/任务设置 1 1 签到');
  lineActions.push([]);

  slots.slice(0, options.slotCount).forEach((slotData, index) => {
    const slot = index + 1;
    const title = normalizeTaskAlias(slotData.alias) || (slotData.steps.length > 0 ? `任务(${slotData.steps.length}个)` : '未设置');
    const actions: { label: string; command: string }[] = [];

    if (!slotData.alias || slotData.steps.length === 0) {
      actions.push({ label: markdownButtonLabel('设置'), command: commandText(`任务设置 ${slot}`) });
    }
    if (slotData.steps.length > 0) {
      actions.push({ label: markdownButtonLabel('执行'), command: commandText(`任务执行 ${slot}`) });
    }
    lines.push(`${slot}、${title}`);
    lineActions.push(actions);
  });

  void message.send(
    buildBubble({
      isPrivate,
      bid,
      title: '任务设置',
      sections: [
        {
          lines,
          lineActions,
          actions: [
            { label: markdownButtonLabel('任务设置'), command: commandText('任务设置') },
            { label: markdownButtonLabel('任务别名'), command: commandText('任务别名') }
          ]
        }
      ]
    })
  );
}
export function renderAliasOverview(
  e: GameEvent,
  slots: {
    alias: string;
    steps: string[];
  }[]
) {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;
  const lines = [
    '请发送：/任务别名 <位置> <名称>',
    '例：/任务别名 1 种田',
    '清空：/任务别名 1 清空',
    ...slots.map((slot, index) => `${index + 1}、${slot.alias ? slot.alias : '未设置别名'}`)
  ];

  void message.send(buildBubble({ isPrivate, bid, title: '任务别名', sections: [{ lines }] }));
}
export function renderSlot(e: GameEvent, slot: number, steps: string[], maxSteps: number, alias = '') {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;
  const nextStep = Math.min(steps.length + 1, maxSteps);
  const lines: string[] = [];

  if (alias) {
    lines.push(`当前别名：${alias}`, `修改别名：/任务别名 ${slot} 新名称`);
  }
  lines.push('请@机器人 并输入任务指令', '例：/任务设置 <位置> <任务> <指令>', `当前建议输入：/任务设置 ${slot} ${nextStep} 指令内容`);

  if (steps.length > 0) {
    lines.push('当前任务：', ...steps.map((step, index) => `${index + 1}. ${step}`));
  } else {
    lines.push('当前未设置任何步骤');
  }

  void message.send(
    buildBubble({
      isPrivate,
      bid,
      title: `任务设置 ${slot}`,
      sections: [
        {
          lines,
          ...(steps.length < maxSteps
            ? { actions: [{ label: markdownButtonLabel(`填写第${nextStep}步`), command: commandText(`任务设置 ${slot} ${nextStep} `) }] }
            : {})
        }
      ]
    })
  );
}
export function sendShortcut(_e: GameEvent, command: string, leadText = '请点击以继续你的任务内容') {
  const [message] = useMessage();
  const md = Format.createMarkdown();
  const taskCommand = `/任务 ${command}`;
  const skipCommand = '/任务跳过';

  md.addText(leadText);

  {
    const format = Format.create();
    const buttonGroup = Format.createButtonGroup();

    md.addNewline();
    buttonGroup.addRow();
    buttonGroup.addButton('取消', commandText('任务取消'));
    buttonGroup.addButton('跳过', commandText(skipCommand));
    buttonGroup.addButton(command, commandText(taskCommand));
    format.addMarkdown(md);
    format.addButtonGroup(buttonGroup);
    void message.send({ format });
  }
}
