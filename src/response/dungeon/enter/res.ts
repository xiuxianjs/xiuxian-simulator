import { spiritPetAdmissionCommand } from '@src/response/spiritPet/admission';
import { spiritPetEncounterCard } from '@src/response/spiritPet/encounterCard';
import { BattleFormatGui } from '@src/utils/battleMemoryMessage';
import { useMessage } from '@src/utils/useMessage';
import { displayCurrencyText } from '@src/constants/currency';
/** 秘境挑战：机器人仅路由服务端挑战并展示返回结算。 */
import { runRobotBusiness } from '@src/response/robotBusiness';
import { dungeonChallengeArguments, parseRobotDungeonChallenge } from '@src/api/bot/dungeon-challenge-robot-query';
import { parseDungeonCommand } from './command';
import type { RobotMiddlewareReply } from '@src/api/bot/middleware-entry';
import { selects } from '@src/response/config';
import { FormatGui } from '@src/utils/messageHelper';
import { Format, onResponse, useEvent } from 'alemonjs';
import { withBusinessRecovery } from '@src/response/businessRecovery';
import { appendMiddlewareAdvice } from '@src/response/middlewareReply';
import { dungeonNoRewardText } from '@src/response/adventureRecovery';
import { appendTreasureEffects } from '@src/response/treasureEffects';
import { dungeonExperienceBonusLines } from '@src/response/dungeon/experienceBonus';
import { section } from '@src/response/presentation';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;
  const parsed = parseDungeonCommand(e.MessageText || '');

  const [, next] = useEvent();
  const sendFailure = async (reply: Pick<RobotMiddlewareReply, 'text' | 'buttons'>) => {
    const md = Format.createMarkdown().addText(reply.text);

    await message.send(FormatGui({ isPrivate, bid, title: '秘境挑战', content: md, footer: reply.buttons.length ? reply.buttons : undefined }));
  };
  const loaded = await runRobotBusiness(
    e,
    'dungeon.challenge',
    dungeonChallengeArguments(e.MessageText || ''),
    parseRobotDungeonChallenge,
    next,
    sendFailure
  ).catch(async () => {
    await sendFailure({
      text: '状态：秘境挑战结果暂不可确认，请查看秘境进度或队伍战斗记录。',
      buttons: [
        { label: '队伍战斗记录', command: '/队伍战斗记录' },
        { label: '我的队伍', command: '/我的队伍' },
        { label: '查看秘境', command: '/查看秘境' }
      ]
    });

    return { handled: true as const };
  });

  if (loaded.handled || loaded.data.outcome === 'no_match' || !parsed.ok) {
    return;
  }
  const data = loaded.data.data;
  const uid = e.uid as number;
  const md = Format.createMarkdown();
  const ownReward = data.rewardsByUser.find(reward => reward.userId === uid);
  const pet = data.won && ownReward?.eligible ? ownReward.spiritPetDrop : undefined;

  md.addText(data.won ? '秘境挑战成功' : '秘境挑战失败');
  md.addNewline();
  md.addText(`战斗结果：${data.battle.winner === 'A' ? '你方胜利' : data.battle.winner === 'B' ? '对方胜利' : '平局'}，共 ${data.battle.rounds} 回合`);
  if (ownReward && ownReward.spiritCostPaid > 0) {
    md.addNewline().addText(`精力 -${ownReward.spiritCostPaid}`);
  }
  if (ownReward?.mentalTalismanSaved) {
    md.addNewline().addText(`符箓节省精力 ${ownReward.mentalTalismanSaved} 点`);
  }
  if (data.won) {
    if (!ownReward?.eligible) {
      md.addNewline();
      md.addText(`本次参战无收益（${dungeonNoRewardText(ownReward?.noRewardReason)}）`);
    } else {
      md.addNewline();
      md.addText(`修为 +${ownReward.normalExperienceGained ?? ownReward.experienceGained}`);
      for (const line of dungeonExperienceBonusLines(ownReward.experienceBonusText)) {
        md.addNewline().addText(line);
      }
      const rewards = [...ownReward.currency, ...(ownReward.normalItems ?? ownReward.items)];

      if (rewards.length) {
        md.addNewline();
        md.addText(`获得：${rewards.map(reward => `${displayCurrencyText(reward.name)}×${reward.amount}`).join('、')}`);
      }
      if (ownReward.stoneEffectBonus) {
        md.addNewline().addText(`其中聚宝符额外获得灵石 ×${ownReward.stoneEffectBonus}`);
      }
      if (ownReward.firstClear?.length) {
        md.addNewline();
        md.addText(`首通奖励：${ownReward.firstClear.map(reward => `${displayCurrencyText(reward.name)}×${reward.amount}`).join('、')}`);
      }
    }
  }
  appendTreasureEffects(md, ownReward?.treasureEffects);
  if (!data.won || !ownReward?.eligible) {
    const reason = data.won ? (ownReward?.noRewardReason ?? '') : '战斗结果：未获胜';

    appendMiddlewareAdvice(
      md,
      withBusinessRecovery('dungeon.challenge', {
        title: '',
        heading: '',
        text: reason,
        buttons: [],
        advice: []
      }).advice
    );
  }
  if (data.won && ownReward?.eligible && data.dungeonId > 0) {
    md.addNewline().addBlockquote(
      section({ lines: ['下一步：可再次挑战本秘境。'], actions: [{ label: '继续挑战', command: `/秘境挑战 #${data.dungeonId}` }] })
    );
  }
  const footer = [...(data.logId ? [[{ label: '查看战报', command: `/查看战斗过程 ${data.logId}` }]] : []), [{ label: '返回秘境', command: '/查看秘境' }]];

  const battleReceipt = message.send(
    await BattleFormatGui(
      {
        isPrivate,
        bid,
        title: '秘境结算',
        content: md,
        header: [{ label: '队伍', command: '/我的队伍' }],
        footer
      },
      [{ id: data.logId }]
    )
  );

  if (pet) {
    await battleReceipt;
    await message.send(
      await spiritPetEncounterCard(
        e,
        {
          title: '秘境获得灵宠',
          name: pet.name,
          species: pet.species,
          bloodline: pet.bloodline,
          id: pet.petId,
          lines: [`境界：${pet.realmName}`, `剩余寿命：${pet.lifeDays} 天`, ...(pet.coTalent ? [`共斗天赋：${pet.coTalent}`] : [])],
          choices: [
            { label: '查看灵宠', command: `/灵宠详情 ${pet.petId}` },
            { label: '加入灵宠山', command: spiritPetAdmissionCommand('新增', pet.petId) }
          ]
        },
        isPrivate
      )
    );
  } else {
    void battleReceipt;
  }
});
