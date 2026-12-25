import { trackFeatureWithIdentity } from '@src/response/mwFeatureTrack';
import { onResponse, useEvent } from 'alemonjs';
import { selects } from '@src/response/config';
import { battleMemoryPage } from '@src/utils/battleMemoryMessage';
import { buildBubble } from '@src/response/presentation';
import { useMessage } from '@src/utils/useMessage';

export default onResponse(selects, async e => {
  const [, next] = useEvent();
  const text = (e.MessageText ?? '').trim();

  if (!/^[/#＃!！]?战斗回忆翻页(?:\s|$)/i.test(text)) {
    next();

    return;
  }
  const [message] = useMessage();
  const match = text.match(/^[/#＃!！]?战斗回忆翻页\s+([\da-f-]+)\s+(\d+)$/i);
  const page = match ? battleMemoryPage(match[1], Number(match[2]), e.UserId) : undefined;

  await message.send(
    page ??
      buildBubble({
        isPrivate: e.isPrivate,
        bid: e.UserId,
        title: '战斗回忆',
        status: 'fail',
        sections: [{ lines: ['此分页已失效或不可访问，请从原战报的回忆链接查看。'] }],
        bar: false
      })
  );
  trackFeatureWithIdentity(e, Boolean(page));
});
