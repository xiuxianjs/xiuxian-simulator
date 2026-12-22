import { withBusinessRecovery } from '@src/response/businessRecovery';
import { withoutSoulConfirmationActions } from '@src/response/soulPathRecovery';
import { adviceRenderer } from '@src/response/feedbackRenderer';
import { sendMiddlewareReply } from '@src/response/middlewareReply';
import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseSoulConfirm } from '@src/api/bot/soul-confirm-business';
import { selects } from '@src/response/config';
import { getCommandArgument, isSoulConfirmationToken } from '@src/response/soulPath/shared';
import { buildBubble } from '@src/response/presentation/bubble';
import { onResponse, useEvent, logger } from 'alemonjs';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const token = getCommandArgument(e.MessageText, '确认神魂');

  const [, parentNext] = useEvent();
  const sendFailure = adviceRenderer(reply => {
    return sendMiddlewareReply(
      e,
      withBusinessRecovery('soul-path.confirm', withoutSoulConfirmationActions({ ...reply, title: reply.title || '神魂操作结果' })),
      'footer'
    );
  });
  const choose = token.startsWith('choose:');

  if (!isSoulConfirmationToken(choose ? token.slice('choose:'.length) : token)) {
    await sendFailure({ title: '', heading: '', text: '确认凭证格式无效，请返回本人当前面板重新预览，不附其他参数或借用他人凭证。', buttons: [], advice: [] });

    return;
  }
  const response = await runRobotBusiness(
    e,
    'soul-path.confirm',
    { token },
    value => {
      const data = parseSoulConfirm(value);

      const path = data.mode === 'choose' ? data.result : data.result.path;

      if ((data.mode === 'choose') !== choose || (path && (!path.message.trim() || !path.nodeName.trim()))) {
        throw new Error('神魂确认响应不完整');
      }

      return data;
    },
    parentNext,
    sendFailure
  ).catch(async error => {
    logger.error('[神魂确认] 失败:', error);
    await sendFailure({ title: '', heading: '', text: '神魂确认结果未获完整确认，请先核对当前状态与原回执，不重复提交旧凭证。', buttons: [], advice: [] });

    return { handled: true as const };
  });

  if (response.handled) {
    return;
  }
  const sections: { lines: string[] }[] = [];

  if (response.data.mode === 'choose') {
    const data = response.data.result;
    const [headline, ...details] = data.message.split('。').filter(Boolean);

    sections.push({ lines: [headline] });
    if (details.length) {
      sections.push({ lines: [details.join('。')] });
    }
    sections.push({ lines: [`已领悟【${data.nodeName}】。`] });
  } else {
    const data = response.data.result;

    if (data.path) {
      const [headline, ...details] = data.path.message.split('。').filter(Boolean);

      sections.push({ lines: [headline] });
      if (details.length) {
        sections.push({ lines: [details.join('。')] });
      }
      sections.push({ lines: [`已领悟【${data.path.nodeName}】。`] });
    } else if (data.nurture) {
      const nurture = data.nurture;

      sections.push({
        lines: [
          `重选 · ${nurture.directionName} · ${nurture.tierName}`,
          `稳定 ${nurture.stabilityBefore} → ${nurture.stabilityAfter} · 感悟 ${nurture.insightGained >= 0 ? '+' : ''}${nurture.insightGained} · 熟练 ${nurture.proficiencyGained >= 0 ? '+' : ''}${nurture.proficiencyGained}`,
          `新额外材料：${nurture.extraItems.length ? nurture.extraItems.map(item => `${item.name}×${item.quantity}`).join('、') : '无'}`
        ]
      });
    }
  }

  await message.send(
    buildBubble({
      isPrivate: e.isPrivate ?? e.name?.startsWith('private.') ?? false,
      bid: e.UserId,
      title: '神魂操作结果',
      sections,
      footer: [
        { label: '道途印证', command: '/道途印证' },
        { label: '道途', command: '/元婴道途' },
        { label: '温养', command: '/元婴神魂' }
      ]
    })
  );
});
