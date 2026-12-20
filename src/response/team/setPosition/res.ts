import { parseTargetSuggestions } from '@src/response/targetSuggestions';
import { useMessage } from '@src/utils/useMessage';
import { resolvePositionTarget } from '@src/utils/teamTarget';
import { parseBackendTeamWorkflow } from '@src/api/bot/social-workflows';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { selects } from '@src/response/config';
import { onResponse, useMention, useEvent } from 'alemonjs';
import { teamWorkflowView } from '../workflowView';
import { memberCandidates, memberTargetLabel, STANDARD_TEAM_POSITIONS } from '../memberView';

const reasons = {
  invalid_position: '位置序号必须在1-3之间',
  not_in_team: '你还未加入队伍',
  not_leader: '你不是队长',
  target_not_in_team: '目标成员不在队伍中',
  same_position: '该成员已经在此位置'
};

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const [mention] = useMention();
  const view = teamWorkflowView(e, 'teams.position', '队伍位置设置');
  const args = (e.MessageText ?? '')
    .trim()
    .replace(/^[!！/#＃]?队伍位置设置(?:\s+|$)/, '')
    .split(/\s+/)
    .filter(Boolean);

  if (!args.length) {
    await view.send([
      {
        title: '选择队伍站位',
        lines: ['状态：请选择目标出战位置。', '权限：仅队长可调整。', '影响：目标位置已有队员时互换。'],
        actions: STANDARD_TEAM_POSITIONS.map(position => ({ label: `${position}号位`, command: `/队伍位置设置 ${position}` }))
      }
    ]);

    return;
  }
  const positionText = args.at(-1) ?? '';
  const position = Number(positionText);
  const supportedPosition = STANDARD_TEAM_POSITIONS.some(slot => slot === position);

  if (args.length > 2 || !/^\d+$/.test(positionText) || (args.length === 1 && !supportedPosition)) {
    await view.send([
      {
        lines: ['状态：位置参数无效。', '需要：当前普通队伍的出战位置为1至3的整数。', '说明：可先选择目标位置，再选择队员。'],
        actions: [{ label: '选择位置', command: '/队伍位置设置' }]
      }
    ]);

    return;
  }
  const target = args.length === 2 ? await resolvePositionTarget(e.UserId, args[0], mention) : null;

  try {
    const result = await runRobotBusiness(
      e,
      'teams.position',
      { ...(target ?? {}), position: position.toString(), suggestTargets: true },
      value => parseTargetSuggestions(value, raw => parseBackendTeamWorkflow(raw, 'position')),
      next,
      view.render,
      undefined,
      view.handleError
    );

    if (result.handled) {
      return;
    }
    if (result.data.mode === 'suggestions') {
      if (!supportedPosition) {
        await view.failure();

        return;
      }
      await message.send(memberCandidates(e, '队伍位置设置', result.data.ids, position, result.data.reason));

      return;
    }
    const data = result.data.result;

    if (!('outcome' in data)) {
      throw new Error('队伍操作响应不完整');
    }
    if (data.outcome === 'target_missing') {
      await view.send([
        {
          lines: ['状态：未找到有效的目标队员。', ...(supportedPosition ? [`目标位置：${position} 号位`] : []), '说明：从当前队伍成员核对编号，或直接 @目标。']
        }
      ]);

      return;
    }
    if (data.outcome !== 'updated') {
      if (data.outcome in reasons) {
        await view.render({ title: '', heading: '', text: reasons[data.outcome as keyof typeof reasons], buttons: [], advice: [] });

        return;
      }
      throw new Error('队伍操作响应不完整');
    }
    if (!supportedPosition || !target) {
      throw new Error('队伍位置回执不一致');
    }
    await view.send([
      {
        lines: [
          '状态：位置设置成功。',
          memberTargetLabel(target.targetUid, !!target.targetBid),
          `出战位置：${position} 号位`,
          '影响：若目标位置原有队员，双方出战位置已互换。',
          '说明：返回队伍查看完整站位。'
        ]
      }
    ]);
  } catch {
    await view.failure();
  }
});
