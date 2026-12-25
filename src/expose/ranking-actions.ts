import { parseBackendBattleLeaderboard } from '../api/bot/battle-leaderboard-queries';
import type { RobotBusinessOperation } from '../api/bot/robot-business';
import { parseCollectionLeaderboard } from '../api/schemas/collection-leaderboard-query';
import { observation } from './mutation';
import { boolean, fields, integer, list, object, text } from './schema';

const entry = object(
  {
    ...fields(integer, 'rankChange rank playerId level exp unlocked score progress'),
    metric: text,
    name: text,
    balance: text,
    hidden: boolean
  },
  ['balance']
);
const board = object({ items: list(entry), self: entry, gap: text, scope: text, ...fields(integer, 'battlefield page total totalPages') }, [
  'self',
  'battlefield'
]);
const battleEntry = object({ rank: integer, uid: integer, name: text, power: text }, ['name']);

function ranking(label: string, operation: Extract<RobotBusinessOperation, `leaderboard.${string}`>, guild = false) {
  const war = operation === 'leaderboard.spirit-war';

  return observation<{ page?: number; battlefield?: number }>(
    '分页查询' + label + '。保留原数值字符串，不推断隐藏身份和余额。' + (war ? '可指定战场编号。' : ''),
    operation,
    object(
      {
        page: { type: 'integer', minimum: 1, maximum: guild ? 10 : 5 },
        ...(war ? { battlefield: { type: 'integer' as const, minimum: 1, maximum: 32768 } } : {})
      },
      ['page', 'battlefield']
    ),
    board,
    i => '/' + label + ' ' + (i.page ?? 1) + (i.battlefield ? ' ' + i.battlefield : ''),
    data => parseCollectionLeaderboard(data, guild),
    i => ({ ...i, page: i.page ?? 1 })
  );
}

export const rankingActions = {
  get_same_realm_battle_leaderboard: observation(
    '查询本人同境战力榜，战力以十进制字符串返回。',
    'leaderboard.battle-realm',
    object({}),
    object(
      {
        access: object({ ok: boolean, canUseSpar: boolean, realmName: text, region: text }, ['realmName', 'region']),
        leaderboard: object(
          {
            ...fields(integer, 'page totalPages total time'),
            list: list(battleEntry),
            nearby: list(battleEntry),
            self: battleEntry,
            building: boolean,
            complete: boolean
          },
          ['time', 'self']
        )
      },
      ['leaderboard']
    ),
    () => '/同境战力榜',
    data => {
      const { access, leaderboard } = parseBackendBattleLeaderboard(data);
      const convert = (row: NonNullable<typeof leaderboard>['list'][number]) => ({ ...row, power: String(row.power) });

      return {
        access,
        leaderboard: leaderboard && {
          ...leaderboard,
          list: leaderboard.list.map(convert),
          nearby: leaderboard.nearby.map(convert),
          self: leaderboard.self && convert(leaderboard.self)
        }
      };
    }
  ),
  get_guild_power_leaderboard: ranking('宗门实力榜', 'leaderboard.guild-power', true),
  get_guild_elite_leaderboard: ranking('宗门天骄榜', 'leaderboard.guild-elite', true),
  get_guild_level_leaderboard: ranking('宗门等级榜', 'leaderboard.guild-level', true),
  get_guild_prestige_leaderboard: ranking('宗门声望榜', 'leaderboard.guild-prestige', true),
  get_guild_wealth_leaderboard: ranking('宗门财富榜', 'leaderboard.guild-wealth', true),
  get_guild_vein_leaderboard: ranking('宗门灵脉榜', 'leaderboard.guild-vein', true),
  get_guild_activity_leaderboard: ranking('宗门活跃榜', 'leaderboard.guild-activity', true),
  get_guild_growth_leaderboard: ranking('宗门成长榜', 'leaderboard.guild-growth', true),
  get_guild_story_leaderboard: ranking('宗门主线榜', 'leaderboard.guild-story', true),
  get_spirit_war_leaderboard: ranking('灵脉宗门榜', 'leaderboard.spirit-war', true),
  get_spirit_stone_leaderboard: ranking('灵石榜', 'leaderboard.spirit-stone'),
  get_spirit_crystal_leaderboard: ranking('灵晶榜', 'leaderboard.spirit-crystal'),
  get_forge_leaderboard: ranking('锻造师榜', 'leaderboard.forge'),
  get_baolu_leaderboard: ranking('宝录收藏榜', 'leaderboard.baolu'),
  get_herbalist_leaderboard: ranking('灵植师榜', 'leaderboard.herbalist'),
  get_newcomer_leaderboard: ranking('同届新秀榜', 'leaderboard.newcomers'),
  get_spar_leaderboard: ranking('竞技周榜', 'leaderboard.spar'),
  get_merchant_leaderboard: ranking('珍宝楼商誉榜', 'leaderboard.merchants')
};
