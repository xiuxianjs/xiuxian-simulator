import { cultivationExperienceLines } from '@src/response/presentation/cultivation-experience';
import { appendCompactTreasureEffects, compactTreasureEffects } from '@src/response/treasureEffects';
import { loadFinalBusiness } from '@src/response/finalBusiness';
import { useEvent } from 'alemonjs';
import { parseMeditationEndBubble, type MeditationEndBubble } from '@src/api/bot/meditation';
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

  const business = await loadFinalBusiness(e, next, 'meditation.end', { bubbleOnly: true }, parseMeditationEndBubble);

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

  const summary = data.summary;
  const lines = summary
    ? [`已修炼 ${data.elapsedText}`, ...cultivationExperienceLines(summary), `累计真气：${summary.totalQi}`, `加速费用：${summary.boostCost} 灵石`]
    : legacySettlementLines(data);

  if (summary && data.experienceCapReached) {
    lines.push('已达到当前境界的修为积累上限。');
  }
  if (data.rewardNotice) {
    lines.push(data.rewardNotice);
  }

  const receipt = Format.createMarkdown();

  receipt.addText(lines.join('\n'));
  if (summary?.effects.length) {
    receipt.addNewline().addNewline().addBold('本轮加成').addNewline().addText(summary.effects.join('\n'));
  }
  if (!summary) {
    appendCompactTreasureEffects(receipt, data.treasureEffects);
  }
  if (await sendOnboardingFollowup(e, business, '闭关结束', receipt)) {
    return;
  }

  const sections: BubbleSection[] = [{ lines }];

  if (summary?.effects.length) {
    sections.push({ title: '本轮加成', lines: summary.effects });
  }
  if (!summary) {
    for (const line of compactTreasureEffects(data.treasureEffects)) {
      sections.push({ lines: [line] });
    }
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

function legacySettlementLines(data: MeditationEndBubble): string[] {
  if (!('qiGained' in data)) {
    throw new Error('出关回执缺少收益明细');
  }

  const lines: string[] = [
    `已修炼 ${data.elapsedText}`,
    `累计修为：${data.creditedExperience ?? data.expGained}`,
    `累计真气：${data.qiGained}`
  ];

  if (data.experienceCapReached) {
    lines.push('已达到当前境界的修为积累上限。');
  }
  if (data.boost) {
    lines.push(`加速费用：${data.boost.consumedStone} 灵石`);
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
    for (const talisman of data.talismanUses) {
      lines.push(`其中「符箓」${talisman.name}：修为 +${talisman.experience}`);
    }
  }

  return lines;
}
