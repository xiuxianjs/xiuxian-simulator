import { onResponse, useEvent } from 'alemonjs';
import { selects } from '@src/response/config';
import { useMessage } from '@src/utils/useMessage';
import { buildBubble } from '@src/response/presentation';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();

  if (!/^[/#＃]?(?:宗门群订阅|取消宗门群订阅|师门群订阅|取消师门群订阅)$/.test((e.MessageText ?? '').trim())) {
    return next();
  }

  await message.send(
    buildBubble({
      isPrivate: e.isPrivate,
      bid: e.UserId,
      bar: false,
      title: '飞信',
      sections: [
        {
          lines: ['飞信正文只发私聊，无需设置宗门或师门订阅群。私聊不可达时，仅在已开启通知订阅的群里发提醒。可发送 /飞信 查看站内记录。']
        }
      ]
    })
  );
});
