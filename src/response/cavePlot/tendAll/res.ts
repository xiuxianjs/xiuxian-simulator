import { getBackendCaveView } from '@src/api/bot/cave-command';
import { presentBackendCavePlots } from '../info/res';
import { caveActionLocation } from '../pagination';
import { sendSelfCavePlotPage } from '../render';
import { section } from '@src/response/presentation';
import { backToCompanion } from '@src/response/companion/queryView';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { adviceRenderer } from '@src/response/feedbackRenderer';
import { getCommandBusinessErrorMessage } from '@src/utils/commandError';
import type { RobotMiddlewareReply } from '@src/api/bot/middleware-entry';
import { checkEncounterAfterPanel } from '@src/response/onlineEncounter/afterPanel';
import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseMasterAction } from '@src/api/bot/master-actions';
import { selects } from '@src/response/config';
import { addOptions, FormatGui } from '@src/utils/messageHelper';
import { Format, onResponse, useEvent, type Next } from 'alemonjs';
import { caveRecoveryTips } from '@src/response/caveRecovery';
import { appendMiddlewareAdvice, appendMiddlewareBlocks } from '@src/response/middlewareReply';
import { appendTreasureEffects } from '@src/response/treasureEffects';
import type { GameEvent } from '@src/types/event';
import type { TreasureEffectNotice } from '@src/api/bot/treasure-effects';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const text = (e.MessageText ?? '').trim().replace(/^[/#＃!！]/, '');
  const companion = text.startsWith('一键照料道侣灵田');

  if (companion) {
    await tendCompanion(e, text, next);

    return;
  }
  const title = '一键打理灵田';
  const quote = Format.createMarkdown();
  let treasureEffects: TreasureEffectNotice[] | undefined;

  const location = caveActionLocation(text);
  let settled = false;
  let refreshed: ReturnType<typeof message.send> | undefined;

  try {
    if (!/^一键打理灵田$/.test(location.text)) {
      throw new Error(`使用方法：/${title}`);
    }
    const loaded = await runRobotBusiness(e, 'cave.tend-all', { harvest: false }, (value, uid) => ({ ...parseMasterAction(value), uid }), next);

    if (loaded.handled) {
      return;
    }
    treasureEffects = loaded.data.treasureEffects;
    loaded.data.message
      .split('\n')
      .filter(Boolean)
      .forEach(line => quote.addText(line).addNewline());
    const operation = 'cave.tend-all';
    const lines = loaded.data.message.split('\n');
    const tips = lines.flatMap(line => caveRecoveryTips(operation, line));
    const failedStep = lines.some(line => /^(浇灌|除虫|除草|收割)：/.test(line) && line !== '收割：暂无成熟灵植' && !/^(浇灌|除虫|除草)：\d+ 项$/.test(line));

    if (failedStep && !tips.length) {
      tips.push(...caveRecoveryTips(operation, '操作失败，请稍后重试'));
    }
    settled = !failedStep;
    const uniqueTips = tips.filter((tip, index) => tips.findIndex(other => other.command === tip.command && other.description === tip.description) === index);

    appendMiddlewareAdvice(quote, uniqueTips);
    if (settled) {
      const view = await getBackendCaveView(String(e.UserId), loaded.data.uid).catch(() => null);
      const overview = view?.overview;

      if (overview) {
        refreshed = sendSelfCavePlotPage({
          title: '我的洞府 · 灵药园',
          bid: e.UserId,
          isPrivate: isPrivateEvent(e),
          message,
          page: location.page,
          showOperations: location.showOperations,
          selectedPlotIndex: location.selectedPlotIndex,
          leadText: loaded.data.message,
          treasureEffects,
          plots: presentBackendCavePlots(overview.plots),
          petCareCapacity: overview.petCareCapacity,
          batchActions: overview.batchActions,
          cultivationCostText: overview.cultivationCostText,
          stasisFormation: overview.stasisFormation ?? undefined
        });
      } else {
        quote.addText('灵田刷新失败，请查看当前灵田，无需重复打理。').addNewline();
      }
    }
  } catch (error) {
    const reason = error instanceof Error ? error.message : '操作失败，请稍后重试';

    quote.addText(reason).addNewline();
    // A transport timeout or abort leaves the batch's committed steps unknown.
    // Keep the recovery entry so the player checks the current plots instead of
    // replaying the whole batch.
    const failureTips = caveRecoveryTips('cave.tend-all', reason);

    settled = false;
    if (failureTips.length) {
      quote.addText('本次打理结果未获完整确认，请先核对当前灵田与原回执。').addNewline();
      appendMiddlewareAdvice(quote, failureTips);
    }
  }
  if (refreshed) {
    await checkEncounterAfterPanel(e, 'cave-tend', message, refreshed);

    return;
  }
  addOptions(quote, [
    { label: '我的灵田', command: '/我的灵田' + location.suffix },
    { label: '今日待办', command: '/任务面板 待办' }
  ]);
  const md = Format.createMarkdown().addBlockquote(quote);

  appendTreasureEffects(md, treasureEffects);
  const sent = message.send(FormatGui({ isPrivate: e.isPrivate ?? false, bid: e.UserId, title: `【${title}】`, content: md }));

  if (settled) {
    await checkEncounterAfterPanel(e, 'cave-tend', message, sent);
  } else {
    void sent;
  }
});

function parseCompanionCare(value: unknown) {
  const receipt = parseMasterAction(value);
  const row = value as Record<string, unknown>;
  const ownerId = row.ownerId;

  if (ownerId !== undefined && (!Number.isSafeInteger(ownerId) || Number(ownerId) <= 0)) {
    throw new Error('照料回执不完整');
  }
  const counts = ['water', 'worm', 'weed', 'harvested'] as const;

  for (const key of counts) {
    if (row[key] !== undefined && (!Number.isSafeInteger(row[key]) || Number(row[key]) < 0)) {
      throw new Error('照料回执不完整');
    }
  }

  return {
    ...receipt,
    ownerId: ownerId as number | undefined,
    water: row.water as number | undefined,
    worm: row.worm as number | undefined,
    weed: row.weed as number | undefined,
    harvested: row.harvested as number | undefined
  };
}

async function tendCompanion(e: GameEvent, text: string, next: Next) {
  const [message] = useMessage(e);
  const title = '一键照料道侣灵田';
  const frame = { isPrivate: isPrivateEvent(e), bid: e.UserId, title };
  const harvest = /\s+代收割$/.test(text);
  const scope = harvest ? '范围：浇灌、除虫、除草及成熟灵植代收割。' : '范围：浇灌、除虫、除草。';
  const careOperation = 'cave.companion-tend-all';
  const records = { label: '查看本人灵田记录', command: '/灵田记录' };
  const statusOf = (reason: string) => /上限|次数已尽|次数已用完/.test(reason)
      ? '已达次数上限'
      : /结果未获确认|结果未获完整确认|暂时不可用|失败，请稍后重试|服务.*未配置|待核对/.test(reason)
        ? '结果待核对'
        : '操作未完成';
  const renderFeedback = async (reply: RobotMiddlewareReply) => {
    const status = statusOf(reply.text);
    const md = Format.createMarkdown().addBlockquote(section({ lines: ['状态：' + status + '。', scope, reply.text] }));

    if (reply.quote) {
      md.addNewline().addBlockquote(Format.createMarkdown().addText(reply.quote));
    }
    appendMiddlewareBlocks(md, reply.blocks);
    const tips = reply.advice.length ? reply.advice : caveRecoveryTips(careOperation, reply.text);

    for (const tip of tips) {
      if (tip.command === backToCompanion.command) {
        md.addNewline().addBlockquote(section({ lines: [tip.description] }));
        continue;
      }
      appendMiddlewareAdvice(md, [tip]);
    }
    await message.send(
      FormatGui({
        ...frame,
        content: md,
        footer: [
          [...reply.buttons.filter(button => button.command !== backToCompanion.command), ...(status === '结果待核对' ? [records] : [])],
          [backToCompanion]
        ]
      })
    );
  };

  const expectedOwnerId = Number(/^一键照料道侣灵田\s+([1-9]\d*)(?:\s+代收割)?$/.exec(text)?.[1]);

  if (!Number.isSafeInteger(expectedOwnerId)) {
    await renderFeedback({ title, heading: '', text: '请从「我的道侣」重新选择田主，本次未执行。', buttons: [], advice: [] });

    return;
  }
  try {
    const args = { harvest, expectedOwnerId };
    const loaded = await runRobotBusiness(e, careOperation, args, parseCompanionCare, next, adviceRenderer(renderFeedback), undefined, async error => {
      const reason = getCommandBusinessErrorMessage(error);

      if (reason === undefined) {
        return false;
      }
      await renderFeedback({ title, heading: '', text: reason, buttons: [], advice: [] });

      return true;
    });

    if (loaded.handled) {
      return;
    }
    const { message: receipt, ownerId, treasureEffects, water, worm, weed, harvested } = loaded.data;
    const lines = receipt.split('\n').filter(Boolean);
    const failedSteps = lines.filter(
      line => /^(浇灌|除虫|除草|收割)：/.test(line) && !/^((浇灌|除虫|除草)：\d+ 项|收割：(暂无成熟灵植|当前没有可收割的成熟灵植))$/.test(line)
    );
    const tips = lines.flatMap(line => caveRecoveryTips(careOperation, line));

    if (failedSteps.length && !tips.length) {
      tips.push(...caveRecoveryTips(careOperation, '操作失败，请稍后重试'));
    }
    const uniqueTips = tips.filter((tip, index) => tips.findIndex(other => other.command === tip.command && other.description === tip.description) === index);
    const pending = failedSteps.some(line => statusOf(line) === '结果待核对') || !lines.length;
    const completed =
      [water, worm, weed, harvested].some(count => typeof count === 'number' && count > 0) ||
      lines.some(line => /^(浇灌|除虫|除草)：[1-9]\d* 项$|^结果：收割 [1-9]\d* 块灵田|^收割完成/.test(line));
    const noWork =
      lines.some(line => /灵田无须照料|暂无成熟灵植|当前没有可收割的成熟灵植/.test(line)) ||
      [water, worm, weed, ...(harvest ? [harvested] : [])].every(count => count === 0);
    const details = [...lines];

    for (const [label, count] of [
      ['浇灌', water],
      ['除虫', worm],
      ['除草', weed]
    ] as const) {
      if (count !== undefined && !lines.some(line => line.startsWith(label + '：'))) {
        details.push(label + '：' + count + ' 项');
      }
    }
    const status = pending
      ? '结果待核对'
      : failedSteps.length
        ? completed
          ? '部分完成'
          : statusOf(failedSteps.join('\n'))
        : completed
          ? '照料完成'
          : noWork
            ? '暂无需要照料的项目'
            : '照料回执已返回';
    const md = Format.createMarkdown()
      .addBlockquote(
        section({
          lines: [
            '状态：' + status + '。',
            ...(ownerId ? ['对象：道侣 #' + ownerId] : []),
            scope,
            '奖励归属：协作照料双方可获灵植经验，代收割收益归道侣。',
            '同心值：照料任务每日最多奖励 5 次，实际到账查看道侣任务。'
          ]
        })
      )
      .addNewline()
      .addBlockquote(section({ title: '本次照料结果', lines: details }));

    for (const tip of uniqueTips) {
      if (tip.command === backToCompanion.command) {
        md.addNewline().addBlockquote(section({ lines: [tip.description] }));
        continue;
      }
      appendMiddlewareAdvice(md, [tip]);
    }
    appendTreasureEffects(md, treasureEffects);
    const actions = [
      ...(!harvest && !pending && !uniqueTips.length && !failedSteps.length
        ? [{ label: '照料并代收割', command: `/一键照料道侣灵田 ${expectedOwnerId} 代收割` }]
        : []),
      ...(ownerId ? [{ label: '查看道侣灵田', command: '/查看灵田 ' + ownerId }] : []),
      ...(pending ? [records] : [{ label: '道侣任务', command: '/道侣任务' }])
    ];

    await message.send(FormatGui({ ...frame, content: md, footer: [actions, [backToCompanion]] }));
  } catch {
    await renderFeedback({ title, heading: '', text: '本次照料结果待核对，请查看当前灵田与原回执。', buttons: [], advice: [] });
  }
}
