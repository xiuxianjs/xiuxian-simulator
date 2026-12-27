import { detailOrigin } from '@src/response/detailOrigin';
import { exactInteger } from '@src/api/core/exact-json';
import { formatNumber } from '@src/utils/formatHelper';
import { formatGameTime } from '@src/utils/gameTime';
import { battleMemoryUrl } from '@src/utils/battleMemoryMessage';
import { useMessage } from '@src/utils/useMessage';
import { parseBackendTeamBattleDetail } from '@src/api/bot/queries';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { selects } from '@src/response/config';
import { buildBubble, type BubbleSection } from '@src/response/presentation';
import { commandCharacterLength } from '@src/utils/commandPrefix';
import { BUBBLE_LIMITS } from '@src/response/presentation/tokens';
import { onResponse, useEvent } from 'alemonjs';
import { battleQueryView, battleSummary } from '../battleView';

function memberRewards(reward: Record<string, unknown> | null): string[] {
  if (!reward) {
    return ['结算：暂无个人奖励记录。'];
  }
  try {
    const fields = [
      ['expGained', '修为', '+'],
      ['spiritStoneGained', '灵石', '+'],
      ['spiritCostPaid', '精力消耗', '']
    ] as const;
    const lines = fields.flatMap(([key, label, prefix]) => {
      const value = reward[key];

      return value === undefined || value === null ? [] : [`${label}：${prefix}${formatNumber(exactInteger(value))}`];
    });

    return lines.length ? lines : ['结算：暂无可展示的个人奖励数值。'];
  } catch {
    return ['结算：奖励数据待核对。'];
  }
}
export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const origin = detailOrigin(e.MessageText ?? '');
  const match = origin.input.match(/^(!|！|\/|#|＃)?队伍战斗详情\s+(\d+)$/);
  const recordId = Number(match?.[2] ?? 0);
  const retry = Number.isSafeInteger(recordId) && recordId > 0 ? `/队伍战斗详情 ${recordId}${origin.suffix}` : '/队伍战斗记录';
  const view = battleQueryView(e, 'teams.battle-detail', retry, origin.back('/队伍战斗记录'));

  try {
    const loaded = await runRobotBusiness(
      e,
      'teams.battle-detail',
      { recordId: recordId.toString() },
      value => {
        if (value && typeof value === 'object') {
          if ('found' in value && value.found === false) {
            return { found: false as const };
          }
          if ('error' in value && typeof value.error === 'string') {
            return { error: value.error };
          }
        }
        const detail = parseBackendTeamBattleDetail(value, recordId);
        const startedAt =
          value && typeof value === 'object' && 'startedAt' in value && typeof value.startedAt === 'string' ? formatGameTime(value.startedAt) : undefined;

        return { detail, startedAt };
      },
      next,
      view.render,
      undefined,
      view.handleError
    );

    if (loaded.handled) {
      return;
    }
    const result = loaded.data;

    if ('found' in result) {
      await view.renderReason('记录不存在');

      return;
    }
    if ('error' in result) {
      if (result.error === '你无权查看该队伍战斗记录' || result.error === '无权查看该队伍战斗记录') {
        await view.renderReason(result.error);
      } else {
        await view.failure();
      }

      return;
    }
    const { detail, startedAt } = result;
    const summary = battleSummary(detail);

    if (startedAt) {
      summary.lines.push(`开始时间：${startedAt}`);
    }
    const memberSections: BubbleSection[] = detail.members.map(member => ({
      title: member.userName || '未知',
      id: member.userId,
      suffix: member.isLeader ? '· 当时队长' : '· 参战队员',
      lines: [`出战位置：${member.position} 号位`, ...memberRewards(member.rewardSnapshot)]
    }));
    const logId = detail.battleLogId;
    const command = logId ? `/查看战斗过程 ${logId}` : undefined;
    const safeLogId = logId && [...logId].every(char => char.charCodeAt(0) >= 32 && char.charCodeAt(0) !== 127);
    const hasText = command && safeLogId && commandCharacterLength(command) <= BUBBLE_LIMITS.commandCharacters;

    await message.send(
      buildBubble({
        ...view.frame,
        sections: [
          summary,
          ...(memberSections.length ? memberSections : [{ lines: ['状态：暂无参战成员明细。'] }]),
          {
            lines: [!logId ? '战报：暂无可查看的战斗日志。' : hasText ? '战报：可查看文字记录或战斗回忆。' : '战报：可通过战斗回忆查看。'],
            actions: hasText ? [{ label: '查看战报（文字）', command }] : []
          }
        ],
        footer: [view.backs],
        keyboard: logId ? [[{ label: '战斗回忆', command: battleMemoryUrl(logId), type: 'link' }]] : undefined
      })
    );
  } catch {
    await view.failure();
  }
});
