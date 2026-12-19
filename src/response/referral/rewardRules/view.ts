import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { referralRuleDecoder } from '@src/api/bot/referral-robot-query';
import { selects } from '@src/response/config';
import { buildBubble } from '@src/response/presentation';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { onResponse, useEvent } from 'alemonjs';
import { backToReferral, referralRefusal, viewInvitees } from '../receipt';
import { referralRecoveryTips } from '@src/response/referralRecovery';

const rules = {
  count: { title: '人数奖励', operation: 'referral.rules-count' },
  realm_level: { title: '境界奖励', operation: 'referral.rules-realm' },
  vip_level: { title: 'VIP奖励', operation: 'referral.rules-vip' }
} as const;

export function referralRulePage(kind: keyof typeof rules) {
  const { title, operation } = rules[kind];

  return onResponse(selects, async e => {
    const [message] = useMessage();
    const [, next] = useEvent();
    const frame = { isPrivate: isPrivateEvent(e), bid: e.UserId, title };
    const refusal = referralRefusal(e, operation, title, () => '奖励规则加载失败。');
    let loaded;

    try {
      loaded = await runRobotBusiness(e, operation, {}, referralRuleDecoder(kind), next, refusal.render, undefined, refusal.handleError);
    } catch {
      await refusal.fallback('查询失败，请稍后再试');

      return;
    }
    if (loaded.handled) { return; }
    const result = loaded.data;
    const emptyTip = referralRecoveryTips(operation, '暂无奖励配置')[0];

    await message.send(
      buildBubble({
        ...frame,
        sections: [
          {
            lines: [
              result.groups.length ? '状态：已加载奖励规则。' : '状态：暂无奖励配置。',
              `已邀请人数：${result.inviteCount}人`,
              `本类待领取：${result.pendingCount} 条`,
              ...(result.pendingCount > 0 ? ['说明：领取入口将领取全部当前可领取的邀请奖励。'] : []),
              ...(!result.groups.length ? [`说明：${emptyTip.description}`] : [])
            ],
            actions: result.pendingCount > 0 ? [{ label: '领取邀请奖励', command: '/领取邀请奖励' }] : undefined
          },
          ...result.groups.map(group => ({
            title: group.threshold,
            lines: [`状态：${group.icon} ${group.tag}`, ...group.rewards.map(reward => `奖励：${reward}`)]
          }))
        ],
        footer: [[viewInvitees], [backToReferral]]
      })
    );
  });
}
