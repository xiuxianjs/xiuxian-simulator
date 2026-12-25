import { useMessage } from '@src/utils/useMessage';
/**
 * 凶兽信息指令
 * 指令：#凶兽
 */
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotWorldBossInfo } from '@src/api/bot/world-boss-robot-query';
import { selects } from '@src/response/config';
import type { GuiButton } from '@src/utils/messageHelper';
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
  const loaded = await runRobotBusiness(e, 'world-boss.info', {}, parseRobotWorldBossInfo, next, async reply => {
    await sendFailure(reply.text);
  }).catch(async () => {
    await sendFailure('查询凶兽信息失败，请稍后再试。');

    return { handled: true as const };
  });

  if (loaded.handled) {
    return;
  }
  const info = loaded.data;
  const lines: string[] = [
    `🐉 ${info.bossTitle}·${info.bossName}`,
    `境界档：${info.stageName}`,
    `活动时间：${info.activeTimeDesc}`,
    info.isActive ? '状态：🟢 活动进行中' : '状态：🔴 未开放',
    '【凶兽情报】',
    `凶兽生命：${info.bossHp}`,
    `每日挑战次数：${info.dailyAttempts} 次`,
    `战斗回合数：${info.maxRounds} 回合`
  ];

  if (info.hasInstance) {
    lines.push(
      '【今日战况】',
      `全服总伤害：${info.totalDamage}`,
      `全服总攻击次数：${info.totalAttacks}`,
      `我的伤害：${info.playerDamage}`,
      `我的攻击次数：${info.playerAttacks}`,
      `剩余挑战次数：${info.remainingAttempts} / ${info.dailyAttempts}`
    );

    if (info.playerRank) {
      lines.push(`当前排名：第 ${info.playerRank} 名`);
    }

    if (info.claimableRewardCount > 0) {
      lines.push(`可领取奖励：${info.claimableRewardCount} 份`);
    } else if (info.rewardPendingUntilEnd) {
      lines.push('奖励提醒：你已造成伤害，需待本期活动结束后领取');
    }
  } else {
    lines.push('今日凶兽尚未出现（首位挑战者将唤醒凶兽）', `剩余挑战次数：${info.remainingAttempts} / ${info.dailyAttempts}`);
  }

  const footer: GuiButton[] = [];

  if (info.isActive && info.remainingAttempts > 0) {
    footer.push({ label: '挑战凶兽', command: '/挑战凶兽' });
    if (info.remainingAttempts > 1) {
      footer.push({ label: '打完剩余', command: '/挑战凶兽 全部' });
    }
  }

  footer.push({ label: '凶兽排行', command: '/凶兽排行' });
  footer.push({ label: '凶兽奖励', command: '/凶兽奖励' });
  if (info.claimableRewardCount > 0) {
    footer.push({ label: '领取凶兽奖励', command: '/领取凶兽奖励' });
  }

  void message.send(
    buildBubble({
      isPrivate,
      bid,
      title: '世界凶兽',
      header: [
        { label: '主线', command: '/查看主线' },
        { label: '秘境', command: '/查看秘境' },
        { label: '妖塔', command: '/妖塔' }
      ],
      sections: [{ lines }],
      footer
    })
  );
});
