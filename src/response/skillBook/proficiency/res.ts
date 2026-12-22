import { withBusinessRecovery } from '@src/response/businessRecovery';
import { adviceRenderer } from '@src/response/feedbackRenderer';
import { sendMiddlewareReply } from '@src/response/middlewareReply';
import { parseBackendSkillBookProficiency } from '@src/api/bot/skill-book-proficiency';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { EMPTY_STRING } from '@src/constants/common';
import { selects } from '@src/response/config';
import { extractArgs } from '@src/utils/commandParser';
import { useMessage } from '@src/utils/useMessage';
import { onResponse, useEvent } from 'alemonjs';
import { buildBubble } from '@src/response/presentation/bubble';

const response = onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? e.name.startsWith('private.');

  const failure = adviceRenderer(reply => sendMiddlewareReply(e, withBusinessRecovery('skill-books.proficiency', reply), 'footer'));

  try {
    const [, parentNext] = useEvent();
    const args = extractArgs(e.MessageText || EMPTY_STRING, /^(!|！|\/|#|＃)?参悟\s*/);
    const points = args.at(-1);

    if (
      args.length >= 2 &&
      points !== '全部' &&
      points !== '所有' &&
      (!/^\d+$/.test(points ?? '') || !Number.isSafeInteger(Number(points)) || Number(points) < 1)
    ) {
      await failure({
        title: '',
        heading: '',
        text: '参数错误：熟练点数使用完整正整数，或“全部”“所有”；请核对本人已学实例编号或完整功法名称。',
        buttons: [],
        advice: []
      });

      return;
    }
    const response = await runRobotBusiness(
      e,
      'skill-books.proficiency',
      { tokens: args },
      value => {
        const data = parseBackendSkillBookProficiency(value);

        const { consumedPoints = 0, oldProficiency = 0, newProficiency = 0, remainingPoints = 0, successCount = 0, failCount = 0 } = data;

        const invalidCounters = [consumedPoints, oldProficiency, newProficiency, remainingPoints, successCount, failCount].some(
          value => !Number.isSafeInteger(value) || value < 0
        );

        if (
          data.outcome !== 'ok' ||
          invalidCounters ||
          consumedPoints < 1 ||
          successCount + failCount !== consumedPoints ||
          oldProficiency > newProficiency ||
          newProficiency > 100 ||
          newProficiency - oldProficiency !== successCount
        ) {
          throw new Error('参悟功法接口响应不完整');
        }

        return data;
      },
      parentNext,
      failure
    ).catch(async () => {
      await failure({ title: '', heading: '', text: '参悟结果未获完整确认，请先核对当前熟练度、熟练点与原回执。', buttons: [], advice: [] });

      return { handled: true as const };
    });

    if (response.handled) {
      return;
    }
    const identifier = args.slice(0, -1).join(' ');
    const result = { code: 'OK' as const, data: response.data };
    const { skillBookName, consumedPoints, oldProficiency, newProficiency, remainingPoints, successCount, failCount, pityTriggered } = result.data;
    const lines: string[] = [
      '✅ 参悟完成',
      `【${skillBookName}】`,
      `熟练度: ${oldProficiency}% → ${newProficiency}%`,
      `成功 ${successCount} 次 / 失败 ${failCount} 次`
    ];

    if (pityTriggered) {
      lines.push('🎯 本次触发过保底成功');
    }
    lines.push(`消耗熟练点: ${consumedPoints}`, `剩余熟练点: ${remainingPoints}`);
    const sections: { lines: string[]; actions?: { label: string; command: string }[] }[] = [{ lines }];

    if ((newProficiency ?? 0) >= 100 || (remainingPoints ?? 0) === 0) {
      const advice = withBusinessRecovery('skill-books.proficiency', {
        title: '',
        heading: '',
        text: (newProficiency ?? 0) >= 100 ? '该功法熟练度已达圆满' : '当前熟练点不足',
        buttons: [],
        advice: []
      }).advice;

      for (const tip of advice) {
        sections.push({
          lines: [tip.description],
          actions: [{ label: tip.command.replace(/^\//, ''), command: tip.command }]
        });
      }
    }

    const canContinue = (remainingPoints ?? 0) > 0 && (newProficiency ?? 0) < 100;

    void message.send(
      buildBubble({
        isPrivate,
        bid,
        title: '',
        sections,
        footer: canContinue
          ? [
              { label: '继续参悟', command: `/参悟 ${identifier} 1` },
              { label: '全部参悟', command: `/参悟 ${identifier} 全部` }
            ]
          : undefined
      })
    );
  } catch {
    await failure({ title: '', heading: '', text: '参悟结果未获完整确认，请先核对当前熟练度、熟练点与原回执。', buttons: [], advice: [] });
  }
});

export default response;
