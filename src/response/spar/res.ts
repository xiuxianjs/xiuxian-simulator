import { trackSpar } from '@src/analytics';
import { parseTargetSuggestions, targetSuggestionsBubble } from '@src/response/targetSuggestions';
import { fishingBlessingSuffix } from '@src/response/fishing/blessingNote';
import { commandText } from '@src/utils/commandPrefix';
import { markdownButtonLabel } from '@src/utils/buttonLabel';
import { appendTreasureEffects } from '@src/response/treasureEffects';
import { BattleFormatGui } from '@src/utils/battleMemoryMessage';
import { useMessage } from '@src/utils/useMessage';
/**
 * 比试
 * 指令：比试 [玩家UID/@目标]
 *
 * 消耗：10 元力/次
 * 每日上限：10 次
 * 奖励：胜利获得 14 修为，失败获得 10 修为；每次获得 1 点熟练点
 */

import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotSpar } from '@src/api/bot/spar';
import type { RobotMiddlewareReply } from '@src/api/bot/middleware-entry';
import { selects } from '@src/response/config';
import { FormatGui } from '@src/utils/messageHelper';
import { Format, onResponse, useMention, useEvent } from 'alemonjs';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;

  const batch = /^[/!！#＃]?十连比试(?:\s|$)/.test(e.MessageText.trim());
  const team = /^[/!！#＃]?队伍比试(?:\s|$)/.test(e.MessageText.trim());
  const soloCommand = batch ? '十连比试' : '比试';
  const command = team ? '队伍比试' : soloCommand;
  let UID = 0;
  let targetBid: string | undefined;

  const [mention] = useMention();

  // 提取数字
  const uidMatch = e.MessageText.match(/(\d+)/);

  if (uidMatch) {
    UID = Number(uidMatch[1]);
  } else {
    const user = await mention.findOne();

    if (user.data && user.count) {
      targetBid = user.data.UserId;
    }
  }

  const [, next] = useEvent();
  const sendFailure = async (reply: Pick<RobotMiddlewareReply, 'title' | 'text' | 'buttons'>) => {
    await message.send(
      FormatGui({
        isPrivate,
        bid,
        title: reply.title,
        content: Format.createMarkdown().addText(reply.text),
        footer: reply.buttons.length ? reply.buttons : undefined
      })
    );
  };
  let result;

  try {
    result = await runRobotBusiness(
      e,
      'pvp.spar',
      {
        targetUid: Number.isFinite(UID) ? String(UID) : null,
        targetBid: targetBid ?? null,
        suggestTargets: !team,
        ...(batch ? { batch: true } : {}),
        ...(team ? { team: true } : {})
      },
      data => parseTargetSuggestions(data, parseRobotSpar),
      next,
      async reply => {
        await sendFailure(reply);
      }
    );
  } catch (error) {
    await sendFailure({ title: '', text: `比试失败：${error instanceof Error ? error.message : '未知错误'}`, buttons: [] });

    return;
  }
  if (result.handled) {
    return;
  }

  if (result.data.mode === 'suggestions') {
    await message.send(targetSuggestionsBubble(e, soloCommand, result.data.ids, result.data.reason));

    return;
  }

  const data = result.data.result;

  const { winner, totalRounds, totalWaves } = data.battleResult;

  trackSpar(e.uid, winner === 'A' ? 'success' : winner === 'B' ? 'fail' : 'draw', {
    targetId: data.targetUid,
    totalRounds,
    totalWaves,
    settledCount: data.settledCount
  });
  UID = data.targetUid;
  const mdStart = Format.createMarkdown();

  mdStart.addText(`${command}开始...`);
  await message.send(FormatGui({ isPrivate, bid, title: '', content: mdStart }));

  // 将旧式组件转为 md 内容（内联构建）
  const md = Format.createMarkdown();
  const sideACount = data.battleResult.finalState.sideA.length;
  const sideBCount = data.battleResult.finalState.sideB.length;
  const showWave = data.battleResult.totalWaves > 1;

  md.addText(`${command}结果`);
  if (batch) {
    md.addNewline();
    md.addText(`实际结算：${data.settledCount}次（共用一场战斗结果）`);
  }
  md.addNewline();
  md.addNewline();
  md.addBlockquote(
    Format.createMarkdown()
      .addText(`战斗类型：${sideACount}v${sideBCount}${team ? ' （队伍战）' : ''}`)
      .addNewline()
      .addText(`胜利方：${data.battleResult.winner === 'A' ? '你方' : data.battleResult.winner === 'B' ? '对方' : '平局'}`)
      .addNewline()
      .addText(`总回合数：${data.battleResult.totalRounds}`)
  );
  if (showWave) {
    md.addBlockquote(Format.createMarkdown().addText(`总波次：${data.battleResult.totalWaves}`));
  }
  md.addBlockquote(Format.createMarkdown().addText(`消耗元力：${data.hpCost}`).addNewline().addText(`今日次数：${data.newCount}/${data.dailyMax}`));

  const ordinaryExperience = data.normalExperienceGained ?? (batch ? data.experience : data.expGain);
  const bonusText = data.normalExperienceGained !== undefined || batch ? fishingBlessingSuffix(data.expBonusText) : data.expBonusText;
  const experienceText = `${ordinaryExperience}${bonusText}`;

  md.addBlockquote(Format.createMarkdown().addText(`修为获得：+${experienceText}`));

  appendTreasureEffects(md, data.treasureEffects);
  // 添加查看战斗过程按钮
  md.addNewline();
  // 比试后获取熟练点
  if (data.proficiencyResult?.gained) {
    md.addNewline();
    md.addText(`📖 比试参悟，获得 ${data.proficiencyResult.points} 点熟练点`);

    md.addText(' ');
    md.addButton(markdownButtonLabel('功法'), { data: commandText('我的功法') });

    md.addNewline();
  }

  await message.send(
    await BattleFormatGui(
      {
        isPrivate,
        bid,
        title: '',
        content: md,
        footer: [
          { label: '文字记录', command: `/查看战斗过程 ${data.logId}` },
          { label: team ? '继续队伍比试' : batch ? '继续十连' : '继续比试', command: `/${command} ${UID}` }
        ]
      },
      [{ id: data.logId }]
    )
  );
});
