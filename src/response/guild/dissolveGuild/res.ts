import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotGuildDissolve } from '@src/api/bot/guild-leadership-end-robot-query';
import { selects } from '@src/response/config';
import { onResponse, useEvent } from 'alemonjs';
import { backToGuild, guildMemberView } from '../memberView';

const directory = { label: '查看宗门列表', command: '/宗门列表' };
const profile = { label: '查看个人资料', command: '/我' };

export default onResponse(selects, async e => {
  const [, next] = useEvent();
  const view = guildMemberView(e, 'guild.dissolve', '解散宗门', true, [directory, profile]);

  try {
    const loaded = await runRobotBusiness(e, 'guild.dissolve', {}, parseRobotGuildDissolve, next, view.render, undefined, view.handleError);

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
              '状态：待确认解散。',
              '权限：仅宗主。',
              '影响：解散不可恢复，所有成员将失去宗门身份，待审核申请取消。',
              '返还：宗门灵石将平分给所有成员（整数份额），实际金额以结算为准。',
              '条件：宗门未结算红包需领完或过期回收。',
              '确认有效期：' + (d.confirmationExpiresInSeconds ?? 60) + '秒。'
            ]
          }
        ],
        [[{ label: '确认解散', command: '/解散宗门' }], [{ command: '/取消解散宗门', label: '取消解散宗门' }, backToGuild]]
      );

      return;
    }
    await view.send([
      {
        title: d.guildName,
        id: d.guildId,
        lines: [
          '状态：解散成功。',
          '成员去向：' + d.memberCount + ' 位成员已离开原宗门。',
          '返还：每位成员 ' + d.refundPerMember + ' 灵石。',
          '申请：原待审核申请已取消。',
          d.message
        ]
      }
    ]);
  } catch {
    await view.pending();
  }
});
