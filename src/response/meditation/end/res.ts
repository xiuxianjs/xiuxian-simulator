import { appendTreasureEffects } from '@src/response/treasureEffects';
import { loadFinalBusiness } from '@src/response/finalBusiness';
import { useEvent } from 'alemonjs';
import { parseMeditationEnd } from '@src/api/bot/meditation';
import { useMessage } from '@src/utils/useMessage';
/**
 * 闭关结束指令处理器
 * 指令：/出关
 *
 * 结束闭关，按已闭关时间结算真气与修为
 */

import App from '@src/response-apps/meditation/end/app';
import { createBackendRequestContext } from '@src/api';
import { selects } from '@src/response/config';
import { buildBubble, type BubbleSection } from '@src/response/presentation';
import { Format, onResponse } from 'alemonjs';
import { sendOnboardingFollowup } from '@src/response/onboarding/followup';

export default onResponse(selects, async e => {
  const [, next] = useEvent();
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;

  const sendText = async (text: string) => {
    await message.send(
      buildBubble({
        isPrivate,
        bid,
        title: '闭关',
        status: 'fail',
        sections: [{ lines: [text] }]
      })
    );
  };

  const business = await loadFinalBusiness(e, next, 'meditation.end', {}, parseMeditationEnd);

  if (business.handled) {
    return;
  }
  const uid = e.uid as number;
  const result = await App({ load: business.load, uid, bid, messageText: e.MessageText, request: createBackendRequestContext(e) });

  if (result.code === 'LOAD_FAILED') {
    await sendText(result.data.message);

    return;
  }

  const { data } = result;

  if (!data.success) {
    await sendText(data.message);

    return;
  }

  const lines: string[] = [
    `已修炼 ${data.elapsedText}`,
    `本次获得修为 ${data.normalExperienceGained ?? data.creditedExperience ?? data.expGained ?? 0}`,
    `本次获得真气 ${data.qiGained ?? 0}`
  ];

  if (data.experienceCapReached) {
    lines.push('已达到当前境界的修为积累上限。');
  }
  if (data.boost) {
    lines.push(`本次加速费用 ${data.boost.consumedStone} 灵石`);
    if (data.boost.refundedStone > 0) {
      lines.push(`历史预付退回：${data.boost.refundedStone}灵石`);
    }
  }
  if (data.bonusLines?.length) {
    const bonusLines = data.bonusLines.map(line => {
      const bonus = line
        .replace(/[（(]已计入\s*(\d+)[）)]/g, ' · 修为 +$1')
        .replace(/[（(][^（）()]*[）)]/g, '')
        .trim();

      return `· ${bonus}`;
    });

    lines.push('**本轮加成**', ...bonusLines);
  }
  if (data.talismanUses?.length) {
    lines.push('**闭关符箓**');
    for (const talisman of data.talismanUses) {
      lines.push(`· ${talisman.name}\u3000扣 ${talisman.consumedUses} 次 · 剩 ${talisman.remainingUses} 次 · 修为 +${talisman.experience}`);
    }
    lines.push('符箓修为已计入本次获得修为。');
  }
  if (data.rewardNotice) {
    lines.push(data.rewardNotice);
  }

  const receipt = Format.createMarkdown();

  receipt.addText(lines.join('\n'));
  appendTreasureEffects(receipt, data.treasureEffects);
  if (await sendOnboardingFollowup(e, business, '闭关结束', receipt)) {
    return;
  }

  const sections: BubbleSection[] = [{ lines }];

  for (const notice of data.treasureEffects ?? []) {
    sections.push({
      lines: [notice.description, ...notice.benefits.map(benefit => ({ bold: benefit }))]
    });
  }

  await message.send(
    buildBubble({
      isPrivate,
      bid,
      title: '闭关结束',
      sections,
      footer: [{ label: '继续闭关', command: '闭关' }]
    })
  );
});
