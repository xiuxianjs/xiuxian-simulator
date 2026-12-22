import { withBusinessRecovery } from '@src/response/businessRecovery';
import { detailRecoveryTips } from '@src/response/detailRecovery';
import { adviceRenderer } from '@src/response/feedbackRenderer';
import { appendMiddlewareAdvice, appendMiddlewareBlocks } from '@src/response/middlewareReply';
import { useMessage } from '@src/utils/useMessage';
/**
 * 本命物详情指令
 * 指令：/本命物详情 <实例ID>
 */
import type { RobotMiddlewareReply } from '@src/api/bot/middleware-entry';
import { parseRobotSoulDetail } from '@src/api/bot/soul-artifact-overview-queries';
import { selects } from '@src/response/config';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { soulArtifactOverviewSections } from '@src/response/soulArtifact/attributes';
import { soulArtifactActions, soulArtifactBlockedAdvice } from '@src/response/soulArtifact/capabilities';
import { FormatGui } from '@src/utils/messageHelper';
import { buildBubble } from '@src/response/presentation/bubble';
import { Format, logger, onResponse, useEvent } from 'alemonjs';

const COMMAND_REGEX = /^(!|！|\/|#|＃)?本命物详情\s+(\d+)$/;

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? e.name.startsWith('private.');
  const match = (e.MessageText ?? '').trim().match(COMMAND_REGEX);

  const [, parentNext] = useEvent();
  const renderFailure = adviceRenderer(async (reply: RobotMiddlewareReply) => {
    reply = withBusinessRecovery('soul-artifacts.detail', reply);
    const md = Format.createMarkdown();

    if (reply.heading) {
      md.addBold(reply.heading).addNewline();
    }
    const plainBlocks = (reply.blocks ?? []).filter(block => !block.quoted && !block.inlineButtons?.length);

    if (!plainBlocks.length || plainBlocks.map(block => block.text).join('') !== reply.text) {
      md.addText(reply.text);
    }
    for (const block of plainBlocks) {
      if (block.text === '\n') {
        md.addNewline();
      } else {
        md.addText(block.text);
      }
    }
    if (reply.quote) {
      md.addBlockquote(Format.createMarkdown().addText(reply.quote));
    }
    appendMiddlewareBlocks(
      md,
      reply.blocks?.filter(block => block.quoted || block.inlineButtons?.length)
    );
    appendMiddlewareAdvice(md, reply.advice);
    await message.send(
      FormatGui({ isPrivate, bid, title: reply.title || '本命物详情', ...(reply.buttons.length ? { header: reply.buttons } : {}), content: md })
    );
  });
  const response = await runRobotBusiness(
    e,
    'soul-artifacts.detail',
    { instanceId: match?.[2] ?? null },
    value => {
      const artifact = parseRobotSoulDetail(value);

      if (!match || artifact.instanceId !== Number(match[2]) || artifact.capabilities.some(capability => capability.instanceId !== artifact.instanceId)) {
        throw new Error('本命物详情目标不匹配');
      }

      soulArtifactActions(artifact.capabilities);

      return artifact;
    },
    parentNext,
    renderFailure
  ).catch(async error => {
    logger.error('[本命物详情] 查询失败', error);
    await renderFailure({
      title: '',
      heading: '',
      text: '本命物详情查询未获完整确认，请从本人当前列表重新核对实例编号。',
      buttons: [{ label: '返回储物袋', command: '/储物袋 本命' }],
      advice: detailRecoveryTips('soul-artifacts.detail', '查询失败')
    });

    return { handled: true as const };
  });

  if (response.handled) {
    return;
  }
  const artifact = response.data;
  const sections = soulArtifactOverviewSections(artifact);

  for (const tip of soulArtifactBlockedAdvice(artifact.capabilities)) {
    sections.push({
      lines: [tip.description],
      actions: [{ label: tip.command.replace(/^\//, ''), command: tip.command }]
    });
  }
  await message.send(
    buildBubble({
      isPrivate,
      bid,
      title: `${artifact.name}（${artifact.gradeName}）`,
      ...(artifact.canRecycle ? { header: [{ label: '回收', command: `/回收 本命物 ${artifact.instanceId}` }] } : {}),
      bar: false,
      sections
    })
  );
});
