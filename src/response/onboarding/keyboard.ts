import { commandText } from '@src/utils/commandPrefix';
import { Format } from 'alemonjs';
import type { OnboardingView } from '@src/api/bot/onboarding';

const protectedCommand = (command: string) => /^\/主线扫荡\s/.test(command) || /^\/服用 精力丹 [1-9]\d*$/.test(command) || ['/突破', '/出关', '/闭关'].includes(command);

export const hasBoundReturnChoices = (view: OnboardingView): boolean => view.status === 'completed' && view.choiceBound === true && view.actions.some(button => protectedCommand(button.command));

const immediateCommands = new Set(['/签到', '/查看主线 1', '/我的境界', '/我', '/任务面板', '/继续引导', '/退出引导', '/普攻', '/自动']);

export function onboardingKeyboard(buttons: { label: string; command: string }[][]) {
  const group = Format.createButtonGroup();

  buttons.flat().forEach(button => {
    group.addRow().addButton(button.label, commandText(button.command), {
      type: 'command',
      // Keep purchases, resource use and irreversible choices on the original confirmation path.
      autoEnter: immediateCommands.has(button.command)
    });
  });

  return group;
}
