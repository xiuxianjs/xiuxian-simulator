import { commandText } from '@src/utils/commandPrefix';
import { markdownButtonLabel } from '@src/utils/buttonLabel';
import { withBusinessRecovery } from '@src/response/businessRecovery';
import { adviceRenderer } from '@src/response/feedbackRenderer';
import { sendMiddlewareReply } from '@src/response/middlewareReply';
import { useMessage } from '@src/utils/useMessage';
/**
 * 本命物信息指令
 * 指令：/本命物信息
 */
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotSoulInfo } from '@src/api/bot/soul-artifact-overview-queries';
import { selects } from '@src/response/config';
import { soulArtifactOverviewSections } from '@src/response/soulArtifact/attributes';
import { soulArtifactActions, soulArtifactPageActions, soulArtifactBlockedAdvice } from '@src/response/soulArtifact/capabilities';
import { buildBubble } from '@src/response/presentation/bubble';
import { onResponse, useEvent, logger } from 'alemonjs';
export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;

  const [, parentNext] = useEvent();
  const renderFailure = adviceRenderer(reply => {
    return sendMiddlewareReply(e, withBusinessRecovery('soul-artifacts.info', { ...reply, title: reply.title || '本命物信息' }), 'footer');
  });
  const response = await runRobotBusiness(
    e,
    'soul-artifacts.info',
    {},
    value => {
      const data = parseRobotSoulInfo(value);

      if (data.code === 'EQUIPPED') {
        const artifact = data.data.artifact;

        if (artifact.capabilities.some(capability => capability.instanceId !== artifact.instanceId)) {
          throw new Error('本命物操作目标不匹配');
        }
        soulArtifactActions(artifact.capabilities);
      }

      return data;
    },
    parentNext,
    renderFailure
  ).catch(async error => {
    logger.error('[本命物信息] 查询失败', error);
    await renderFailure({ title: '', heading: '', text: '本命物查询未获完整确认，请先核对本人状态与原回执。', buttons: [], advice: [] });

    return { handled: true as const };
  });

  if (response.handled) {
    return;
  }
  const result = response.data;

  if (result.code === 'EMPTY') {
    await message.send(
      buildBubble({
        isPrivate: e.isPrivate ?? e.name.startsWith('private.'),
        bid,
        title: '本命物信息',
        sections: [
          {
            lines: [result.data.message],
            actions: [
              { label: markdownButtonLabel('积分商店'), command: commandText('商店 积分') },
              { label: markdownButtonLabel('珍宝楼'), command: commandText('珍宝楼') }
            ]
          }
        ]
      })
    );

    return;
  }

  const artifact = result.code === 'EQUIPPED' ? result.data.artifact : undefined;
  let sections: import('@src/response/presentation/sections').BubbleSection[];
  const tipSections = (tips: ReturnType<typeof soulArtifactBlockedAdvice>): import('@src/response/presentation/sections').BubbleSection[] => {
    return tips.map(tip => ({
      lines: [tip.description],
      actions: [{ label: tip.command.replace(/^\//, ''), command: tip.command }]
    }));
  };

  if (result.code === 'EQUIPPED' && artifact) {
    sections = soulArtifactOverviewSections(artifact);
  } else {
    sections = [
      { lines: [result.data.message ?? ''] },
      {
        lines: ['可在储物袋中选择本命物进行炼化 '],
        actions: [{ label: markdownButtonLabel('储物袋 · 本命'), command: commandText('储物袋 本命') }]
      }
    ];
  }
  sections.push(...tipSections(soulArtifactBlockedAdvice([...(artifact?.capabilities ?? []), ...result.capabilities])));

  await message.send(
    buildBubble({
      isPrivate: e.isPrivate ?? e.name.startsWith('private.'),
      bid,
      title: artifact ? `${artifact.name}（${artifact.gradeName}）` : '本命物信息',
      header: artifact ? [] : [{ label: '储物袋 · 本命', command: '/储物袋 本命' }],
      bar: artifact ? false : undefined,
      sections,
      footer: [...soulArtifactPageActions(result.capabilities), ...(artifact ? [] : [{ label: '我的主页', command: '/我' }])]
    })
  );
});
