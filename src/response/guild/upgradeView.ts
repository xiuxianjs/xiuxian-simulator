import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotGuildUpgrade } from '@src/api/bot/guild-upgrade-robot-query';
import type { GuildUpgradeKind } from '@src/api/bot/guild-upgrade';
import { selects } from '@src/response/config';
import { onResponse, useEvent } from 'alemonjs';
import { guildMemberView } from './memberView';

const guildUpgradeActions = {
  level: { name: '宗门等级', title: '宗门升级', action: { label: '查看宗门资料', command: '/我的宗门 资料' } },
  vein: { name: '灵脉', title: '宗门灵脉升级', action: { label: '查看宗门日常', command: '/宗门日常' } },
  shop: { name: '商店', title: '宗门商店升级', action: { label: '查看宗门商店', command: '/宗门商店' } }
} as const;
const review = { label: '查看升级条件', command: '/我的宗门 管理' };

export function guildUpgradeResponse(kind: GuildUpgradeKind) {
  return onResponse(selects, async e => {
    const [, next] = useEvent();
    const meta = guildUpgradeActions[kind];
    const operation = `guild.upgrade-${kind}` as const;
    const view = guildMemberView(e, operation, meta.title, true, [review, meta.action]);

    try {
      const loaded = await runRobotBusiness(e, operation, {}, value => parseRobotGuildUpgrade(value, kind), next, view.render, undefined, view.handleError);

      if (loaded.handled) {
        return;
      }
      const { receipt, message } = loaded.data;

      await view.send([
        {
          title: receipt.guildName,
          id: receipt.guildId,
          lines: [
            '状态：升级成功。',
            '等级：' + meta.name + ' ' + receipt.level + '级。',
            '消耗：宗门声望 ' + receipt.prestigeCost + '、宗门灵石 ' + receipt.spiritStoneCost,
            ...message.split('\n').filter(Boolean)
          ]
        }
      ]);
    } catch {
      await view.send([{ lines: ['状态：结果待核对。', '说明：请核对当前等级、宗门资源和原回执，再决定是否升级。'] }]);
    }
  });
}
