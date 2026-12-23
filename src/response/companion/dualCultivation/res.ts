import { settledExperienceEffectLines } from '@src/response/dungeon/experienceBonus';
import { useMessage } from '@src/utils/useMessage';
import { compactTreasureEffects } from '@src/response/treasureEffects';
/**
 * 双修指令
 */
import { runRobotBusiness } from '@src/response/robotBusiness';
import { sendMiddlewareReply } from '@src/response/middlewareReply';
import { companionActivityView, companionTasks } from '../activityView';
import { backToCompanion } from '../queryView';
import { section } from '@src/response/presentation/sections';
import type { RobotMiddlewareReply } from '@src/api/bot/middleware-entry';
import { adviceRenderer } from '@src/response/feedbackRenderer';
import { showVitality } from '@src/response/vitality/res';
import { internalCommandText } from '@src/utils/commandPrefix';
import { parseBackendCompanionDualCultivation } from '@src/api/bot/companion-relationship-actions';
import { selects } from '@src/response/config';
import { FormatGui } from '@src/utils/messageHelper';
import { Format, onResponse, useEvent } from 'alemonjs';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;
  const [, next] = useEvent();
  const command = internalCommandText(e.MessageText ?? '').trim();
  const confirm = /^\/?双修\s+确认\s+(r1_[a-z0-9]+_cv_[a-z0-9]+_[0-9a-f]{24})$/u.exec(command);

  if (confirm) {
    await showVitality(e, { mode: 'confirm', reference: confirm[1] }, next, true);

    return;
  }
  const direct = /^\/?双修\s+(60|120|240)$/u.exec(command);

  if (direct) {
    await showVitality(e, { mode: 'dual', cost: Number(direct[1]) }, next, true);

    return;
  }
  if (/^\/?双修\s+记录$/u.test(command)) {
    await showVitality(e, { mode: 'history' }, next, true);

    return;
  }
  if (!/^\/?双修$/u.test(command)) {
    await sendMiddlewareReply(
      e,
      {
        title: '道侣 · 双修',
        heading: '',
        text: '可用档位为 60、120 或 240 气血。',
        buttons: [{ label: '返回道侣', command: '/我的道侣' }],
        advice: []
      },
      'footer'
    );

    return;
  }
  const view = companionActivityView(e, '道侣 · 双修', true);
  const render = adviceRenderer(async (reply: RobotMiddlewareReply) => {
    if (reply.blocks?.length && reply.buttons.some(button => button.command.startsWith('/双修 确认 '))) {
      await view.renderDual(reply);
    } else {
      await view.render(reply);
    }
  });

  try {
    const response = await runRobotBusiness(
      e,
      'companion.dual-cultivation',
      {},
      parseBackendCompanionDualCultivation,
      next,
      render,
      undefined,
      view.handleError
    );

    if (response.handled) {
      return;
    }
    const result = response.data;

    if (!result.success) {
      await view.pending();

      return;
    }
    const experience = result.experienceBreakdown?.totalExperience ?? result.creditedExperience;
    const lines = [
      '状态：双修成功 · 今日次数已使用',
      experience === undefined ? '修为：已结算' : `修为：${experience}`,
      result.partnerCreditedExperience === undefined ? '道侣修为：已结算' : `道侣修为：${result.partnerCreditedExperience}`,
      `同心值：+${result.tongxinGained}`
    ];
    const md = Format.createMarkdown().addBlockquote(section({ lines }));

    const effects = [...settledExperienceEffectLines(result.experienceBonusText), ...compactTreasureEffects(result.treasureEffects)];

    if (effects.length) {
      md.addNewline().addBlockquote(section({ lines: effects }));
    }
    await message.send(FormatGui({ isPrivate, bid, title: '道侣 · 双修', content: md, footer: [[companionTasks], [backToCompanion]] }));
  } catch {
    await view.pending();
  }
});
