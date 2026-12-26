import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseGuildLeaveCancel } from '@src/api/bot/guild-leave-confirmation-cancel';
import { selects } from '@src/response/config';
import { onResponse, useEvent } from 'alemonjs';
import { guildMemberView } from '../memberView';

export default onResponse(selects, async e => {
  const [, next] = useEvent();
  const cmd = (e.MessageText ?? '').trim().replace(/^[!！/#＃]/, '');
  const action = cmd === '取消解散宗门' ? 'dissolve' : cmd === '取消宗主转让' ? 'transfer' : '';

  if (!action && cmd !== '取消退出宗门') {
    return;
  }
  const label = action === 'dissolve' ? '解散宗门' : action === 'transfer' ? '宗主转让' : '退出宗门';
  const view = guildMemberView(e, 'guild.leave-cancel', '取消' + label, true, []);

  try {
    const loaded = await runRobotBusiness(
      e,
      'guild.leave-cancel',
      action ? { action } : {},
      parseGuildLeaveCancel,
      next,
      view.render,
      undefined,
      view.handleError
    );

    if (loaded.handled) {
      return;
    }
    await view.send([
      {
        lines: [
          loaded.data.deleted ? '状态：已取消' + label + '操作。' : action ? '状态：暂无待确认的' + label + '操作。' : '状态：暂无待确认的退出操作。',
          '说明：可返回宗门核对成员身份。'
        ]
      }
    ]);
  } catch {
    await view.pending();
  }
});
