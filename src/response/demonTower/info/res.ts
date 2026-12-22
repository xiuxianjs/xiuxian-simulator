import { useMessage } from '@src/utils/useMessage';
/**
 * 妖塔信息指令
 * 指令：#妖塔
 */
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseDemonTowerInfo } from '@src/api/bot/demon-tower-info-query';
import { selects } from '@src/response/config';
import type { GuiButton } from '@src/utils/messageHelper';
import { onResponse, useEvent } from 'alemonjs';
import { buildBubble } from '@src/response/presentation/bubble';
import type { BubbleSection } from '@src/response/presentation/sections';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;
  const [, next] = useEvent();
  const loaded = await runRobotBusiness(e, 'demon-tower.info', {}, parseDemonTowerInfo, next);

  if (loaded.handled) {
    return;
  }
  const result = loaded.data;

  if (!result.access.ok || !result.info) {
    void message.send(
      buildBubble({
        isPrivate,
        bid,
        title: '妖塔',
        sections: [{ lines: [`筑基后期及以上方可开启妖塔，当前境界：${result.access.realmName}`] }],
        footer: [{ label: '我的境界', command: '/我的境界' }]
      })
    );

    return;
  }
  const d = result.info;
  const sections: BubbleSection[] = [];

  if (!d.hasStarted) {
    sections.push({
      lines: [
        '今日尚未开始闯塔',
        `可扫荡层数：${d.sweepableLayersText}`,
        `你的战力✊${d.userPower}`,
        `第${d.targetLayer}层：1🌟✊${d.monsterPower.star1} 、 2🌟✊${d.monsterPower.star2} 、 3🌟✊${d.monsterPower.star3}`
      ]
    });
    if (d.showSweepButton) {
      sections.push({ lines: [`使用「妖塔扫荡」可快速跳过前 ${d.sweepableLayers} 层`] });
    }
  } else if (d.isFinished) {
    sections.push({
      lines: [
        '今日闯塔已结束',
        `最终进度：第 ${d.currentLayer} 层 第 ${d.currentStage} 关`,
        `累计星数：${d.cumulativeStars}🌟`,
        `获得积分：${d.totalScore} | 获得灵石：${d.totalSpiritStone}`,
        `你的战力✊${d.userPower}`
      ]
    });
  } else {
    sections.push({
      lines: [
        `当前进度：第 ${d.currentLayer} 层 第 ${d.currentStage} 关`,
        `本层星数：${d.currentLayerStars}🌟 / 9🌟`,
        `累计星数：${d.cumulativeStars}🌟`,
        `已获积分：${d.totalScore} | 已获灵石：${d.totalSpiritStone}`
      ]
    });
    sections.push({
      lines: [
        `你的战力✊${d.userPower}`,
        `第${d.targetLayer}层怪物战力`,
        `1🌟✊${d.monsterPower.star1}、2🌟✊${d.monsterPower.star2}、3🌟✊${d.monsterPower.star3}`
      ]
    });
    sections.push({ lines: [`当前Buff：${d.buffText}`] });
    sections.push({ lines: [`三星条件：${d.conditionLabel}`] });
  }

  if (d.recordedLayers > 0) {
    sections.push({
      lines: [
        '── 历史最高 ──',
        `推进至第 ${d.maxRecordedLayer} 层`,
        `历史累计最高星数：${d.totalBestStars}🌟`,
        `满星层数：${d.fullStarLayers} / ${d.recordedLayers}`
      ]
    });
  }

  sections.push({ lines: [`里程碑：已领取 ${d.milestones.claimedCount} / ${d.milestones.totalCount}`] });
  if (d.milestones.next) {
    sections.push({ lines: [`下个里程碑：${d.milestones.next.stars}🌟 → +${d.milestones.next.score} 积分`] });
  }

  const challengeFooter: GuiButton[] = [];
  const actionFooter: GuiButton[] = [];

  if (d.showChallengeButtons) {
    challengeFooter.push({ label: '挑战1🌟', command: '/妖塔挑战 1' });
    challengeFooter.push({ label: '挑战2🌟', command: '/妖塔挑战 2' });
    challengeFooter.push({ label: '挑战3🌟', command: '/妖塔挑战 3' });
  }

  if (d.showSweepButton) {
    actionFooter.push({ label: '一键扫荡', command: '/妖塔扫荡' });
  }

  if (d.showResetButton) {
    actionFooter.push({ label: '重置', command: '/妖塔重置' });
  }

  actionFooter.push({ label: '排行', command: '/妖塔排行榜' });
  const footerRows: GuiButton[][] = [];

  if (challengeFooter.length > 0) {
    footerRows.push(challengeFooter);
  }

  if (actionFooter.length > 0) {
    footerRows.push(actionFooter);
  }

  void message.send(
    buildBubble({
      isPrivate,
      bid,
      title: '妖塔',
      header: [
        { label: '主线', command: '/查看主线' },
        { label: '秘境', command: '/查看秘境' },
        { label: '凶兽', command: '/凶兽' }
      ],
      sections,
      footer: footerRows
    })
  );
});
