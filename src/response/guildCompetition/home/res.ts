import { formatGameTime } from '@src/utils/gameTime';
import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseCompetitionHome } from '@src/api/bot/competition-read-projections';
import { selects } from '@src/response/config';
import type { GuiButton } from '@src/utils/messageHelper';
import { addOptions, createQuoteMarkdown, FormatGui } from '@src/utils/messageHelper';
import { Format, onResponse, useEvent } from 'alemonjs';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;

  const [, next] = useEvent();
  const sendFailure = async (text: string) => {
    await message.send(
      FormatGui({
        isPrivate,
        bid,
        title: '宗门大比',
        content: Format.createMarkdown().addText('状态：加载失败').addNewline().addText(text),
        footer: [[{ label: '刷新', command: '/宗门大比' }], [{ label: '返回宗门', command: '/我的宗门' }]]
      })
    );
  };
  const loaded = await runRobotBusiness(e, 'competition.home', {}, parseCompetitionHome, next, async reply => {
    await sendFailure(reply.text);
  }).catch(async error => {
    await sendFailure(error instanceof Error ? error.message : '获取宗门大比信息失败');

    return { handled: true as const };
  });

  if (loaded.handled) {
    return;
  }
  const { config: cfg, view, hasGuild, guildId, guildName, guildLevel, team, teamStatusName, roster, knockoutInfo, oddsInfo, topTeams } = loaded.data;

  const md = Format.createMarkdown();

  md.addBlockquote(Format.createMarkdown().addText(`当前阶段：${view.phaseName}`));

  if (hasGuild) {
    const state = team ? teamStatusName : loaded.data.previousSeason ? '下一届未报名' : '未报名';
    const summary = [`${guildName}（等级${guildLevel}） · #${guildId}`, '状态：' + state];

    if (view.showSignupCount) {
      summary.push('报名宗门数：' + loaded.data.signupGuildCount);
    }
    if (!team && view.canApply) {
      summary.push('报名条件：宗门等级达到2级');
    }
    md.addBlockquote(createQuoteMarkdown(summary, view.canApply ? [{ label: '报名', command: '/宗门大比报名' }] : []));
  } else {
    md.addText('你还未加入宗门').addNewline();
  }
  const previous = loaded.data.previousSeason;

  if (previous) {
    md.addBlockquote(
      createQuoteMarkdown([
        `上一届（${previous.competitionId}）：${previous.message}`,
        `参赛状态：${previous.teamStatusName}｜积分：${previous.score}`,
        ...previous.slots.map(slot => `${slot.position}号位：${slot.name}`)
      ])
    );
    md.addBold('下一届赛程').addNewline();
  }
  const schedule = [
    ['报名', cfg.registrationStartTime, cfg.registrationEndTime],
    ['淘汰赛', cfg.knockoutStartTime, cfg.knockoutEndTime],
    ['晋级赛', cfg.promotionStartTime, cfg.bettingEndTime],
    ['结算', cfg.settlementTime]
  ];

  md.addBlockquote(
    createQuoteMarkdown(schedule.flatMap(([label, start, end]) => [label + ' · ' + formatGameTime(start), ...(end ? ['截止 · ' + formatGameTime(end)] : [])]))
  );

  if (!hasGuild) {
    await message.send(
      FormatGui({
        isPrivate,
        bid,
        title: '宗门大比',
        header: [
          { label: '灵脉攻防战', command: '/灵脉攻防战' },
          { label: '通天塔', command: '/通天塔' }
        ],
        content: md,
        footer: [[{ label: '刷新', command: '/宗门大比' }], [{ label: '查看宗门列表', command: '/宗门列表' }]]
      })
    );

    return;
  }

  if (team) {
    if (view.showRoster && roster) {
      md.addNewline();
      const actions: { label: string; command: string }[] = [];

      if (roster.canAdd) {
        actions.push({ label: '添加', command: '/添加宗门大比成员' });
      }
      if (roster.canClear) {
        actions.push({ label: '清空', command: '/清空宗门大比队伍' });
      }
      md.addBold('参赛成员 · ' + roster.slots.filter(Boolean).length + '/6');
      addOptions(md, actions);
      for (let i = 0; i < 6; i++) {
        const position = i + 1;
        const slot = roster.slots[i];

        if (slot) {
          const homeBtns: { label: string; command: string }[] = [{ label: '查看', command: `/查看信息 ${slot.userId}` }];

          if (slot.canMoveUp) {
            homeBtns.push({ label: '上移', command: `/调整宗门大比位置 ${position} ${position - 1}` });
          }

          if (slot.canMoveDown) {
            homeBtns.push({ label: '下移', command: `/调整宗门大比位置 ${position} ${position + 1}` });
          }

          if (slot.canRemove) {
            homeBtns.push({ label: '移除', command: `/移除宗门大比成员 ${position}` });
          }

          md.addText(`${position} ${slot.name} · #${slot.userId}`);
          addOptions(md, homeBtns);
        } else {
          md.addText(`${position} 空`);
          md.addNewline();
        }
      }

      md.addNewline();
    }

    if (view.showResults && topTeams) {
      md.addText('晋级赛结果');
      md.addNewline();

      if (topTeams.length === 0) {
        md.addBlockquote(Format.createMarkdown().addText('暂无晋级赛结果'));
      } else {
        for (const t of topTeams) {
          md.addBlockquote(Format.createMarkdown().addText(`第${t.rank}名：${t.guildName}（胜场：${t.wins}）`));
        }
      }

      md.addNewline();
    }

    if (view.showKnockout && knockoutInfo) {
      md.addBlockquote(
        addOptions(
          Format.createMarkdown()
            .addText(`当前积分：${knockoutInfo.score}，剩余挑战次数：${knockoutInfo.remain}`)
            .addNewline()
            .addText(`当前排名：第${knockoutInfo.rank}名`)
            .addNewline()
            .addText(knockoutInfo.diffToPrevText),
          view.canChallenge ? [{ label: '参与挑战', command: '/可挑战宗门列表' }] : []
        )
      );
    }

    if (view.showOdds && oddsInfo) {
      const { items: oddsItems } = oddsInfo;

      if (oddsItems.length > 0) {
        md.addNewline();
        md.addText('当前赔率');
        md.addNewline();

        for (const item of oddsItems) {
          const it = item;

          const actions =
            it.action === 'BET'
              ? [{ label: '押注', command: `/押注宗门大比 ${it.guildId}` }]
              : it.action === 'FOLLOW'
                ? [{ label: '追投', command: '/追投宗门大比' }]
                : [];

          md.addBlockquote(createQuoteMarkdown([`${it.guildName}(${it.guildId}): ${Number(it.odds).toFixed(2)}`], actions));
        }

        md.addNewline();
      }
    }
  }

  const footer: GuiButton[] = [];

  md.addNewline();

  if (view.showPromotionTeams) {
    footer.push({ label: '晋级赛队伍', command: '/查看晋级赛队伍' });
  }

  footer.push({ label: '战斗记录', command: '/宗门大比战斗记录 1' });

  md.addNewline();
  footer.push({ label: '押注记录', command: '/查看押注记录' });
  footer.push({ label: '领取奖励', command: '/领取宗门大比奖励' });

  await message.send(
    FormatGui({
      isPrivate,
      bid,
      title: '宗门大比',
      header: [
        { label: '灵脉攻防战', command: '/灵脉攻防战' },
        { label: '通天塔', command: '/通天塔' },
        { label: '妖塔', command: '/妖塔' }
      ],
      content: md,
      footer: [
        footer,
        [
          { label: '刷新', command: '/宗门大比' },
          { label: '返回宗门', command: '/我的宗门' }
        ]
      ]
    })
  );
});
