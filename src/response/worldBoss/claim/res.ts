import { formatNumber } from '@src/utils/formatHelper';
import { formatGameDate } from '@src/utils/gameTime';
import { useMessage } from '@src/utils/useMessage';
/**
 * 领取凶兽奖励指令
 * 指令：#领取凶兽奖励
 */
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseWorldBossClaimAll } from '@src/api/bot/world-boss-claim';
import { selects } from '@src/response/config';
import { FormatGui } from '@src/utils/messageHelper';
import { Format, onResponse, useEvent } from 'alemonjs';
import { buildBubble } from '@src/response/presentation/bubble';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;

  const [, next] = useEvent();
  const sendFailure = async (text: string) => {
    const md = Format.createMarkdown();

    md.addText(text);
    await message.send(FormatGui({ isPrivate, bid, title: '', content: md }));
  };
  const loaded = await runRobotBusiness(e, 'world-boss.reward-claim', {}, parseWorldBossClaimAll, next, async reply => {
    await sendFailure(reply.text);
  }).catch(async error => {
    await sendFailure(error instanceof Error ? error.message : '领取奖励失败');

    return { handled: true as const };
  });

  if (loaded.handled) {
    return;
  }
  const { items, totalStone, totalCrystal } = loaded.data;
  const lines: string[] = ['✅ 凶兽奖励领取成功'];

  for (const r of items) {
    lines.push(`${formatGameDate(r.bossDate)} · ${r.stageName} · ${r.tierName}`);
    const rewards: string[] = [];

    if (r.spiritStone > 0) {
      rewards.push(`灵石 ×${formatNumber(r.spiritStone)}`);
    }

    if (r.spiritCrystal > 0) {
      rewards.push(`灵晶 ×${formatNumber(r.spiritCrystal)}`);
    }

    lines.push(`→ ${rewards.join('、')}`);
  }

  if (items.length > 1) {
    lines.push('【合计】');
    const totals: string[] = [];

    if (totalStone > 0) {
      totals.push(`灵石 ×${formatNumber(totalStone)}`);
    }

    if (totalCrystal > 0) {
      totals.push(`灵晶 ×${formatNumber(totalCrystal)}`);
    }
    lines.push(totals.join('、'));
  }

  void message.send(
    buildBubble({
      isPrivate,
      bid,
      title: '领取凶兽奖励',
      header: [{ label: '返回', command: '/凶兽' }],
      sections: [{ lines }],
      footer: [{ label: '凶兽信息', command: '/凶兽' }]
    })
  );
});
