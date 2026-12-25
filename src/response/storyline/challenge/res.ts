import { settledExperienceEffectLines } from '@src/response/dungeon/experienceBonus';
import { checkEncounterAfterPanel } from '@src/response/onlineEncounter/afterPanel';
import { hasCommandPrefix, internalCommandText } from '@src/utils/commandPrefix';
import { BattleFormatGui } from '@src/utils/battleMemoryMessage';
import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness, finishRobotBusiness } from '@src/response/robotBusiness';
import { parseStorylineChallengeBusiness } from '@src/api/bot/storyline-manual-battle';
import { displayCurrencyText } from '@src/constants/currency';
import { parseStorylineManualBattleState, type StorylineManualBattleState } from '@src/api/bot/storyline-manual-battle';
import { requestRobotBusiness } from '@src/api/bot/robot-business';
import type { GameEvent } from '@src/types/event';
import type { Next } from 'alemonjs';
import { selects } from '@src/response/config';
import { addOptions, FormatGui } from '@src/utils/messageHelper';
import { Format, onResponse, useSubscribe, useEvent } from 'alemonjs';
import { withBusinessRecovery } from '@src/response/businessRecovery';
import { appendMiddlewareAdvice, sendMiddlewareReply } from '@src/response/middlewareReply';
import { appendCompactTreasureEffects } from '@src/response/treasureEffects';
import { parseTreasureEffects } from '@src/api/bot/treasure-effects';
import { errorBubble, section, type BubbleAction } from '@src/response/presentation';

const routeChoice = (text: string): string | null => {
  if (!hasCommandPrefix(text)) {
    return null;
  }
  const command = internalCommandText(text)
    .trim()
    .replace(/^\/\s*/, '');

  return (
    ({ 普攻: 'normal', 普通攻击: 'normal', 战技: 'battle', 神通: 'divine', 自动: '自动', 切换自动: '自动', 逃跑: '逃跑' } as Record<string, string>)[command] ??
    null
  );
};

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [subscribe] = useSubscribe(selects);
  const bid = String(e?.UserId ?? '');
  const isPrivate = e.isPrivate ?? false;
  const [, parentNext] = useEvent();
  let started: ReturnType<typeof parseStorylineChallengeBusiness>;
  const sendUnconfirmed = (logId?: string) => message.send(
      errorBubble({
        isPrivate,
        bid,
        title: '主线 · 结果待核对',
        reason: '状态：暂未确认本次结果。请先核对战斗记录或关卡进度。',
        actions: [logId ? { label: '查看战报', command: `/查看战斗过程 ${logId}` } : { label: '队伍战斗记录', command: '/队伍战斗记录' }],
        footer: [{ label: '返回主线', command: '/查看主线' }]
      })
    );

  try {
    const response = await runRobotBusiness(e, 'storyline.challenge', { input: e.MessageText }, parseStorylineChallengeBusiness, parentNext, async reply => {
      await message.send(FormatGui({ isPrivate, bid, title: reply.title, content: Format.createMarkdown().addText(reply.text), footer: reply.buttons }));
    });

    if (response.handled) {
      return;
    }
    started = response.data;
  } catch {
    await sendUnconfirmed();

    return;
  }
  if (started.ignored) {
    return;
  }

  const render = async (state: StorylineManualBattleState, sourceEvent: GameEvent = e, continueResponse: Next = parentNext) => {
    const md = Format.createMarkdown();

    if (state.finished) {
      const settlement = (state.settlement ?? {}) as Record<string, unknown>;
      const won = state.winner === 'A';
      const stageLabel = typeof settlement.stageLabel === 'string' ? settlement.stageLabel : '';
      const stars = typeof settlement.stars === 'number' ? settlement.stars : 0;
      const baseExperience = typeof settlement.experienceGained === 'number' ? settlement.experienceGained : undefined;
      const experience = (baseExperience ?? 0) + (typeof settlement.bonusExperienceGained === 'number' ? settlement.bonusExperienceGained : 0);
      const bonusText = typeof settlement.expBonusText === 'string' ? settlement.expBonusText : '';
      const stones = typeof settlement.spiritStoneGained === 'number' ? settlement.spiritStoneGained : 0;
      const spiritCost = typeof settlement.spiritCostPaid === 'number' ? settlement.spiritCostPaid : 0;
      const monsterName = typeof settlement.monsterName === 'string' ? settlement.monsterName : '';
      const drops = Array.isArray(settlement.drops) ? settlement.drops : [];
      const chapterNumber = typeof settlement.chapterNumber === 'number' ? settlement.chapterNumber : 0;
      const stageNumber = typeof settlement.stageNumber === 'number' ? settlement.stageNumber : 0;
      const actionRowButtons: BubbleAction[] = [];

      if (settlement.teamId) {
        md.addNewline();
        md.addBlockquote(Format.createMarkdown().addText('📢 仅队长消耗精力与结算奖励，队友不消耗不结算'));
      }
      md.addNewline();
      const battleRounds = (settlement.battle as { Rounds?: unknown } | undefined)?.Rounds;
      const outcome = Format.createMarkdown()
        .addText(`结果：${won ? '胜利' : '失败'}`)
        .addNewline()
        .addText(`对手：${monsterName}`);

      if (typeof battleRounds === 'number') {
        outcome.addNewline().addText(`回合数：${battleRounds}`);
      }
      outcome.addNewline().addText(`消耗精力：${spiritCost}`);
      if (typeof settlement.mentalTalismanSaved === 'number' && settlement.mentalTalismanSaved > 0) {
        outcome.addNewline().addText(`符箓节省精力 ${settlement.mentalTalismanSaved} 点`);
      }
      md.addBlockquote(outcome);
      if (won) {
        md.addBlockquote(
          Format.createMarkdown()
            .addText(`星级评价：${'⭐'.repeat(stars)}${'☆'.repeat(Math.max(0, 3 - stars))}`)
            .addNewline()
            .addText(
              [
                `修为：${experience}`,
                ...settledExperienceEffectLines(bonusText)
              ].join('\n')
            )
        );
        if (stones > 0) {
          md.addBlockquote(Format.createMarkdown().addText(`灵石获得：+${stones}`));
        }
      }
      if (won && drops.length > 0) {
        md.addBlockquote(Format.createMarkdown().addText('额外掉落：'));
        for (const value of drops) {
          const drop = value as { name?: unknown; amount?: unknown; itemId?: unknown; currencyCode?: unknown };

          if (typeof drop.amount === 'number') {
            const line = Format.createMarkdown().addText(
              `${typeof drop.name === 'string' ? displayCurrencyText(drop.name) : typeof drop.currencyCode === 'string' ? displayCurrencyText(drop.currencyCode) : '奖励'}×${drop.amount} `
            );

            md.addBlockquote(typeof drop.itemId === 'number' ? addOptions(line, [{ label: '详情', command: `/物品详情 道具 ${drop.itemId}` }]) : line);
          }
        }
      }
      appendCompactTreasureEffects(md, parseTreasureEffects(settlement.treasureEffects));
      if (!won) {
        appendMiddlewareAdvice(
          md,
          withBusinessRecovery('storyline.challenge', {
            title: '',
            heading: '',
            text: '战斗结果：未获胜',
            buttons: [],
            advice: []
          }).advice
        );
      }
      if (chapterNumber > 0 && stageNumber > 0) {
        if (settlement.showPrevStage === true) {
          actionRowButtons.push({ label: '上一关', command: `/主线挑战 ${chapterNumber}-${stageNumber - 1}` });
        }
        actionRowButtons.push({ label: '再次挑战', command: `/主线挑战 ${chapterNumber}-${stageNumber}` });
        if (settlement.showNextStage === true) {
          actionRowButtons.push({ label: '下一关', command: `/主线挑战 ${chapterNumber}-${stageNumber + 1}` });
        } else if (settlement.showNextChapter === true) {
          actionRowButtons.push({ label: '下一章', command: `/查看主线 ${chapterNumber + 1}` });
        }
      }
      if (actionRowButtons.length) {
        md.addNewline().addBlockquote(section({ lines: ['下一步：选择要执行的关卡操作。'], actions: actionRowButtons }));
      }
      const sent = message.send(
        await BattleFormatGui(
          {
            isPrivate,
            bid,
            title: `主线结算 ${stageLabel}`,
            content: md,
            footer: [
              ...(state.logId ? [[{ label: '查看战报', command: `/查看战斗过程 ${state.logId}` }]] : []),
              [{ label: chapterNumber > 0 ? '返回本章' : '返回主线', command: chapterNumber > 0 ? `/查看主线 ${chapterNumber}` : '/查看主线' }]
            ]
          },
          [{ id: state.logId }]
        )
      );

      await checkEncounterAfterPanel(e, 'storyline-challenge', message, sent);

      return;
    }
    if (!state.choice) {
      return;
    }
    for (const event of state.events) {
      const row = event as { actorName?: string; skillName?: string };

      if (row.actorName || row.skillName) {
        md.addText(`${row.actorName ?? '单位'} 使用 ${row.skillName ?? '技能'}\n`);
      }
    }
    md.addText(`第${state.choice.round}回合：${state.choice.unitName}请选择技能\n`);
    for (const skill of state.choice.availableSkills) {
      md.addText(`${skill.available ? '✅' : '⬜'} ${skill.name || skill.type}${skill.reason ? `（${skill.reason}）` : ''}\n`);
    }
    md.addText('回复：普攻 / 战技 / 神通 / 自动 / 逃跑');
    void message.send(FormatGui({ isPrivate, bid, title: '主线挑战', content: md }));
    let handled = false;
    let refresh: ReturnType<typeof setTimeout>;
    const schedulePoll = (delay: number) => {
      refresh = setTimeout(() => {
        void pollSettlement();
      }, delay);
    };
    const pollSettlement = async () => {
      if (handled) {
        return;
      }
      try {
        const result = await requestRobotBusiness(sourceEvent, 'storyline.state', { sessionId: state.sessionId }, parseStorylineManualBattleState);

        // A choice may have consumed this subscription while its read was in flight.
        if (handled) {
          return;
        }
        if (!result.success || result.branch === 'middleware') {
          handled = true;
          subscribe.cancel(subscription);
        }
        const response = await finishRobotBusiness(
          sourceEvent,
          result,
          continueResponse,
          reply => sendMiddlewareReply(sourceEvent, withBusinessRecovery('storyline.state', reply), true),
          false
        );

        if (response.handled || handled) {
          return;
        }
        if (response.data.finished) {
          handled = true;
          subscribe.cancel(subscription);
          await render(response.data, sourceEvent, continueResponse);
        } else {
          schedulePoll(3_000);
        }
      } catch {
        if (!handled) {
          schedulePoll(3_000);
        }
      }
    };

    schedulePoll(31_000);
    const subscription = subscribe.mount(
      async (event: any) => {
        const choice = routeChoice(String(event.MessageText ?? ''));

        if (!choice) {
          return;
        }
        const [, choiceNext] = useEvent();

        handled = true;
        clearTimeout(refresh);
        subscribe.cancel(subscription);
        try {
          const result = await runRobotBusiness(
            event,
            'storyline.choice',
            { sessionId: state.sessionId, choice },
            parseStorylineManualBattleState,
            // Skip remaining subscriptions and continue to the response pipeline.
            () => {
              try {
                choiceNext(true, true);
              } finally {
                subscribe.cancel(subscription);
              }
            },
            async reply => {
              await message.send(
                FormatGui({ isPrivate, bid, title: reply.title, content: Format.createMarkdown().addText(reply.text), footer: reply.buttons })
              );
            }
          );

          if (result.handled) {
            return;
          }
          await render(result.data, event, () => {
            try {
              choiceNext(true, true);
            } finally {
              subscribe.cancel(subscription);
            }
          });
        } catch {
          await sendUnconfirmed(state.logId);
        }
      },
      ['UserId']
    );
  };

  await render(started.state);
});
