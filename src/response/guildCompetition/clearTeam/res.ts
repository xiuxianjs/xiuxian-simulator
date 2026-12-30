import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotCompetitionTeamAction } from '@src/api/bot/competition-team-robot-query';
import { selects } from '@src/response/config';
import { decisionArgs, teamPreview, teamView } from '../teamDecision';
import { onResponse, useEvent } from 'alemonjs';

export default onResponse(selects, async e => {
  const [, next] = useEvent();
  const command = '清空宗门大比队伍';
  const view = teamView(e, command);

  try {
    const args = decisionArgs(e.MessageText ?? '', command, {});
    const loaded = await runRobotBusiness(
      e,
      'competition.team-clear',
      args,
      value => {
        const preview = teamPreview(value);

        return preview ? { outcome: 'preview' as const, preview } : parseRobotCompetitionTeamAction(value, true);
      },
      next,
      reply => view.failure(reply.text)
    );

    if (loaded.handled) {
      return;
    }
    const result = loaded.data;

    if (result.outcome === 'preview') {
      return view.preview(result.preview);
    }
    if (result.outcome === 'usage') {
      return view.failure('队伍操作结果待核对');
    }
    await view.result(result.receipt, result.message);
  } catch (error) {
    await view.failure(error instanceof Error ? error.message : '队伍操作结果待核对');
  }
});
