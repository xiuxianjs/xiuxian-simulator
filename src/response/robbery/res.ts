import { compactTreasureEffects } from '@src/response/treasureEffects';
import { isExperienceEffectNote, settledExperienceEffectLines } from '@src/response/dungeon/experienceBonus';
import { parsePKStatusTransfer } from '@src/api/bot/pk-history';
import { parseTargetSuggestions, targetSuggestionsBubble } from '@src/response/targetSuggestions';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { parsePKReceipt } from '@src/api/bot/pk-receipt';
import { formatGameTime } from '@src/utils/gameTime';
import { buildBattleBubble } from '@src/utils/battleMemoryMessage';
import { useMessage } from '@src/utils/useMessage';
/**
 * 打劫
 * 指令：/打劫 UID 或 /打劫 @目标
 *
 * 消耗：以服务端按境界计算的实际元力回执为准
 * 次数、奖励与暂存状态以服务端结算回执为准
 * 失败：无奖励
 */

import { runRobotBusiness } from '@src/response/robotBusiness';
import type { RobotMiddlewareReply } from '@src/api/bot/middleware-entry';
import { parseBackendRobbery } from '@src/api/bot/robbery';
import { selects } from '@src/response/config';
import { FormatGui } from '@src/utils/messageHelper';
import { resolveRobotTarget } from '@src/utils/targetUid';
import { Format, onResponse, useMention, useEvent } from 'alemonjs';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [mention] = useMention();
  const bid = e?.UserId;
  const isPrivate = isPrivateEvent(e);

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

  try {
    const target = await resolveRobotTarget(e.MessageText, mention);
    let response;

    try {
      response = await runRobotBusiness(
        e,
        'pvp.robbery',
        { target, suggestTargets: true },
        data => parseTargetSuggestions(data, parseBackendRobbery),
        next,
        sendFailure
      );
    } catch (error) {
      await sendFailure({ title: '', text: error instanceof Error ? error.message : '打劫失败，请稍后再试', buttons: [] });

      return;
    }

    if (response.handled) {
      return;
    }
    if (response.data.mode === 'suggestions') {
      await message.send(targetSuggestionsBubble(e, '打劫', response.data.ids, response.data.reason));

      return;
    }
    const result = response.data.result;
    const pk = parsePKReceipt(result);
    const won = pk?.won ?? result.winner === 'A';
    // 战斗完成，展示结果
    const br = result.battleView;
    const sideACount = br.finalState.sideA.length;
    const sideBCount = br.finalState.sideB.length;
    const sections: { lines: (string | { bold: string })[]; actions?: { label: string; command: string }[] }[] = [
      {
        lines: [
          `${result.targetName} · ${won ? '打劫成功' : '打劫失败'}`,
          `${sideACount}v${sideBCount} · ${br.totalRounds}回合`,
          `元力 -${result.qiCost} · 今日剩余${result.remaining}/${result.dailyMax}次`
        ]
      }
    ];
    const rewards: string[] = [];
    const possessions: string[] = [];

    if (won) {
      const loot: string[] = [];

      if (result.stoneReward) {
        loot.push(`灵石+${result.stoneReward}`);
      }
      if (result.crystalReward) {
        loot.push(`灵晶+${result.crystalReward}`);
      }
      rewards.push(loot.length ? loot.join(' · ') : '未获得货币');
      rewards.push(`煞气 +${result.shaQiChange}（当前${result.currentShaQi}）`);
      const otherBonusText = result.bonusText
        ?.split(' · ')
        .filter(note => !isExperienceEffectNote(note))
        .join(' · ');

      if (otherBonusText) {
        rewards.push(otherBonusText);
      }
      if (result.droppedItem) {
        possessions.push(
          pk
            ? `暂存：${result.droppedItem.name}×${result.droppedItem.quantity}（尚未到手）`
            : `掉落：${result.droppedItem.name}×${result.droppedItem.quantity}（${result.droppedItem.category}）`
        );
      }
    }
    const experience = result.experience;

    if (result.normalExperienceGained !== undefined || experience > 0) {
      rewards.push(`修为：${experience}`, ...settledExperienceEffectLines(result.bonusText));
    }
    if (rewards.length) {
      sections.push({ lines: rewards });
    }
    const statusTransfer = parsePKStatusTransfer(result.statusTransfer);

    if (statusTransfer) {
      const balance = statusTransfer.expiresAt ? `${formatGameTime(statusTransfer.expiresAt)} 到期` : `剩 ${statusTransfer.remainingUses} 次`;

      possessions.push(`夺得 1 张${statusTransfer.name}效果，${balance}。`);
    }
    if (pk?.counterDeadline) {
      possessions.push(`对方反击截止：${formatGameTime(pk.counterDeadline)}`);
    }
    if (possessions.length) {
      sections.push({ lines: possessions });
    }
    if (result.losingStreakText) {
      sections.push({ lines: [result.losingStreakText] });
    }

    for (const line of compactTreasureEffects(result.treasureEffects)) {
      sections.push({ lines: [line] });
    }

    await message.send(
      buildBattleBubble(
        {
          isPrivate,
          bid,
          title: '打劫',
          sections,
          footer: [
            {
              label: '文字记录',
              command: pk && Number.isSafeInteger(result.logId) && result.logId > 0 ? `/争夺回放 ${result.logId} 原战 1` : `/查看战斗过程 ${result.battleLogId}`
            },
            ...(pk && Number.isSafeInteger(result.logId) && result.logId > 0 ? [{ label: '原战报', command: `/争夺战报 ${result.logId}` }] : []),
            ...(statusTransfer ? [{ label: '我的状态', command: '/我的状态' }] : []),
            { label: '打劫记录', command: '/打劫记录' }
          ]
        },
        [{ id: result.battleLogId }]
      )
    );
    // ── 群播报（纯MD，不@用户，不带按钮）──
    if (!isPrivate && won) {
      const broadcastMd = Format.createMarkdown();
      const lootParts: string[] = [];

      if (result.stoneReward) {
        lootParts.push(`灵石×${result.stoneReward}`);
      }
      if (result.crystalReward) {
        lootParts.push(`灵晶×${result.crystalReward}`);
      }
      if (result.droppedItem && !pk) {
        lootParts.push(`${result.droppedItem.name}×${result.droppedItem.quantity}`);
      }
      const lootText = lootParts.length > 0 ? lootParts.join('、') : '一无所获';

      broadcastMd.addText(
        pk
          ? `⚔️ ${result.attackerName} 打劫了 ${result.targetName}，${lootParts.length ? lootText : '未获得货币'}${result.droppedItem ? '，物品暂存待结算' : ''}。`
          : `⚔️ ${result.attackerName} 打劫了 ${result.targetName}，掠夺了${lootText}！`
      );
      await message.send({
        format: (() => {
          const f = Format.create();

          f.addMarkdown(broadcastMd);

          return f;
        })()
      });
    }
  } catch {
    const md = Format.createMarkdown();

    md.addText('打劫结果暂未确认，请查看打劫记录。');

    await message.send(FormatGui({ isPrivate, bid, title: '打劫', content: md, footer: [{ label: '打劫记录', command: '/打劫记录' }] }));
  }
});
