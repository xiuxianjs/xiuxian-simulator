import { commandText } from '@src/utils/commandPrefix';
import { Format } from 'alemonjs';
import type { OnboardingView } from '@src/api/bot/onboarding';

const protectedCommand = (command: string) => /^\/主线扫荡\s/.test(command) || /^\/服用 精力丹 [1-9]\d*$/.test(command) || ['/突破', '/出关', '/闭关'].includes(command);

export const hasBoundReturnChoices = (view: OnboardingView): boolean => view.status === 'completed' && view.choiceBound === true && view.actions.some(button => protectedCommand(button.command));

const immediateCommands = new Set(['/教学详情', '/签到', '/查看主线 1', '/我的境界', '/我', '/任务面板', '/继续引导', '/退出引导', '/普攻', '/自动']);

export function onboardingKeyboard(buttons: { label: string; command: string }[][], view?: OnboardingView) {
  const group = Format.createButtonGroup();

  buttons.flat().forEach(button => {
    const confirmed =
      (view?.status === 'active' || view?.status === 'soft') &&
      view.screen &&
      view.actions.some(a => a.command === button.command) &&
      ((view.phase === 'chapter' && view.screen === 'chapter' && button.command === '/主线挑战 1-1') ||
        (view.phase === 'realm' && view.screen === 'realm' && button.command === '/突破') ||
        (view.phase === 'explore' && /^\/(?:主线挑战 1-[123]|领取宝箱 1)$/.test(button.command)) ||
        (view.phase === 'farm' &&
          (view.screen === 'farm' || view.screen === 'retry') &&
          /^\/(?:主线挑战 1-[1-9]\d{0,3}|主线扫荡 1-1 [1-9]\d{0,3})$/.test(button.command)) ||
        (view.phase === 'break' && button.command === '/突破' && view.screen === 'break'));

    group.addRow().addButton(button.label, commandText(button.command), {
      type: 'command',
      // A quoted, current lesson action is itself the confirmation.
      autoEnter: immediateCommands.has(button.command) || Boolean(confirmed)
    });
  });

  return group;
}
