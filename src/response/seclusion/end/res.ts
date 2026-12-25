import { section } from '@src/response/presentation';
import { getCommandErrorMessage } from '@src/utils/commandError';
import { loadFinalBusiness } from '@src/response/finalBusiness';
import { useEvent } from 'alemonjs';
import { useMessage } from '@src/utils/useMessage';
import { createBackendRequestContext } from '@src/api/bot/context';
import { parseSeclusionEnd } from '@src/api/bot/seclusion-end';
import { appendTreasureEffects, compactTreasureEffects } from '@src/response/treasureEffects';
import { settledExperienceEffectLines } from '@src/response/dungeon/experienceBonus';
/**
 * 返程指令处理器
 * 指令：/返程
 *
 * 结束探索秘境并结算奖励
 * - 不足1小时：退还精力，无奖励
 * - 满1小时：按完整探索小时结算，无提前返程折损
 * - 未使用精力由服务端退还，回执包含实际退还量
 */

import App from '@src/response-apps/seclusion/end/app';
import { selects } from '@src/response/config';
import { FormatGui } from '@src/utils/messageHelper';
import { Format, onResponse } from 'alemonjs';

export default onResponse(selects, async e => {
  const [, next] = useEvent();
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;

  try {
    const business = await loadFinalBusiness(e, next, 'seclusion.end', {}, (value: any) => ({
      result: parseSeclusionEnd(value.result)
    }));

    if (business.handled) {
      return;
    }
    const resolved = await business.load();
    const uid = e.uid as number;
    const appResult = await App({ load: () => Promise.resolve(resolved.result), bid, uid, request: createBackendRequestContext(e) });

    if (appResult.code !== 'OK') {
      const md = Format.createMarkdown();

      md.addText(appResult.data.message);

      void message.send(FormatGui({ isPrivate, bid, title: '返程', content: md }));

      return;
    }

    const result = appResult.data;
    const explorationText = (text: string) => text.replaceAll('出关', '返程').replaceAll('闭关', '探索');
    const view = {
      ...result.view,
      title: explorationText(result.view.title),
      introText: explorationText(result.view.introText),
      penaltyText: result.view.penaltyText.includes('基础收益')
        ? explorationText(result.view.penaltyText)
        : explorationText(result.view.penaltyText).replaceAll('收益', '基础收益')
    };
    const md = Format.createMarkdown();
    const footer = [{ label: '查看秘境', command: '/查看秘境' }];
    const plan = result.continue;
    const appendContinue = () => {
      if (!plan) {
        return;
      }
      if (plan.reason) {
        md.addNewline().addBlockquote(section({ lines: [`状态：${plan.reason}`] }));

        return;
      }
      const command = `/探索秘境 继续 #${plan.dungeonId} ${plan.duration}`;

      if (plan.dungeonId > 0 && plan.dungeonName && plan.spiritCost > 0 && [...command].length <= 80) {
        md.addNewline().addBlockquote(
          section({
            title: plan.dungeonName,
            id: plan.dungeonId,
            lines: [`继续探索：${plan.duration} 小时 · 消耗精力 ${plan.spiritCost}`]
          })
        );
        footer.push({ label: '继续探索', command });
      }
    };

    // 精力退还（不足1小时）
    if (view.kind === 'refunded') {
      md.addBlockquote(
        section({
          lines: [view.introText, result.refundedSpirit === undefined ? '状态：精力已退还' : `精力退回：${result.refundedSpirit}`, '收益：本次探索无收获']
        })
      );

      appendTreasureEffects(md, result.treasureEffects);
      if (result.presenceText) {
        md.addNewline();
        md.addBlockquote(Format.createMarkdown().addText(result.presenceText));
      }

      appendContinue();
      void message.send(
        FormatGui({
          isPrivate,
          bid,
          title: view.title,
          content: md,
          footer
        })
      );

      return;
    }

    // 有奖励的结算
    const rewards = result.rewards!;
    const experience = result.experienceBreakdown?.totalExperience ?? result.creditedExperience;

    const lines = [
      `结算时长：${result.settledHours} 小时`,
      ...(view.penaltyText ? [view.penaltyText] : []),
      experience === undefined ? '修为：已结算' : `修为：${experience}`,
      `灵石：+${rewards.spiritStone}`,
      ...(result.refundedSpirit ? [`精力退回：${result.refundedSpirit}`] : []),
      ...(view.showHuanHunDan ? [`精力丹：×${rewards.huanHunDan}`] : []),
      ...(view.showYangShenDan ? [`元力丹：×${rewards.yangShenDan}`] : []),
      ...(view.showRareDrops ? rewards.rareDrops.map(drop => `掉落：${drop.name} ×${drop.quantity}`) : [])
    ];

    md.addBlockquote(section({ lines }));
    const effects = [
      ...settledExperienceEffectLines(view.expBonusText),
      ...compactTreasureEffects(result.treasureEffects)
    ];

    if (effects.length) {
      md.addNewline().addBlockquote(section({ title: '本轮加成', lines: effects }));
    }
    if (result.materialProgressPercent !== undefined) {
      md.addNewline().addText(`采集积累：${result.materialProgressPercent.toFixed(1)}%`);
    }
    if (result.presenceText) {
      md.addNewline();
      md.addNewline();
      md.addBlockquote(Format.createMarkdown().addText(result.presenceText));
    }

    appendContinue();
    void message.send(
      FormatGui({
        isPrivate,
        bid,
        title: view.title,
        content: md,
        footer
      })
    );
  } catch (error) {
    const md = Format.createMarkdown();

    md.addText(getCommandErrorMessage(error));

    void message.send(FormatGui({ isPrivate, bid, title: '返程', content: md }));
  }
});
