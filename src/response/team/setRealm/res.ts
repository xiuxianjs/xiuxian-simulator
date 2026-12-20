import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseTeamRealmUpdate } from '@src/api/bot/team-realm-update';
import { selects } from '@src/response/config';
import { onResponse, useEvent } from 'alemonjs';
import { teamWorkflowView } from '../workflowView';

const reasons = {
  cancel_noop: '本次未取消境界门槛，请查询当前队伍要求',
  realm_not_found: '境界不存在',
  not_in_team: '你还未加入队伍',
  not_leader: '你不是队长'
};

export default onResponse(selects, async e => {
  const [, next] = useEvent();
  const match = (e.MessageText ?? '').match(/^[!！/#＃]?设置队伍境界门槛(?:\s+(.+))?$/);

  if (!match) {
    return;
  }
  const view = teamWorkflowView(e, 'teams.realm', '设置队伍境界门槛');
  const realmName = match[1]?.trim();

  if (!realmName) {
    await view.send([
      {
        lines: ['状态：请输入完整境界名称。', '权限：仅队长可设置。', '影响：用于之后的入队校验，当前队员继续留队。', '使用方法：设置队伍境界门槛 境界名称'],
        actions: [
          { label: '输入境界', command: '/设置队伍境界门槛 ', autoEnter: false },
          { label: '查看境界', command: '/天书' }
        ]
      }
    ]);

    return;
  }
  const requested = realmName === '无' || realmName === '取消' ? null : realmName;

  try {
    const result = await runRobotBusiness(e, 'teams.realm', { realmName: requested }, parseTeamRealmUpdate, next, view.render, undefined, view.handleError);

    if (result.handled) {
      return;
    }
    const data = result.data;

    if (data.outcome !== 'updated') {
      await view.render({ title: '', heading: '', text: reasons[data.outcome], buttons: [], advice: [] });

      return;
    }
    if (!requested) {
      throw new Error('队伍境界回执不一致');
    }
    await view.send([{ lines: ['状态：队伍境界门槛已设置。', `境界门槛：${requested}`, '影响：之后的入队申请、邀请与加入按新门槛校验，当前成员继续留队。'] }]);
  } catch {
    await view.failure();
  }
});
