import { formatGameTime } from '@src/utils/gameTime';
import { useMessage } from '@src/utils/useMessage';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { buildBubble, type BubbleAction } from '@src/response/presentation';
import { appendMiddlewareAdvice, sendMiddlewareReply } from '@src/response/middlewareReply';
import { adviceRenderer } from '@src/response/feedbackRenderer';
import { getCommandBusinessErrorMessage } from '@src/utils/commandError';
import { teamRecoveryTips } from '@src/response/teamRecovery';
import { FormatGui } from '@src/utils/messageHelper';
import { Format } from 'alemonjs';
import type { GameEvent } from '@src/types/event';
import type { RobotMiddlewareReply } from '@src/api/bot/middleware-entry';
import type { parseBackendTeamBattleRecords } from '@src/api/bot/queries';
import { backToTeam } from './queryView';

export const backToBattleRecords = { label: '返回队伍战斗记录', command: '/队伍战斗记录' };

type BattleRecord = ReturnType<typeof parseBackendTeamBattleRecords>['records'][number];
export function battleRecordLines(record: BattleRecord) {
  const result =
    record.battleResult === 'win' ? '胜利' : record.battleResult === 'lose' ? '失败' : ['escape', 'flee'].includes(record.battleResult) ? '逃跑' : '结果待核对';
  const mode = record.battleMode === 'mainline' ? '主线' : record.battleMode === 'dungeon' ? '秘境' : '未知';

  return [
    `结果：${result}`,
    `玩法：${mode}`,
    `队伍编号：${record.teamId}`,
    `当时队长编号：${record.leaderUserId}`,
    `参战人数：${record.participantCount}`,
    `结算时间：${formatGameTime(record.settledAt)}`
  ];
}
export function battleSummary(record: BattleRecord) {
  return { title: record.targetLabel, id: record.id, lines: battleRecordLines(record) };
}

type BattleQuery = 'teams.battle-records' | 'teams.battle-detail';
export function battleQueryView(event: GameEvent, operation: BattleQuery, retry: string, listCommand = backToBattleRecords.command) {
  const [message] = useMessage(event);
  const isList = operation === 'teams.battle-records';
  const title = isList ? '队伍战斗记录' : '队伍战斗详情';
  const frame = { title, isPrivate: isPrivateEvent(event), bid: event.UserId };
  const backs = isList ? [backToTeam] : [{ ...backToBattleRecords, command: listCommand }, backToTeam];
  const failure = () => message.send(
      buildBubble({
        ...frame,
        sections: [{ lines: [`状态：${title}加载失败。`, '说明：可重试查询或返回。'] }],
        footer: [[{ label: '重试', command: retry }], backs]
      })
    );
  const renderReason = async (reason: string, advice: RobotMiddlewareReply['advice'] = [], buttons: BubbleAction[] = []) => {
    const tips = teamRecoveryTips(operation, reason.split('\n')[0]);
    const content = Format.createMarkdown().addText(`状态：${reason}`);
    const isBack = (command: string) => (!isList && command === backToBattleRecords.command) || backs.some(back => back.command === command);
    const navigation = buttons.filter(button => !isBack(button.command));

    for (const tip of [...tips, ...advice.filter(tip => !tips.some(local => local.command === tip.command))]) {
      if (isBack(tip.command) || navigation.some(button => button.command === tip.command)) {
        content.addNewline().addBlockquote(Format.createMarkdown().addText(tip.description));
      } else if (tip.command === '/队伍战斗记录 1') {
        content.addNewline().addBlockquote(Format.createMarkdown().addText(tip.description));
        navigation.push({ label: '返回第一页', command: tip.command });
      } else {
        appendMiddlewareAdvice(content, [tip]);
      }
    }
    await message.send(FormatGui({ ...frame, content, footer: [navigation, backs] }));
  };
  const render = async (reply: RobotMiddlewareReply) => {
    if (reply.quote || reply.blocks?.length || reply.rawLines || reply.nav || reply.shortages?.length || reply.treasureEffects) {
      await sendMiddlewareReply(
        event,
        { ...reply, title, buttons: [...reply.buttons.filter(button => !backs.some(back => back.command === button.command)), ...backs] },
        'footer',
        true
      );

      return;
    }
    const reason = reply.text.split('\n')[0];

    if (teamRecoveryTips(operation, reason).length || reply.advice.length || reply.buttons.length) {
      await renderReason(reply.text, reply.advice, reply.buttons);

      return;
    }
    await failure();
  };

  return {
    frame,
    backs,
    failure,
    renderReason,
    render: adviceRenderer(render),
    handleError: async (error: unknown) => {
      const reason = getCommandBusinessErrorMessage(error);

      if (reason === undefined) {
        return false;
      }
      await render({ title, heading: '', text: reason, buttons: [], advice: [] });

      return true;
    }
  };
}
