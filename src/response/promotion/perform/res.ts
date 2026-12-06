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
import { createQuoteMarkdown, FormatGui } from '@src/utils/messageHelper';
import { markdownButtonLabel } from '@src/utils/buttonLabel';
import { commandText } from '@src/utils/commandPrefix';
import { createBackendRequestContext } from '@src/api/bot/context';
import { Format, logger, onResponse } from 'alemonjs';
import { renderTribulationPanel } from '@src/response/tribulation/render';
import { withBusinessRecovery } from '@src/response/businessRecovery';
import { appendMiddlewareAdvice } from '@src/response/middlewareReply';

export default onResponse(selects, async e => {
  const [, next] = useEvent();
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;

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
      const md = Format.createMarkdown();

      md.addText(`当前最高开放境界为「${result.data.realmName}」`);
      md.addNewline();
      md.addText('更高境界尚未开放，请等待后续更新。');

      void message.send(FormatGui({ isPrivate, bid, title: '无法晋级', content: md }));

      return;
    }

    if (result.code === 'SUCCESS') {
      const md = Format.createMarkdown();

      md.addText('晋级成功！');
      md.addNewline();
      md.addText(result.data.message);
      md.addNewline();

      if (result.data.tribulation && result.data.tribulation.totalLayers > 0) {
        md.addNewline();
        md.addText(`渡劫：${result.data.tribulation.name}`);
        md.addNewline();
        md.addText(`通过 ${result.data.tribulation.passedLayers}/${result.data.tribulation.totalLayers} 层`);
        md.addNewline();
      }

      if (result.data.newRealm) {
        md.addNewline();
        md.addText('=== 新境界属性 ===');
        md.addNewline();
        md.addText(`境界名称：${result.data.newRealm.name}`);
        md.addNewline();
        md.addText(`灵力：${result.data.newRealm.spiritualPower}`);
        md.addNewline();
        md.addText(`速度：${result.data.newRealm.speed}`);
        md.addNewline();
        md.addText(`法术攻击：${result.data.newRealm.magicAttack}`);
        md.addNewline();
        md.addText(`物理攻击：${result.data.newRealm.physicalAttack}`);
        md.addNewline();
        md.addText(`法术防御：${result.data.newRealm.magicDefense}`);
        md.addNewline();
        md.addText(`物理防御：${result.data.newRealm.physicalDefense}`);
        md.addNewline();
        md.addText(`修为上限：${result.data.newRealm.experienceLimit}`);
        md.addNewline();
      }

      if (result.data.unlockedRecipes.length > 0) {
        md.addNewline();
        md.addText(`🎉 丹方领悟：${result.data.unlockedRecipes.map(n => `「${n}」`).join('、')}`);
        md.addNewline();
      }

      if (result.data.unlockedFeatures.length > 0) {
        md.addNewline();
        md.addText('🔓 本次解锁：');
        result.data.unlockedFeatures.forEach(feature => {
          md.addNewline();
          if (feature.command) {
            md.addButton(markdownButtonLabel(feature.name), { data: commandText(feature.command) });
          } else {
            md.addText(feature.name);
          }
        });
      }

      if ((result.data.masterStageMessages?.length ?? 0) > 0) {
        md.addNewline();
        md.addText('师门反馈：');
        md.addNewline();
        result.data.masterStageMessages?.forEach(line => {
          md.addBlockquote(Format.createMarkdown().addText(line));
        });
      }

      void message.send(FormatGui({ isPrivate, bid, title: '', content: md, footer: [{ label: '我的境界', command: '/我的境界' }] }));

      return;
    }

    if (result.code === 'FAILED') {
      const md = Format.createMarkdown();

      const failMsg = result.data.message;

      md.addText('晋级失败');
      md.addNewline();
      md.addText(failMsg);
      md.addNewline();

      if (result.data.requirementLines.length > 0) {
        md.addBlockquote(createQuoteMarkdown(result.data.requirementLines));
        md.addNewline();
      }

      if (result.data.tribulation && result.data.tribulation.totalLayers > 0) {
        md.addNewline();
        md.addText(`渡劫：${result.data.tribulation.name}`);
        md.addNewline();
        md.addText(result.data.tribulation.summary);
        md.addNewline();
      }

      appendMiddlewareAdvice(
        md,
        withBusinessRecovery('realm.promotion', {
          title: '',
          heading: '',
          text: failMsg,
          buttons: [],
          advice: []
        }).advice
      );
      void message.send(FormatGui({ isPrivate, bid, title: '', content: md, footer: [{ label: '我的境界', command: '/我的境界' }] }));

      return;
    }

    const md = Format.createMarkdown();

    md.addText('晋级过程中发生未知错误，请稍后再试或联系运营。');

    void message.send(FormatGui({ isPrivate, bid, title: '', content: md }));
  } catch (error) {
    logger.error('晋级失败:', error);
    const md = Format.createMarkdown();

    md.addText('晋级过程中发生未知错误，请稍后再试或联系运营。');

    void message.send(FormatGui({ isPrivate, bid, title: '', content: md }));
  }
});
