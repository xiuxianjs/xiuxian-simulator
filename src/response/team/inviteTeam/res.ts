import { parseTargetSuggestions, targetSuggestionsBubble } from '@src/response/targetSuggestions';
import { useMessage } from '@src/utils/useMessage';
/**
 * 邀请入队
 * 指令：邀请入队 [目标玩家UID/@目标]
 */

import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseTeamTargetMutation } from '@src/api/bot/team-actions';
import { selects } from '@src/response/config';
import { MSG_TEAM } from '@src/constants/messages';
import { teamWorkflowView } from '../workflowView';
import { backToTeam } from '../queryView';
import { FormatGui } from '@src/utils/messageHelper';
import { resolveRobotTarget } from '@src/utils/targetUid';
import { Format, onResponse, useMention, useEvent } from 'alemonjs';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const [mention] = useMention();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;
  const messageText = e.MessageText || '';
  const targetUid = await resolveRobotTarget(messageText, mention);

  const view = teamWorkflowView(e, 'teams.invite', '邀请入队');
  let data;

  try {
    const result = await runRobotBusiness(
      e,
      'teams.invite',
      { target: targetUid, suggestTargets: true },
      value => parseTargetSuggestions(value, raw => parseTeamTargetMutation(raw, true)),
      next,
      view.render,
      undefined,
      view.handleError
    );

    if (result.handled) {
      return;
    }
    if (result.data.mode === 'suggestions') {
      await message.send(targetSuggestionsBubble(e, '邀请入队', result.data.ids, result.data.reason));

      return;
    }
    data = result.data.result;
  } catch {
    await view.failure();

    return;
  }
  if (data.outcome === 'target_missing') {
    await message.send(
      FormatGui({
        isPrivate,
        bid,
        title: '邀请入队',
        content: Format.createMarkdown().addText('状态：未找到有效的目标玩家，请核对真实UID，或直接 @已注册道友。'),
        footer: [[{ label: '查看好友', command: '/我的好友' }], [backToTeam]]
      })
    );

    return;
  }

  await view.send([
    {
      lines: [
        `状态：${data.autoAccepted ? MSG_TEAM.INVITE_AUTO_ACCEPTED : MSG_TEAM.INVITE_SENT}。`,
        ...(data.invitationId ? [`邀请编号：${data.invitationId}`] : []),
        ...(data.autoAccepted
          ? ['说明：可在我的队伍核对成员。']
          : ['说明：等待受邀道友处理。', ...(data.invitationId ? ['说明：取消邀请使用本次回执的邀请编号。'] : ['说明：本次回执未返回有效邀请编号。'])])
      ],
      actions: data.invitationId ? [{ label: '取消本次邀请', command: `/取消队伍邀请 ${data.invitationId}` }] : []
    }
  ]);
});
