import { onResponse, useEvent } from 'alemonjs';
import App from '@src/response-apps/message/config/meditationAutoBoost/app';
import { selects } from '@src/response/config';
import { getCommandErrorMessage } from '@src/utils/commandError';
import { buildBubble } from '@src/response/presentation';
import { useMessage } from '@src/utils/useMessage';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const match = (e.MessageText ?? '').trim().match(/^[!！/#＃]?配置闭关自动加速\s+(开启|关闭)$/);
  const isPrivate = e.isPrivate ?? false;
  const bid = e.UserId;
  const footer = [{ label: '返回洞府', command: '/我的洞府' }];

  if (!match) {
    await message.send(
      buildBubble({
        isPrivate,
        bid,
        title: '闭关自动加速',
        status: 'fail',
        sections: [{ lines: ['请使用：/配置闭关自动加速 [开启|关闭]'] }],
        footer
      })
    );

    return;
  }

  try {
    const result = await App(e, next, match[1] === '开启');

    if (result.handled) {
      return;
    }
    const enabled = result.data;

    await message.send(
      buildBubble({
        isPrivate,
        bid,
        title: '闭关自动加速',
        status: 'done',
        sections: [
          {
            lines: [
              `闭关自动加速已${enabled ? '开启' : '关闭'}。`,
              enabled ? '下次闭关自动使用灵石提升修炼效率，出关结算费用；灵石不足时按普通修炼计算。' : '下次开始闭关默认为普通闭关，仍可手动开启灵石加速。',
              '本轮闭关不受影响。'
            ]
          }
        ],
        footer
      })
    );
  } catch (error) {
    await message.send(
      buildBubble({
        isPrivate,
        bid,
        title: '闭关自动加速',
        status: 'fail',
        sections: [{ lines: [getCommandErrorMessage(error)] }],
        footer
      })
    );
  }
});
