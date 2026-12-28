import { commandText } from '@src/utils/commandPrefix';
import { markdownButtonLabel } from '@src/utils/buttonLabel';
import { withBusinessRecovery } from '@src/response/businessRecovery';
import { adviceRenderer } from '@src/response/feedbackRenderer';
import { sendMiddlewareReply } from '@src/response/middlewareReply';
import { withoutSoulConfirmationActions } from '@src/response/soulPathRecovery';
import { useMessage } from '@src/utils/useMessage';
import { parseSoulPanel } from '@src/api/bot/soul-path';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { selects } from '@src/response/config';
import { buildBubble } from '@src/response/presentation/bubble';
import type { GuiFooter } from '@src/utils/messageHelper';
import { onResponse, useEvent, logger } from 'alemonjs';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, parentNext] = useEvent();
  const sendFailure = adviceRenderer(reply => {
    return sendMiddlewareReply(
      e,
      withBusinessRecovery('soul-path.state', withoutSoulConfirmationActions({ ...reply, title: reply.title || '元婴·神魂' })),
      'footer'
    );
  });
  const result = await runRobotBusiness(e, 'soul-path.state', { view: 'panel' }, parseSoulPanel, parentNext, sendFailure).catch(async error => {
    logger.error('[元婴神魂] 面板加载失败:', error);
    await sendFailure({
      title: '',
      heading: '',
      text: '神魂查询结果未获完整确认，请核对当前状态，稍后重新查看；不据此判断道途或材料已消失。',
      buttons: [],
      advice: []
    });

    return { handled: true as const };
  });

  if (result.handled) {
    return;
  }

  const sections: {
    title?: string;
    lines: (string | { bold: string })[];
    lineActions?: { label: string; command: string }[][];
    actions?: { label: string; command: string }[];
    plain?: boolean;
  }[] = [];
  const state = result.data;
  const panel = state.panel;
  const nextNode = panel.nextNode;

  const summaryLines: (string | { bold: string })[] = [
    { bold: state.pathName ? `${state.pathName} · ${panel.pathStage}` : '尚未立道' },
    `稳定 ${state.stability}/100 · 感悟 ${state.insight} · 熟练 ${state.pathProficiency}`,
    panel.dailyNurtureText
  ];

  if (state.lowYieldStreak > 0) {
    summaryLines.push(`连续低收益 ${state.lowYieldStreak} 次`);
  }
  if (state.effectsMaintenance) {
    summaryLines.push('维护中：道途战斗加成暂停。');
  }
  sections.push({ lines: summaryLines });
  sections.push({
    lines: [
      { bold: '已有材料' },
      panel.materials.map(material => `${material.name}×${material.quantity}`).join('  '),
      `秘境日奖励：${panel.dailyDungeonClaimed ? '今日已领' : '立道后，今日首次成功结算元婴秘境可领一份温养材料'}`
    ]
  });
  sections.push({
    lines: [`补给方向：${panel.dailyMaterialDirectionName} `],
    actions: [
      { label: markdownButtonLabel('调整补给'), command: commandText('神魂补给') },
      { label: markdownButtonLabel('材料来源与温养规则'), command: commandText('神魂材料来源') }
    ]
  });

  if (!state.pathKey) {
    sections.push({ lines: ['首次立道免费，选定后即可温养。'] });
  } else {
    if (nextNode) {
      sections.push({
        lines: [{ bold: `下一步 · ${nextNode.name}` }],
        ...(nextNode.canAdvance ? { lineActions: [[{ label: markdownButtonLabel('道途突破'), command: commandText('道途突破') }]] } : {})
      });
      sections.push({ lines: [nextNode.requirementText] });
    }
    if (panel.canReroll) {
      sections.push({ lines: ['本次温养可免费重选。'] });
    }
  }

  if (panel.actionUnavailable) {
    sections.push({ lines: [panel.nurtureUnavailable ? panel.actionUnavailable : '温养神魂，稳固道途。'] });
  }
  if (state.pathKey && !panel.nurtureUnavailable) {
    sections.push({ plain: true, lines: ['请选择：'] });
    for (const option of panel.nurtureOptions) {
      sections.push({
        lines: [`${option.costText} `, ...(option.reserveWarning ? [option.reserveWarning] : []), option.baseText],
        lineActions: [[{ label: markdownButtonLabel(`${option.name}`), command: commandText(`神魂温养 ${option.name}`) }]]
      });
    }
  }
  const footer: GuiFooter = panel.actionUnavailable
    ? [{ label: '道途', command: '/元婴道途' }]
    : state.pathKey
      ? [
          [
            { label: '元婴道途', command: '/元婴道途' },
            { label: '道途印证', command: '/道途印证' }
          ]
        ]
      : [
          { label: '玄法', command: '/选择道途 玄法' },
          { label: '炼体', command: '/选择道途 炼体' },
          { label: '御器', command: '/选择道途 御器' }
        ];

  if (panel.nurtureUnavailable || panel.actionUnavailable) {
    const tips = withBusinessRecovery('soul-path.nurture', {
      title: '',
      heading: '',
      text: panel.nurtureUnavailable ?? panel.actionUnavailable ?? '',
      buttons: [],
      advice: []
    }).advice;

    for (const tip of tips) {
      sections.push({ lines: [tip.description], actions: [{ label: tip.command.replace(/^\//, ''), command: tip.command }] });
    }
  }
  await message.send(
    buildBubble({
      isPrivate: e.isPrivate ?? e.name?.startsWith('private.') ?? false,
      bid: e.UserId,
      title: '元婴·神魂',
      sections,
      footer
    })
  );
});
