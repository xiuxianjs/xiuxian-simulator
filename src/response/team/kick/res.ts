import { parseTargetSuggestions } from '@src/response/targetSuggestions';
import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseTeamTargetMutation } from '@src/api/bot/team-actions';
import { selects } from '@src/response/config';
import { resolveRobotTarget } from '@src/utils/targetUid';
import { onResponse, useMention, useEvent } from 'alemonjs';
import { teamWorkflowView } from '../workflowView';
import { memberCandidates, memberTargetLabel } from '../memberView';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const [mention] = useMention();
  const target = await resolveRobotTarget(e.MessageText ?? '', mention);
  const view = teamWorkflowView(e, 'teams.kick', '踢出队员');

  try {
    const result = await runRobotBusiness(
      e,
      'teams.kick',
      { target, suggestTargets: true },
      value => parseTargetSuggestions(value, raw => parseTeamTargetMutation(raw, false)),
      next,
      view.render,
      undefined,
      view.handleError
    );

    if (result.handled) {
      return;
    }
    if (result.data.mode === 'suggestions') {
      await message.send(memberCandidates(e, '队伍踢出', result.data.ids, undefined, result.data.reason));

      return;
    }
    if (result.data.result.outcome === 'target_missing') {
      await view.send([{ lines: ['状态：未找到有效的目标队员。', '说明：从当前队伍成员核对编号，或直接 @目标。', '权限：仅队长可踢出其他成员。'] }]);

      return;
    }
    if (!target) {
      throw new Error('踢出队员回执不一致');
    }
    await view.send([
      {
        lines: [
          '状态：已将该玩家踢出队伍。',
          memberTargetLabel(target && 'uid' in target ? target.uid : undefined, !!target && 'bid' in target),
          '影响：目标成员已退出原队伍，其余成员继续留队。'
        ]
      }
    ]);
  } catch {
    await view.failure();
  }
});
