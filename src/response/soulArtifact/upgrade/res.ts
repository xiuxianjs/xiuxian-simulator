import { withBusinessRecovery } from '@src/response/businessRecovery';
import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotSoulArtifactUpgrade } from '@src/api/bot/soul-artifact-upgrade';
import { selects } from '@src/response/config';
import { onResponse, useEvent } from 'alemonjs';
import { sendMiddlewareReply } from '@src/response/middlewareReply';
import { adviceRenderer } from '@src/response/feedbackRenderer';
import { buildBubble } from '@src/response/presentation/bubble';
import type { BubbleSection } from '@src/response/presentation/sections';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? e.name.startsWith('private.');
  const [, parentNext] = useEvent();
  const match = (e.MessageText?.trim() ?? '').match(/^[!！/#＃]?本命物升级\s*(\d+)?$/);
  const render = async (text: string, compareLines: string[], canContinue: boolean) => {
    const sections: BubbleSection[] = [];

    if (compareLines.length > 0) {
      sections.push({ lines: [text, '升级前后', ...compareLines] });
    } else {
      sections.push({ lines: [text] });
    }

    if (canContinue) {
      sections.push({
        lines: [],
        actions: [
          { label: '再升×1', command: '本命物升级' },
          { label: '再升×5', command: '本命物升级 5' },
          { label: '再升×36', command: '本命物升级 36' },
          { label: '我的本命物', command: '本命物信息' }
        ]
      });
    } else {
      sections.push({
        lines: ['本次未完成全部请求等级，请先核对本命物等级与筑灵石。'],
        actions: [
          { label: '查看材料', command: '储物袋 材料 本命物材料' },
          { label: '我的本命物', command: '本命物信息' }
        ]
      });
    }
    await message.send(
      buildBubble({
        isPrivate,
        bid,
        title: '本命物升级',
        status: 'done',
        sections
      })
    );
  };
  const renderFailure = adviceRenderer(async reply => {
    const recovered = withBusinessRecovery('soul-artifacts.upgrade', reply);
    const buttons = [...recovered.buttons];

    for (const button of [{ label: '本命物信息', command: '/本命物信息' }]) {
      if (!buttons.some(existing => existing.command === button.command) && !recovered.advice.some(tip => tip.command === button.command)) {
        buttons.push(button);
      }
    }
    await sendMiddlewareReply(e, { ...recovered, buttons }, true);
  });

  if (!match) {
    await renderFailure({ title: '', heading: '', text: '格式错误，请先核对本命物操作用法。', buttons: [], advice: [] });

    return;
  }
  const response = await runRobotBusiness(
    e,
    'soul-artifacts.upgrade',
    { levels: match?.[1] ?? null },
    parseRobotSoulArtifactUpgrade,
    parentNext,
    renderFailure
  ).catch(async () => {
    await renderFailure({ title: '', heading: '', text: '本命物培养结果未获完整确认，请先核对当前状态、材料与原回执。', buttons: [], advice: [] });

    return { handled: true as const };
  });

  if (response.handled) {
    return;
  }
  await render(response.data.message, response.data.result.compareLines, response.data.result.actualLevels >= Number(match?.[1] ?? 1));
});
