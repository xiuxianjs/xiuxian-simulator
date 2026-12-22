import { useMessage } from '@src/utils/useMessage';
import App from '@src/response-apps/message/config/teamPreferences/app';
import { selects } from '@src/response/config';
import { buildBubble } from '@src/response/presentation';
import { onResponse, useEvent } from 'alemonjs';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const [, next] = useEvent();
  const isPrivate = e.isPrivate ?? false;
  const messageText = e.MessageText || '';
  const teamMentalMatch = messageText.match(/^(!|！|\/|#|＃)?配置组队精力\s+(消耗|不消耗)$/);

  if (teamMentalMatch) {
    const result = await App({
      event: e,
      next,
      action: {
        type: 'TEAM_DUNGEON_NO_MENTAL',
        enabled: teamMentalMatch[2] === '不消耗'
      }
    });

    if (!result) {
      return;
    }
    if (result.code !== 'OK' || result.data.type !== 'TEAM_DUNGEON_NO_MENTAL') {
      void message.send(
        buildBubble({
          isPrivate,
          bid,
          title: '组队精力',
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
        title: '组队精力',
        status: 'done',
        sections: [{ lines: [`组队精力已设置为：${result.data.enabled ? '不消耗' : '消耗'}`] }]
      })
    );
  }
});
