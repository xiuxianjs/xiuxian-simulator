import { useMessage } from '@src/utils/useMessage';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { buildBubble, type BubbleSection, type BubbleAction } from '@src/response/presentation';
import { appendMiddlewareAdvice, sendMiddlewareReply } from '@src/response/middlewareReply';
import { adviceRenderer } from '@src/response/feedbackRenderer';
import { getCommandBusinessErrorMessage } from '@src/utils/commandError';
import { FormatGui } from '@src/utils/messageHelper';
import { Format } from 'alemonjs';
import type { GameEvent } from '@src/types/event';
import type { RobotMiddlewareReply } from '@src/api/bot/middleware-entry';
import { backToCompanion } from './queryView';

export const cancelRelationshipChange = { label: '取消并返回道侣', command: '/我的道侣' };
export const breakupEffects = [
  '关系：双方恢复普通好友。',
  '保留：灵契值、个人同心值及已有纪念物。',
  '清除：誓约类型、结缘日期及纪念日记录。',
  '影响：道侣祝福及道侣专属活动停止生效。'
];
export const oathEffects = [
  '消耗：发起方三生同心笺 ×1。',
  '纪念物：双方各移除仍持有的同心玉佩 ×1，各获得仙途同心佩 ×1。',
  '保留：道侣关系、结缘日期、灵契值、同心值。'
];

export function relationshipChangeView(event: GameEvent, title: '解除道侣' | '升级誓约', confirmed: boolean) {
  const [message] = useMessage(event);
  const frame = { title, bid: event.UserId, isPrivate: isPrivateEvent(event) };
  const send = (sections: BubbleSection[], footer: BubbleAction[][] = [[backToCompanion]]) => message.send(buildBubble({ ...frame, sections, footer }));
  const pending = () => send(
      [{ lines: [confirmed ? '状态：结果待核对。' : '状态：确认页加载失败。', '说明：请查看当前道侣关系和道具，再决定是否操作。'] }],
      [[{ label: '储物袋', command: '/储物袋' }], [backToCompanion]]
    );
  const render = async (reply: RobotMiddlewareReply) => {
    if (reply.blocks?.length || reply.rawLines || reply.nav || reply.shortages?.length || reply.treasureEffects) {
      await sendMiddlewareReply(
        event,
        { ...reply, title, buttons: [...reply.buttons.filter(b => b.command !== backToCompanion.command), backToCompanion] },
        'footer',
        true
      );

      return;
    }
    const reason = reply.text.split('\n')[0];
    const known =
      /当前没有道侣|当前已是高级誓约|缺少三生同心笺|高级誓约道具配置缺失|高级誓约纪念物配置缺失|需达到.+后开放道侣|誓约预览已|道侣关系已变化|誓约物品配置已变化|纪念物.*已变化/.test(
        reason
      );
    const state = known ? '操作未完成' : confirmed ? '结果待核对' : '确认页加载失败';
    const content = Format.createMarkdown().addText(`状态：${state}。`).addNewline().addText(reply.text);

    if (reply.quote) {
      content.addNewline().addBlockquote(Format.createMarkdown().addText(reply.quote));
    }
    appendMiddlewareAdvice(content, reply.advice);
    const actions = reply.buttons.filter(b => b.command !== backToCompanion.command);

    if (reason.includes('缺少三生同心笺')) {
      actions.push({ label: '查看商店', command: '/商店' }, { label: '储物袋', command: '/储物袋' });
    }
    if (!known && confirmed) {
      content.addNewline().addText('说明：先核对关系与道具，避免重复操作。');
    }
    await message.send(FormatGui({ ...frame, content, footer: [actions, [backToCompanion]] }));
  };

  return {
    frame,
    send,
    pending,
    render: adviceRenderer(render),
    handleError: async (error: unknown) => {
      const text = getCommandBusinessErrorMessage(error);

      if (text === undefined) {
        return false;
      }
      await render({ title, heading: '', text, buttons: [], advice: [] });

      return true;
    }
  };
}
