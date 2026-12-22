import { useMessage } from '@src/utils/useMessage';
/**
 * 配置接受队伍邀请
 * 指令：配置接受队伍邀请 [开启|关闭]
 */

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

  const match = messageText.match(/^(!|！|\/|#|＃)?配置接受队伍邀请\s+(开启|关闭)$/);
  const requestedEnabled = match?.[2] === '开启';
  const loaded = await runRobotBusiness(
    e,
    'settings.team-invites',
    { value: requestedEnabled },
    value => {
      if (!value || typeof value !== 'object' || !('teamInviteEnabled' in value) || typeof value.teamInviteEnabled !== 'boolean') {
        throw new Error('设置响应不完整');
      }

      return value;
    },
    next
  );

  if (loaded.handled) {
    return;
  }

  const enabled = loaded.data.teamInviteEnabled;

  void message.send(
    buildBubble({
      isPrivate,
      bid,
      title: '接受队伍邀请',
      status: 'done',
      sections: [
        {
          lines: [`接受队伍邀请已${enabled ? '开启' : '关闭'}`, enabled ? '其他玩家可以向你发送队伍邀请。' : '其他玩家无法向你发送队伍邀请。']
        }
      ]
    })
  );
});
