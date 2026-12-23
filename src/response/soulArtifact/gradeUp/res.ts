import { withBusinessRecovery } from '@src/response/businessRecovery';
import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { requestRobotBusiness } from '@src/api/bot/robot-business';
import { createBackendRequestContext } from '@src/api/bot/context';
import {
  parseSoulArtifactGradeSynthesisPreview,
  parseSoulArtifactGradeUpgrade,
  type SoulArtifactGradeSynthesisPreview,
  type SoulArtifactGradeUpgradeResponse
} from '@src/api/bot/soul-artifact-grade-upgrade';
import { selects } from '@src/response/config';
import { createQuoteMarkdown, FormatGui } from '@src/utils/messageHelper';
import { Format, onResponse, useEvent } from 'alemonjs';
import { appendMiddlewareAdvice, sendMiddlewareReply } from '@src/response/middlewareReply';
import { adviceRenderer } from '@src/response/feedbackRenderer';
import { buildBubble } from '@src/response/presentation/bubble';
import { confirmBubble } from '@src/response/presentation/presets';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? e.name.startsWith('private.');
  const [, parentNext] = useEvent();
  const match = (e.MessageText?.trim() ?? '').match(/^[!！/#＃]?本命物升品\s*(\d+)?\s*(r1_[0-9a-z_]+)?$/);
  const parsedId = match?.[1] ? Number(match[1]) : undefined;
  const instanceId = parsedId && Number.isSafeInteger(parsedId) ? parsedId : undefined;
  const reference = match?.[2];
  const footer = [{ label: '本命物信息', command: '/本命物信息' }, ...(instanceId ? [{ label: '返回详情', command: `/本命物详情 ${instanceId}` }] : [])];
  const renderResultUnknown = async () => {
    const md = Format.createMarkdown().addText('暂未确认本次升品结果。').addNewline();

    md.addBlockquote(createQuoteMarkdown(['先查看本命物品级和背包材料，暂勿重复升品。'], [{ label: '储物袋 · 本命', command: '/储物袋 本命' }]));
    await message.send(FormatGui({ isPrivate, bid, title: '本命物 · 升品', content: md, footer }));
  };
  const sendSuccess = async (result: SoulArtifactGradeUpgradeResponse) => {
    await message.send(
      buildBubble({
        isPrivate,
        bid,
        title: '本命物 · 升品',
        status: 'done',
        sections: [
          { lines: [`「${result.artifact.name}」升品成功`] },
          { lines: [`品级：${result.previousGradeName} → ${result.newGradeName}`, `消耗：同名${result.previousGradeName} ×${result.consumed}`] }
        ],
        footer
      })
    );
  };
  const loadGradeSynthesisPreview = async (): Promise<SoulArtifactGradeSynthesisPreview | undefined> => {
    try {
      const preview = await requestRobotBusiness(
        e,
        'soul-artifacts.grade-synthesis-preview',
        { instanceId: match?.[1] ?? null },
        parseSoulArtifactGradeSynthesisPreview,
        createBackendRequestContext(e, 'soul-artifacts.grade-synthesis-preview')
      );

      return preview.success && preview.branch === 'business' && preview.data ? preview.data : undefined;
    } catch {
      return undefined;
    }
  };
  const sendSynthesisPreview = async (preview: SoulArtifactGradeSynthesisPreview) => {
    const steps = preview.steps.map(step => `${step.fromGradeName}→${step.toGradeName} ×${step.quantity}`).join('、');
    const consumed = preview.consumed.map(item => `${item.gradeName} ×${item.quantity}`).join('、');

    await message.send(
      confirmBubble({
        isPrivate,
        bid,
        title: '本命物 · 合成升品确认',
        target: [
          `本命物：${preview.name} #${preview.instanceId}`,
          `品级：${preview.previousGradeName} → ${preview.newGradeName}`,
          `升品需要：同名${preview.previousGradeName} ×${preview.requiredQuantity}`,
          `现有可用：同名${preview.previousGradeName} ×${preview.availableQuantity}`,
          `待合成：同名${preview.previousGradeName} ×${preview.missingQuantity}`
        ],
        costs: [`合成：${steps}`, `将消耗：${consumed}`, `合计消耗：${preview.totalQuantity} 件同名本命物`, '确认后立即合成并升品，不可撤销'],
        risks: ['有效期 30 分钟；确认时材料或方案变化需重新预览。'],
        actions: [{ label: '确认合成并升品', command: `/本命物升品 ${preview.instanceId} ${preview.reference}` }],
        back: { label: '返回详情', command: `/本命物详情 ${preview.instanceId}` }
      })
    );
  };
  const renderFailure = adviceRenderer(async reply => {
    const materials = reply.text.match(/^需要 (\d+) 个同名(.+?)本命物，当前只有 (\d+) 个$/);

    if (materials) {
      const [, required, gradeName, available] = materials;
      const preview = await loadGradeSynthesisPreview();

      if (preview) {
        await sendSynthesisPreview(preview);

        return;
      }
      const md = Format.createMarkdown().addText('材料不足').addNewline();

      md.addBlockquote(
        createQuoteMarkdown(
          [
            `需要：同名${gradeName} ×${required}`,
            `可用：${available} 件`,
            '升品材料须同名且同品；其他品级不计入。',
            '已炼化、锁定或上架的本命物不能作为材料。'
          ],
          [{ label: '储物袋 · 本命', command: '/储物袋 本命' }]
        )
      );
      appendMiddlewareAdvice(
        md,
        reply.advice.filter(tip => !(tip.command === '/储物袋 本命' && tip.description.startsWith('需要同名且同品的其他本命物；')))
      );
      await message.send(FormatGui({ isPrivate, bid, title: '本命物 · 升品', content: md, footer }));

      return;
    }
    const recovered = withBusinessRecovery('soul-artifacts.grade-upgrade', reply);
    const buttons = [...recovered.buttons];

    for (const button of [
      { label: '本命物信息', command: '/本命物信息' },
      ...(instanceId ? [{ label: '返回详情', command: `/本命物详情 ${instanceId}` }] : [])
    ]) {
      if (!buttons.some(existing => existing.command === button.command) && !recovered.advice.some(tip => tip.command === button.command)) {
        buttons.push(button);
      }
    }
    await sendMiddlewareReply(e, { ...recovered, title: '本命物 · 升品', buttons }, 'footer');
  });

  if (!match) {
    await renderFailure({ title: '', heading: '', text: '格式错误，请先核对本命物操作用法。', buttons: [], advice: [] });

    return;
  }
  if (reference) {
    const confirmed = await runRobotBusiness(
      e,
      'soul-artifacts.grade-synthesis-confirm',
      { reference },
      parseSoulArtifactGradeUpgrade,
      parentNext,
      renderFailure
    ).catch(async () => {
      await renderResultUnknown();

      return { handled: true as const };
    });

    if (confirmed.handled) {
      return;
    }
    await sendSuccess(confirmed.data);

    return;
  }
  const response = await runRobotBusiness(
    e,
    'soul-artifacts.grade-upgrade',
    { instanceId: match?.[1] ?? null },
    parseSoulArtifactGradeUpgrade,
    parentNext,
    renderFailure
  ).catch(async () => {
    await renderResultUnknown();

    return { handled: true as const };
  });

  if (response.handled) {
    return;
  }
  await sendSuccess(response.data);
});
