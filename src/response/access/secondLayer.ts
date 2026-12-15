import { realmGrowthTips } from '@src/response/businessRecovery';
import { appendMiddlewareAdvice } from '@src/response/middlewareReply';
import { FormatGui } from '@src/utils/messageHelper';
import { Format } from 'alemonjs';

export function sendSecondLayerLockedPage(params: {
  bid: string | number | undefined;
  isPrivate: boolean;
  message: { send: (...payload: any[]) => unknown };
  title: string;
  realmName: string;
}) {
  const md = Format.createMarkdown();
  const targetBid = typeof params.bid === 'string' ? params.bid : params.bid === undefined ? undefined : String(params.bid);

  md.addText(`状态：当前境界为${params.realmName}`).addNewline();
  md.addText('需要：达到练气二层及以上').addNewline();
  md.addText('路径：提升境界后重新进入当前功能');
  appendMiddlewareAdvice(md, realmGrowthTips());

  void params.message.send(
    FormatGui({
      isPrivate: params.isPrivate,
      bid: targetBid,
      title: params.title,
      content: md,
      footer: [[{ label: '我的境界', command: '/我的境界' }]]
    })
  );
}
