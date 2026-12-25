import { trackPromotion } from '@src/analytics';
import { loadFinalBusiness } from '@src/response/finalBusiness';
import { useEvent } from 'alemonjs';
import { parsePromotionCommand } from '@src/api/bot/promotion-command';
import { useMessage } from '@src/utils/useMessage';
/**
 * 晋级指令
 * 执行大境界晋级操作
 */
import App from '@src/response-apps/promotion/perform/app';
import { selects } from '@src/response/config';
import { buildBubble, type BubbleSection } from '@src/response/presentation';
import { createBackendRequestContext } from '@src/api/bot/context';
import { logger, onResponse } from 'alemonjs';
import { renderTribulationPanel } from '@src/response/tribulation/render';
import { withBusinessRecovery } from '@src/response/businessRecovery';

const back = [{ label: '我的境界', command: '/我的境界' }];

export default onResponse(selects, async e => {
  const [, next] = useEvent();
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;

  function adviceSections(advice: ReturnType<typeof withBusinessRecovery>['advice']): BubbleSection[] {
    return advice.map(tip => ({
      lines: [tip.description],
      actions: [{ label: tip.command.replace(/^\//, ''), command: tip.command }]
    }));
  }

  try {
    const business = await loadFinalBusiness(e, next, 'realm.promotion', {}, parsePromotionCommand);

    if (business.handled) {
      return;
    }
    const uid = e.uid as number;
    const result = await App({ load: business.load, uid, bid, request: createBackendRequestContext(e) });

    if (result.code === 'SUCCESS' || result.code === 'FAILED') {
      trackPromotion(uid, result.code === 'SUCCESS', result.code === 'SUCCESS' ? { newRealm: result.data.newRealm?.name } : {});
    }

    if (result.code === 'TRIBULATION') {
      await message.send(renderTribulationPanel(result.data, { isPrivate, bid }));

      return;
    }

    if (result.code === 'CAP_REACHED') {
      void message.send(
        buildBubble({
          isPrivate,
          bid,
          title: '无法晋级',
          sections: [{ lines: [`当前最高开放境界为「${result.data.realmName}」`, '更高境界尚未开放，请等待后续更新。'] }]
        })
      );

      return;
    }

    if (result.code === 'SUCCESS') {
      const lines: string[] = ['晋级成功！', result.data.message];

      if (result.data.tribulation && result.data.tribulation.totalLayers > 0) {
        lines.push(`渡劫：${result.data.tribulation.name}`, `通过 ${result.data.tribulation.passedLayers}/${result.data.tribulation.totalLayers} 层`);
      }

      if (result.data.newRealm) {
        lines.push(
          '=== 新境界属性 ===',
          `境界名称：${result.data.newRealm.name}`,
          `灵力：${result.data.newRealm.spiritualPower}`,
          `速度：${result.data.newRealm.speed}`,
          `法术攻击：${result.data.newRealm.magicAttack}`,
          `物理攻击：${result.data.newRealm.physicalAttack}`,
          `法术防御：${result.data.newRealm.magicDefense}`,
          `物理防御：${result.data.newRealm.physicalDefense}`,
          `修为上限：${result.data.newRealm.experienceLimit}`
        );
      }

      if (result.data.unlockedRecipes.length > 0) {
        lines.push(`丹方领悟：${result.data.unlockedRecipes.map(n => `「${n}」`).join('、')}`);
      }

      const sections: BubbleSection[] = [{ lines }];

      if (result.data.unlockedFeatures.length > 0) {
        sections.push({
          lines: ['本次解锁：', ...result.data.unlockedFeatures.map(feature => `· ${feature.name}`)],
          actions: result.data.unlockedFeatures.flatMap(feature => (feature.command ? [{ label: feature.name, command: feature.command }] : []))
        });
      }

      if ((result.data.masterStageMessages?.length ?? 0) > 0) {
        sections.push({ lines: ['师门反馈：', ...(result.data.masterStageMessages ?? [])] });
      }

      void message.send(
        buildBubble({
          isPrivate,
          bid,
          title: '晋级结果',
          status: 'done',
          sections,
          footer: back
        })
      );

      return;
    }

    if (result.code === 'FAILED') {
      const failMsg = result.data.message;
      const lines: string[] = ['晋级失败', failMsg];

      if (result.data.requirementLines.length > 0) {
        lines.push(...result.data.requirementLines);
      }

      if (result.data.tribulation && result.data.tribulation.totalLayers > 0) {
        lines.push(`渡劫：${result.data.tribulation.name}`, result.data.tribulation.summary);
      }
      const advice = withBusinessRecovery('realm.promotion', {
        title: '',
        heading: '',
        text: failMsg,
        buttons: [],
        advice: []
      }).advice;

      void message.send(
        buildBubble({
          isPrivate,
          bid,
          title: '晋级结果',
          status: 'fail',
          sections: [{ lines }, ...adviceSections(advice)],
          footer: back
        })
      );

      return;
    }

    void message.send(
      buildBubble({
        isPrivate,
        bid,
        title: '晋级结果',
        status: 'fail',
        sections: [{ lines: ['晋级过程中发生未知错误，请稍后再试或联系运营。'] }]
      })
    );
  } catch (error) {
    logger.error('晋级失败:', error);

    void message.send(
      buildBubble({
        isPrivate,
        bid,
        title: '晋级结果',
        status: 'fail',
        sections: [{ lines: ['晋级过程中发生未知错误，请稍后再试或联系运营。'] }]
      })
    );
  }
});
