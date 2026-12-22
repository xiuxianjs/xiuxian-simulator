import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseGuildLeaveCancel } from '@src/api/bot/guild-leave-confirmation-cancel';
import { selects } from '@src/response/config';
import { onResponse, useEvent } from 'alemonjs';
import { guildMemberView } from '../memberView';

export default onResponse(selects, async e => {
  const [, next] = useEvent();
  const view = guildMemberView(e, 'guild.leave-cancel', '取消退出宗门', true, []);

  try {
    const loaded = await runRobotBusiness(e, 'guild.leave-cancel', {}, parseGuildLeaveCancel, next, view.render, undefined, view.handleError);

    if (loaded.handled) {
      return;
    }
    await view.send([{ lines: [loaded.data.deleted ? '状态：已取消退出宗门操作。' : '状态：暂无待确认的退出操作。', '说明：可返回宗门核对成员身份。'] }]);
  } catch {
    await view.pending();
  }
});
