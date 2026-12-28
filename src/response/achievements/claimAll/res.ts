import { appendMiddlewareAdvice } from '@src/response/middlewareReply';
import { achievementRecoveryTips } from '@src/response/achievementRecovery';
import { useMessage } from '@src/utils/useMessage';
import App from '@src/response-apps/achievements/claimAll/app';
import { sendFifthLayerLockedPage } from '@src/response/access/fifthLayer';
import { selects } from '@src/response/config';
import { FormatGui } from '@src/utils/messageHelper';
import { Format, logger, onResponse, useEvent } from 'alemonjs';
import { sendAchievementRegistrationPrompt } from '../registrationPrompt';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;
  const [, next] = useEvent();

  const footer = [
    { label: '师门成就', command: '/成就 师门' },
    { label: '我的称号', command: '/我的称号' },
    { label: '返回师门', command: '/我的师门' }
  ];

  try {
    const result = await App({ event: e, next });

    if (!result) {
      return;
    }
    if (result.code === 'LOCKED') {
      sendFifthLayerLockedPage({ bid, isPrivate, message, title: '成就奖励', realmName: result.data.realmName });

      return;
    }
    const md = Format.createMarkdown();
    const master = result.code === 'OK' && result.data.claimed.some(item => item.category === 'master');

    if (result.code === 'INVALID_USER') {
      await sendAchievementRegistrationPrompt(message, isPrivate, bid, '成就奖励');

      return;
    } else if (result.code === 'NO_CLAIMABLE') {
      md.addText('当前没有可领取的成就奖励。');
      appendMiddlewareAdvice(md, achievementRecoveryTips('achievements.claim-all', '当前没有可领取的成就奖励。'));
    } else if (result.code !== 'OK') {
      md.addText('状态：结果待核对 · 成就领取结果未获完整确认，请先核对进度和奖励。');
      appendMiddlewareAdvice(md, achievementRecoveryTips('achievements.claim-all', '一键领取成就失败，请稍后再试。'));
    } else {
      md.addBold(`全部分类 · 成功领取 ${result.data.claimedCount} 个成就奖励`);
      md.addNewline();

      for (const item of result.data.claimed) {
        md.addBlockquote(Format.createMarkdown().addText(`【${item.categoryLabel}】${item.achievementName}`));

        if (item.rewardText) {
          md.addBlockquote(Format.createMarkdown().addText(`获得：${item.rewardText}`));
        }
      }
    }

    void message.send(FormatGui({ isPrivate, bid, title: '成就奖励', content: md, footer: master || result.code !== 'OK' ? footer : undefined }));
  } catch (error) {
    logger.error('一键领取成就失败:', error);
    const md = Format.createMarkdown();

    md.addText('状态：结果待核对 · 成就领取结果未获完整确认，请先核对进度和奖励。');
    appendMiddlewareAdvice(md, achievementRecoveryTips('achievements.claim-all', '一键领取成就失败，请稍后再试。'));

    void message.send(FormatGui({ isPrivate, bid, title: '成就奖励', content: md, footer }));
  }
});
