import { useMessage } from '@src/utils/useMessage';
import App from '@src/response-apps/message/config/enumPreferences/app';
import { selects } from '@src/response/config';
import { buildBubble } from '@src/response/presentation';
import { onResponse, useEvent } from 'alemonjs';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const [, next] = useEvent();
  const isPrivate = e.isPrivate ?? false;
  const messageText = e.MessageText || '';

  // 匹配"配置秘境模式"指令
  const modeMatch = messageText.match(/^(!|！|\/|#|＃)?配置秘境模式\s+(自动|手动)$/);

  if (modeMatch) {
    const modeText = modeMatch[2];
    const result = await App({
      event: e,
      next,
      action: {
        type: 'DUNGEON_BATTLE_MODE',
        mode: modeText === '自动' ? 'auto' : 'manual'
      }
    });

    if (!result) {
      return;
    }
    if (result.code !== 'OK' || result.data.type !== 'DUNGEON_BATTLE_MODE') {
      void message.send(
        buildBubble({
          isPrivate,
          bid,
          title: '秘境战法',
          status: 'fail',
          sections: [{ lines: ['设置配置失败'] }]
        })
      );

      return;
    }

    void message.send(
      buildBubble({
        isPrivate,
        bid,
        title: '秘境战法',
        status: 'done',
        sections: [{ lines: [`秘境战斗模式已设置为：${result.data.mode === 'auto' ? '自动' : '手动'}`] }]
      })
    );
  }
});
