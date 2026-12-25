import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { selects } from '@src/response/config';
import { buildBubble } from '@src/response/presentation';
import { onResponse, useEvent } from 'alemonjs';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const [, next] = useEvent();
  const isPrivate = e.isPrivate ?? false;
  const messageText = e.MessageText ?? '';

  const match = messageText.match(/^(!|！|\/|#|＃)?配置修为溢出确认\s+(开启|关闭)$/);
  const enabled = match?.[2] === '开启';
  const loaded = await runRobotBusiness(
    e,
    'settings.experience-overflow-confirmation',
    { value: enabled },
    value => {
      if (
        !value ||
        typeof value !== 'object' ||
        !('experienceOverflowConfirmation' in value) ||
        typeof value.experienceOverflowConfirmation !== 'boolean'
      ) {
        throw new Error('设置响应不完整');
      }

      return value;
    },
    next
  );

  if (loaded.handled) {
    return;
  }

  await message.send(
    buildBubble({
      isPrivate,
      bid,
      title: '修为溢出确认',
      status: 'done',
      sections: [
        {
          lines: [
            `修为溢出确认已${loaded.data.experienceOverflowConfirmation ? '开启' : '关闭'}`,
            loaded.data.experienceOverflowConfirmation
              ? '修为将超过上限时会先确认；确认后超出部分不到账。'
              : '修为超过上限时直接按上限入账，不再二次确认。'
          ]
        }
      ]
    })
  );
});
