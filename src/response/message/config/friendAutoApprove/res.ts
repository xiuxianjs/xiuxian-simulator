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

  const match = messageText.match(/^(!|！|\/|#|＃)?配置好友自动审批进队\s+(开启|关闭)$/);
  const enabled = match?.[2] === '开启';
  const loaded = await runRobotBusiness(
    e,
    'settings.friend-team-approval',
    { value: enabled },
    value => {
      if (!value || typeof value !== 'object' || !('autoApproveFriendTeam' in value) || typeof value.autoApproveFriendTeam !== 'boolean') {
        throw new Error('设置响应不完整');
      }

      return value;
    },
    next
  );

  if (loaded.handled) {
    return;
  }

  void message.send(
    buildBubble({
      isPrivate,
      bid,
      title: '好友自动审批进队',
      status: 'done',
      sections: [
        {
          lines: [
            `好友自动审批进队已${loaded.data.autoApproveFriendTeam ? '开启' : '关闭'}`,
            loaded.data.autoApproveFriendTeam ? '你的好友申请加入你的队伍时将自动通过审批。' : '好友申请加入队伍时需要你手动审核。'
          ]
        }
      ]
    })
  );
});
