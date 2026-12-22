import { useMessage } from '@src/utils/useMessage';
/**
 * 查看月度排名奖励
 */
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotMonthlyRewards } from '@src/api/bot/ranking-robot-query';
import { sendFifthLayerLockedPage } from '@src/response/access/fifthLayer';
import { selects } from '@src/response/config';
import type { GuiButton } from '@src/utils/messageHelper';
import { FormatGui } from '@src/utils/messageHelper';
import { buildBubble } from '@src/response/presentation/bubble';
import { Format, onResponse, useEvent } from 'alemonjs';
const response = onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;

  try {
    const loaded = await runRobotBusiness(e, 'ranking.monthly-rewards', {}, parseRobotMonthlyRewards, next);

    if (loaded.handled) {
      return;
    }
    const result = loaded.data;

    if (result.code === 'LOCKED') {
      sendFifthLayerLockedPage({ bid, isPrivate, message, title: '月度排名奖励', realmName: result.realmName });

      return;
    }

    if (result.code === 'INVALID_USER') {
      const md = Format.createMarkdown();

      md.addText('你还未踏入修仙之路');

      void message.send(FormatGui({ isPrivate, bid, title: '', content: md }));

      return;
    }

    if (result.code === 'TOWER_CLOSED') {
      const md = Format.createMarkdown();

      md.addText(result.message);

      void message.send(FormatGui({ isPrivate, bid, title: '', content: md }));

      return;
    }

    const sections: { title?: string; lines: string[]; actions?: { label: string; command: string }[] }[] = [];
    const rankingLine = result.data.currentRank > result.data.maxRank ? '当前排名：未上榜' : `当前排名：第 ${result.data.currentRank} 名`;
    const bestLine =
      result.data.bestRank && result.data.bestRank <= result.data.maxRank ? `本月最高排名：第 ${result.data.bestRank} 名` : '本月最高排名：未上榜';

    sections.push({ title: '月度排名奖励', lines: [rankingLine, bestLine, ...result.data.statusLines, '【 奖励档位 】'] });

    for (const reward of result.data.rewards) {
      const lines = [reward.rangeText];
      let actions: { label: string; command: string }[] | undefined;

      if (reward.state === 'CLAIMABLE') {
        actions = [{ label: '可领取', command: `/领取月度奖励 ${reward.id}` }];
      } else if (reward.state === 'CLAIMED') {
        lines.push('✅ 已领取');
      } else {
        lines.push('未达成');
      }
      if (reward.rewardTexts.length > 0) {
        lines.push(reward.rewardTexts.join('、'));
      }
      sections.push({ lines, actions });
    }

    sections.push({ lines: ['💡月度奖励基于本月达到的最高排名'] });

    const footer: GuiButton[] = [];

    if (result.data.hasClaimableReward) {
      footer.push({ label: '全部领取', command: '/领取月度奖励 全部' });
    }
    footer.push({ label: '首通奖励', command: '/首通排名奖励' });
    footer.push({ label: '通天塔', command: '/通天塔' });

    void message.send(buildBubble({ isPrivate, bid, title: '', sections, footer }));
  } catch {
    const md = Format.createMarkdown();

    md.addText('查看月度排名奖励失败，请稍后再试或联系运营。');

    void message.send(FormatGui({ isPrivate, bid, title: '', content: md }));
  }
});

export default response;
