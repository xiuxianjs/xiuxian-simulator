import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotCompetitionTeamAction, competitionAdjustArguments } from '@src/api/bot/competition-team-robot-query';
import { selects } from '@src/response/config';
import { decisionArgs, teamPreview, teamView } from '../teamDecision';
import { onResponse, useEvent } from 'alemonjs';

export default onResponse(selects, async e => {
  const [, next] = useEvent();
  const command = '调整宗门大比位置';
  const view = teamView(e, command);

  try {
    const args = decisionArgs(e.MessageText ?? '', command, competitionAdjustArguments(e.MessageText ?? ''));
    const loaded = await runRobotBusiness(
      e,
      'competition.position-adjust',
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
      return view.show(['指令格式：/调整宗门大比位置 [原位置(1-6)] [新位置(1-6)]']);
    }
    await view.result(result.receipt, result.message);
  } catch (error) {
    await view.failure(error instanceof Error ? error.message : '队伍操作结果待核对');
  }
});
