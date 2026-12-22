import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotGuildLeave } from '@src/api/bot/guild-leave-robot-query';
import { selects } from '@src/response/config';
import { formatGameTime } from '@src/utils/gameTime';
import { onResponse, useEvent } from 'alemonjs';
import { guildMemberView, backToGuild } from '../memberView';

const directory = { label: '查看宗门列表', command: '/宗门列表' };
const cancel = { label: '取消退出', command: '/取消退出宗门' };

export default onResponse(selects, async e => {
  const [, next] = useEvent();
  const view = guildMemberView(e, 'guild.leave', '退出宗门', true, [directory]);

  try {
    const loaded = await runRobotBusiness(e, 'guild.leave', {}, parseRobotGuildLeave, next, view.render, undefined, view.handleError);

    if (loaded.handled) {
      return;
    }
    const d = loaded.data;

    if (d.outcome === 'confirmation_required') {
      await view.send(
        [
          {
            title: d.guildName,
            id: d.guildId,
            lines: [
              '状态：待确认退出。',
              '影响：退出后失去当前宗门成员身份。',
              '退宗后，重新入宗需等到北京时间次日零点',
              '所有待审核的申请将自动撤回。',
              '继任：宗主退宗时由服务端按副宗主、长老、其他成员及累计贡献选继任者；无继任者不能退宗。',
              '条件：本人发出的未结算红包需领完或过期回收。',
              '确认有效期：60秒。'
            ]
          }
        ],
        [[{ label: '确认退出', command: '/退出宗门' }], [cancel, backToGuild]]
      );

      return;
    }
    await view.send([
      {
        title: d.guildName,
        id: d.guildId,
        lines: [
          '状态：退出成功。',
          '成员身份：已离开原宗门。',
          '申请：原待审核申请已撤回。',
          ...(d.targetName ? ['继任宗主：' + d.targetName + (d.targetUserId ? ' #' + d.targetUserId : '')] : []),
          ...(d.cooldownUntil ? ['冷却至：' + formatGameTime(d.cooldownUntil) + '（北京时间）'] : []),
          d.message
        ]
      }
    ]);
  } catch {
    await view.pending();
  }
});
