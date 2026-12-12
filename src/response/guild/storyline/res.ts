import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseGuildStorylineHome } from '@src/api/bot/guild-storyline-actions';
import { selects } from '@src/response/config';
import { createQuoteMarkdown, FormatGui } from '@src/utils/messageHelper';
import { Format, onResponse, useEvent } from 'alemonjs';
import { stageLabels } from './stageLabels';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;
  const [, next] = useEvent();
  const sendFailure = async (text: string) => {
    await message.send(FormatGui({ isPrivate, bid, title: '宗门主线', content: Format.createMarkdown().addText(text) }));
  };
  const loaded = await runRobotBusiness(e, 'guild.storyline-home', {}, parseGuildStorylineHome, next, async reply => {
    await sendFailure(reply.text);
  }).catch(async error => {
    await sendFailure(error instanceof Error ? error.message : '加载宗门主线信息失败');

    return { handled: true as const };
  });

  if (loaded.handled) {
    return;
  }
  const result = {
    code: loaded.data.home.allCleared ? 'ALL_CLEARED' : 'OK',
    data: { guildId: loaded.data.guildId, ...loaded.data.home, claimableStages: loaded.data.claimableStages }
  };
  const md = Format.createMarkdown();

  md.addText(`${result.data.guildName} · ${result.data.guildLevel}级`).addNewline();
  const state = result.data.continuousView;
  const showRewards = /\s+奖励$/u.test((e.MessageText ?? '').trim());

  if (state) {
    const { allCleared, canChallenge } = result.data;
    const progress = `进度：已通关 ${state.stagesCleared}/${state.stageCount}`;
    const summary = [
      allCleared ? progress : `${progress}，今日已通关 ${state.dailyStagesCleared}/${state.dailyEndStage - state.dailyStartStage + 1}`,
      `次数：今日剩余 ${Math.max(0, result.data.personalAttemptsLimit - result.data.personalAttemptsUsed)}/${result.data.personalAttemptsLimit}`,
      state.participationDone ? '状态：今日参与已完成' : '状态：今日参与待完成，贡献＋50，最多增加15日活'
    ];

    if (state.replayStage !== undefined) {
      if (state.dailyAdvanceComplete) {
        summary.push(`下一关：第${result.data.stageIndex}关，明日00:00开启`);
      }
      if (state.replayBossHp) {
        summary.push(`关卡：第${state.replayStage}关重打`, `共享血量：${state.replayBossHp.remaining}/${state.replayBossHp.max}`);
      } else if (canChallenge) {
        summary.push(`状态：可重打第${state.replayStage}关`);
      }
      if (!canChallenge) {
        summary.push('状态：今日次数已用完，明日00:00恢复');
      }
    } else if (allCleared) {
      summary.push('状态：宗门主线已全部通关');
    } else {
      summary.push(`关卡：第${result.data.stageIndex}关 ${result.data.stageName}`, `血量：${result.data.bossRemainingHp}/${result.data.bossMaxHp}`);
    }
    const buttons = canChallenge
      ? [{ label: state.replayStage === undefined ? '挑战' : `重打第${state.replayStage}关`, command: '/宗门主线挑战' }]
      : [];

    if (state.stageRewards) {
      const rewards = state.stageRewards;
      const claims = rewards.filter(item => item.state === 'claimable');
      const total = claims.reduce((sum, item) => sum + item.spiritCrystal, 0);
      const rewardLine = claims.length ? `奖励：第${stageLabels(claims.map(item => item.stage))}关可领，共${total}灵晶` : '奖励：当前无可领取关卡';
      const claimButtons = claims.length ? [{ label: '一键领取', command: '/领取宗门主线奖励' }] : [];

      if (showRewards) {
        const lines = [rewardLine];

        for (const [state, label] of [
          ['claimed', '已领'],
          ['locked', '未解锁']
        ]) {
          const stages = rewards.filter(item => item.state === state).map(item => item.stage);

          if (stages.length) { lines.push(`状态：第${stageLabels(stages)}关${label}`); }
        }
        if (claims.length) {
          lines.push(`指令：/领取宗门主线奖励 第${claims[0].stage}关`);
          claimButtons.push({ label: `领取第${claims[0].stage}关`, command: `/领取宗门主线奖励 第${claims[0].stage}关` });
        }
        md.addBlockquote(createQuoteMarkdown(lines, claimButtons));
      } else {
        md.addBlockquote(createQuoteMarkdown(summary, buttons));
        md.addBlockquote(createQuoteMarkdown([rewardLine], [...claimButtons, { label: '奖励明细', command: '/宗门主线 奖励' }]));
      }
      await message.send(
        FormatGui({
          isPrivate,
          bid,
          title: showRewards ? '宗门主线 · 奖励' : '宗门主线',
          content: md,
          footer: showRewards
            ? [{ label: '返回宗门主线', command: '/宗门主线' }]
            : [
                { label: '记录', command: '/宗门主线记录' },
                { label: '宗门日常', command: '/宗门日常' }
              ]
        })
      );

      return;
    }
    md.addBlockquote(createQuoteMarkdown(summary, buttons));
    const rewards = state.milestones.map(item => {
      const status = item.state === 'claimable' ? `可领 ${item.spiritCrystal} 灵晶` : item.state === 'claimed' ? '已领' : '未解锁';

      return `第${item.stage}关 · ${status}`;
    });
    const claims = state.milestones.filter(item => item.state === 'claimable');

    md.addBlockquote(
      createQuoteMarkdown(
        rewards,
        claims.length
          ? [
              { label: '一键领取', command: '/领取宗门主线奖励' },
              ...claims.map(item => ({ label: `领取第${item.stage}关`, command: `/领取宗门主线奖励 ${item.slot}` }))
            ]
          : []
      )
    );
    await message.send(
      FormatGui({
        isPrivate,
        bid,
        title: '宗门主线',
        content: md,
        footer: [
          { label: '记录', command: '/宗门主线记录' },
          { label: '宗门日常', command: '/宗门日常' }
        ]
      })
    );

    return;
  }
  if (result.code === 'ALL_CLEARED') {
    md.addText('今日四关已全通').addNewline();
  }
  md.addBlockquote(
    createQuoteMarkdown(
      [
        `第${result.data.stageIndex}关 ${result.data.stageName}${result.data.isElite ? '（精英）' : ''}`,
        `血量：${result.data.bossRemainingHp}/${result.data.bossMaxHp} · 本关累计推进 ${result.data.totalDamage}`,
        ...(result.data.retryBuffText ? [result.data.retryBuffText] : []),
        `个人次数：${result.data.personalAttemptsUsed}/${result.data.personalAttemptsLimit}`,
        `今日个人伤害：${result.data.personalDamage}`,
        `参与点：${result.data.personalParticipation}（不可兑换）· 有效挑战 ${result.data.personalEffectiveChallenges}`
      ],
      result.data.canChallenge ? [{ label: '挑战', command: '/宗门主线挑战' }] : []
    )
  );
  if (result.data.participationRewardContribution !== undefined) {
    md.addBlockquote(
      createQuoteMarkdown(
        [
          `每日首次有效挑战：贡献＋${result.data.participationRewardContribution}，日活已满仍可获得`,
          ...(result.data.allCleared
            ? ['今日已全通，无法继续挑战；可核对关卡奖励和宗门日活奖励']
            : !result.data.canChallenge
              ? ['今日挑战次数已用尽，可核对记录和宗门日活奖励']
              : []),
          '换宗门不重复领取；后续挑战继续推进全宗进度'
        ],
        [{ label: '宗门日常', command: '/宗门日常' }]
      )
    );
  }
  if (result.data.hasClaimableStages) {
    md.addBlockquote(
      createQuoteMarkdown(
        [`可领取关卡：${result.data.claimableStagesText}`, '关卡灵晶每人每关仅可领取一次'],
        [
          { label: '一键领取', command: '/领取宗门主线奖励' },
          ...result.data.claimableStages.map(stageIndex => ({ label: `第${stageIndex}关`, command: `/领取宗门主线奖励 ${stageIndex}` }))
        ]
      )
    );
  }
  void message.send(FormatGui({ isPrivate, bid, title: '宗门主线', content: md, footer: [{ label: '记录', command: '/宗门主线记录' }] }));
});
