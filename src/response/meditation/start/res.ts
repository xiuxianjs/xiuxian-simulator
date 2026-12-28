import { cultivationExperienceLines } from '@src/response/presentation/cultivation-experience';
import { getCommandErrorMessage } from '@src/utils/commandError';
import { loadFinalBusiness } from '@src/response/finalBusiness';
import { useEvent } from 'alemonjs';
import { parseMeditationBoostOptions, parseMeditationStartBubble } from '@src/api/bot/meditation';
import { useMessage } from '@src/utils/useMessage';
/**
 * 闭关指令处理器
 * 指令：/闭关
 *
 * - 未闭关时：开始闭关
 * - 已闭关时：查看闭关进度
 */

import { createBackendRequestContext } from '@src/api';
import App from '@src/response-apps/meditation/start/app';
import { selects } from '@src/response/config';
import { buildBubble, type BubbleAction } from '@src/response/presentation';
import { onResponse, logger } from 'alemonjs';

export default onResponse(selects, async e => {
  const [, next] = useEvent();
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;

  const rawText = (e.MessageText ?? '').trim();
  const boostMatch = rawText.match(/^(?:[!！/#＃])?闭关\s+灵石\s+(\d+)$/);

  if (boostMatch || /^(?:[!！/#＃])?(?:闭关|打坐)加速$/.test(rawText)) {
    const options = await loadFinalBusiness(e, next, 'meditation.boost-options', {}, parseMeditationBoostOptions);

    if (options.handled) {
      return;
    }
    let data: ReturnType<typeof parseMeditationBoostOptions>;

    try {
      data = await options.load();
    } catch (error) {
      logger.error('[闭关加速] 错误:', { requestId: createBackendRequestContext(e)?.requestId, error });
      await message.send(
        buildBubble({
          isPrivate,
          bid,
          title: '闭关灵石加速',
          status: 'fail',
          sections: [{ lines: [getCommandErrorMessage(error)] }]
        })
      );

      return;
    }
    const actions: BubbleAction[] = [
      {
        label: data.autoEnabled ? '关闭加速' : '开启加速',
        command: `配置闭关自动加速 ${data.autoEnabled ? '关闭' : '开启'}`
      }
    ];

    await message.send(
      buildBubble({
        isPrivate,
        bid,
        title: '闭关灵石加速',
        sections: [
          {
            lines: [
              `自动加速：${data.autoEnabled ? '开启' : '关闭'}`,
              `效果：修为与真气效率 ×${data.multiplier}`,
              `费用：每个有效的 15 分钟周期 ${data.pricePerInterval} 灵石，出关时扣除`,
              '余额用完后按普通效率结算。',
              ...(!data.enabled ? ['灵石加速暂不可用，仍可普通闭关。'] : [])
            ],
            actions
          }
        ],
        footer: [
          [
            { label: '闭关', command: '/闭关' },
            { label: '我的设置', command: '/我的设置' }
          ]
        ]
      })
    );

    return;
  }

  // Old saved exploration buttons must never start a new cultivation session.
  const legacyDestination = (e.MessageText ?? '')
    .trim()
    .match(/^(?:[!！/#＃])?闭关\s+(.+)$/)?.[1]
    ?.trim();

  if (legacyDestination && !boostMatch) {
    await message.send(
      buildBubble({
        isPrivate,
        bid,
        title: '探索秘境',
        sections: [{ lines: ['整装出发，前往秘境。'] }],
        footer: [{ label: '前往秘境', command: `/探索秘境 ${legacyDestination}` }]
      })
    );

    return;
  }

  const business = await loadFinalBusiness(e, next, 'meditation.start', { bubbleOnly: true, boostHours: Number(boostMatch?.[1] ?? 0) }, parseMeditationStartBubble);

  if (business.handled) {
    return;
  }
  const uid = e.uid as number;
  const result = await App({ load: business.load, uid, bid, messageText: e.MessageText, request: createBackendRequestContext(e) });

  if (result.code === 'LOAD_FAILED') {
    await message.send(
      buildBubble({
        isPrivate,
        bid,
        title: '闭关修炼',
        status: 'fail',
        sections: [{ lines: [result.data.message] }]
      })
    );

    return;
  }

  const { data } = result;

  if (!data.success) {
    const repeatMsg = data.message;
    const actions: BubbleAction[] = data.button && data.buttonText ? [{ label: data.buttonText, command: data.button }] : [];

    await message.send(
      buildBubble({
        isPrivate,
        bid,
        title: '闭关修炼',
        status: 'fail',
        sections: [{ lines: [repeatMsg], actions: actions.length ? actions : undefined }],
        footer: [
          [
            { label: '出关', command: '/出关' },
            { label: '灵石加速', command: '/闭关加速' }
          ]
        ]
      })
    );

    return;
  }

  const accelerated = data.boost?.enabled === true;
  const insight = data.insightChanceText ? ` · ${data.insightChanceText}` : '';
  const lines = [`已修炼 ${data.elapsedText}${insight}`];
  const summary = data.summary;

  if (summary) {
    lines.push(...cultivationExperienceLines(summary, '预计'), `预计累计真气：${summary.totalQi}`, `预计加速费用：${summary.boostCost} 灵石`);
    if (summary.effects.length) {
      lines.push('**本轮加成**', ...summary.effects);
    } else if (accelerated) {
      lines.push(`「加速」灵石：修为与真气效率 ×${data.boost?.multiplier}`);
    }
  } else {
    lines.push(`预计收益：修为 ${data.expSoFar ?? 0} · 真气 ${data.qiSoFar ?? 0}`);
    if (data.boost) {
      lines.push(`预计加速费用：${data.boost.estimatedCharge ?? 0} 灵石`);
    }
  }

  await message.send(
    buildBubble({
      isPrivate,
      bid,
      title: accelerated ? '闭关中 · 灵石加速' : '闭关中',
      sections: [{ lines, actions: [{ label: '出关领取', command: '出关' }] }]
    })
  );
});
