import type { GuildHomeQueryData } from '@src/api/schemas/guild-home-query';
import { formatGuildShopAutoRefreshHours } from '@src/response-apps/guild/autoRefreshShop/view';
import { Format } from 'alemonjs';
import { section as bubbleSection } from '@src/response/presentation';

export type GuildHomeSection = '活动' | '资料' | '管理';
type Button = { label: string; command: string };

/** Visibility follows GuildPermissionAllowed and the existing home permission facts. */
export function guildHomePermissions(data: GuildHomeQueryData) {
  const member = data.membership;
  const reviewer = !!member && (member.isDeputy || ['宗主', '副宗主', '长老'].includes(member.roleName ?? ''));
  const appoint = !!member && (member.isDeputy || ['宗主', '副宗主'].includes(member.roleName ?? ''));
  const leader = !!member?.isLeader && !member.isDeputy;

  return { reviewer, appoint, leader, upgrade: !!member?.canUpgrade, management: reviewer || !!member?.canUpgrade };
}

export function buildGuildHomePage(data: GuildHomeQueryData, section?: GuildHomeSection) {
  const { membership, guild, unlockLevels, storyline } = data;
  const md = Format.createMarkdown();
  const back = [{ label: '返回宗门', command: '/我的宗门' }];

  if (!membership || !guild) {
    return { title: '宗门', content: md.addText('获取宗门信息失败'), footer: back };
  }
  const permissions = guildHomePermissions(data);
  const quote = (lines: string[], actions: Button[] = []) => {
    const heading = /^【(.+)】$/.exec(lines[0] ?? '');

    md.addBlockquote(bubbleSection({ title: heading?.[1], lines: heading ? lines.slice(1) : lines, actions }));
  };
  const upgrade = (kind: 'level' | 'vein' | 'shop') => {
    const name = { level: '宗门', vein: '灵脉', shop: '商店' }[kind];
    const command = { level: '/提升宗门等级', vein: '/提升宗门灵脉', shop: '/提升宗门商店' }[kind];
    const cost = guild.upgrades?.find(item => item.kind === kind);
    const currentLevel = { level: guild.level, vein: guild.veinLevel, shop: guild.shopLevel }[kind];
    const lines =
      !cost || cost.status === 'unavailable'
        ? [`状态：${cost?.reason ?? '升级条件暂不可用，请稍后查看'}`, `当前等级：${currentLevel ?? '未开放'}`]
        : [
            cost.status === 'ready' ? '状态：可升级，待确认。' : '状态：暂不可升级。',
            `等级：${cost.currentLevel} → ${cost.targetLevel}`,
            ...(kind === 'vein' && cost.miningQuota ? [`灵石收益：采矿每小时基础入池 ${cost.miningQuota.current} → ${cost.miningQuota.target} 灵石`] : []),
            `消耗：宗门声望${cost.prestigeCost} · 当前${guild.prestige}`,
            `消耗：宗门灵石${cost.spiritStoneCost} · 当前${guild.spiritStone}`,
            ...(cost.prestigeMissing || cost.spiritStoneMissing
              ? [
                  `还差：${[cost.prestigeMissing ? `声望${cost.prestigeMissing}` : '', cost.spiritStoneMissing ? `灵石${cost.spiritStoneMissing}` : ''].filter(Boolean).join('、')}`
                ]
              : []),
            ...(cost.status === 'blocked' ? [`条件：${cost.reason}`] : ['说明：确认后由服务端重新校验条件和费用。']),
            ...(kind === 'level'
              ? ['收益：宗门等级及相应容量、设施等级上限按新等级配置生效。']
              : kind === 'shop'
                ? ['收益：商店等级提高，商品开放条件以商店实际显示为准。']
                : [])
          ];

    md.addBlockquote(
      bubbleSection({
        title: `${name}升级`,
        lines,
        actions: permissions.upgrade && cost?.status === 'ready' ? [{ label: `确认升至${cost.targetLevel}级`, command }] : []
      })
    );
  };
  const currentCommand = section ? `/我的宗门 ${section}` : '/我的宗门';
  const header = [
    { label: '宗门', command: '/我的宗门' },
    { label: '演武', command: '/我的宗门 活动' },
    { label: '宗门志', command: '/我的宗门 资料' }
  ].map(button => ({ ...button, selected: button.command === currentCommand }));

  const guildName = membership.guildName ?? '';
  const position = membership.isDeputy ? '代理宗主' : (membership.roleName ?? '未知');
  const storylineText = storyline.initialized ? (storyline.allCleared ? '今日主线已全部通关' : `主线战况：第${storyline.stageIndex}关`) : '主线战况：待查看';

  const leaderTag = guild.leader.name?.trim() ? guild.leader.name + ' #' + guild.leader.userId : '#' + guild.leader.userId;
  const requirements = guild.minRealmName ? '入宗要求：' + guild.minRealmName + '及以上' : '入宗要求：无额外境界要求';
  const titles =
    guild.titles
      .map(title => title.trim())
      .filter(Boolean)
      .join('、') || '无';

  md.addBlockquote(
    bubbleSection({
      title: guildName || '宗门',
      id: membership.guildId,
      lines: [
        '状态：已加入宗门。',
        '身份：' + position,
        '等级：' + guild.level + '级',
        '宗主：' + leaderTag,
        '成员人数：' + guild.memberCount + '/' + guild.memberCapacity,
        requirements,
        '称号：' + titles
      ],
      actions: [
        ...(permissions.management && section !== '管理' ? [{ label: '议事', command: '/我的宗门 管理' }] : []),
        ...(!section && permissions.leader ? [{ label: '改名', command: '/宗门改名' }] : [])
      ]
    })
  );
  if (section === '活动') {
    quote(
      ['【宗门演武】', storylineText],
      [
        { label: '宗门主线', command: '/宗门主线' },
        { label: '宗门活动', command: '/宗门活动' },
        // { label: '宗门大比', command: '/宗门大比' }, // 宗门大比下架
        { label: '灵脉攻防战', command: '/灵脉攻防战' }
      ]
    );
    quote(
      ['【同门往来】', `同门：${guild.memberCount}/${guild.memberCapacity}`],
      [
        { label: '红包', command: '/宗门红包' },
        { label: '成员', command: '/宗门成员列表' },
        { label: '飞信', command: '/飞信 宗门' },
        { label: '精华', command: '/宗门精华' }
      ]
    );

    return { title: '宗门 · 演武', header, content: md, footer: back };
  }
  if (section === '管理') {
    if (!permissions.management) {
      quote(['【宗门议事】', `当前身份：${position}`, '宗门事务由宗主、副宗主与长老主持。']);

      return { title: '宗门 · 议事', header, content: md, footer: back };
    }
    quote(['【宗门议事】', `当前身份：${position}`]);
    if (permissions.reviewer) {
      quote(
        ['【同门事务】', `同门：${guild.memberCount}/${guild.memberCapacity} · 待入宗申请：${data.pendingApplications}`],
        [
          { label: '审核', command: '/宗门审核' },
          { label: '成员', command: '/宗门成员列表' },
          { label: '移除成员', command: '/踢出成员' },
          { label: '精华', command: '/宗门精华' },
          ...(permissions.appoint ? [{ label: '改职', command: '/宗门改职' }] : []),
          { label: '卸任', command: '/卸任' }
        ]
      );
    }
    if (permissions.upgrade) {
      upgrade('level');
      if (guild.veinLevel !== null) {
        upgrade('vein');
      }
      if (guild.shopLevel !== null) {
        upgrade('shop');
      }
      quote([], [{ label: '战备', command: '/宗门战备' }]);
    }
    if (membership.isLeader && guild.shopLevel !== null) {
      quote(
        [
          '【宗门商店】',
          `${guild.shopLevel}级 · 自动刷新：${guild.shopAutoRefresh.enabled ? formatGuildShopAutoRefreshHours(guild.shopAutoRefresh.hours) : '未开启'}`
        ],
        [{ label: '自动刷新', command: '/宗门商店自动刷新' }]
      );
    }
    if (permissions.leader) {
      quote(
        ['【宗主事务】'],
        [
          { label: '改名', command: '/宗门改名' },
          { label: '入宗门槛', command: '/设置申请宗门最低境界' },
          { label: '转让宗主', command: '/宗主转让' },
          { label: '宗主请假', command: '/宗主请假' },
          { label: '解散', command: '/解散宗门' }
        ]
      );
    } else if (membership.isDeputy) {
      quote(['【入宗要求】', guild.minRealmName ? `${guild.minRealmName}及以上` : '无境界要求'], [{ label: '入宗门槛', command: '/设置申请宗门最低境界' }]);
    }

    return { title: '宗门 · 议事', header, content: md, footer: permissions.upgrade ? [{ label: '返回宗门（取消升级）', command: '/我的宗门' }] : back };
  }
  if (section === '资料') {
    quote([
      '【宗门底蕴】',
      `灵石：${guild.spiritStone}/${guild.spiritStoneCap} · 声望：${guild.prestige}/${guild.prestigeCap}`,
      `灵脉：${guild.veinLevel === null ? '未开放' : `${guild.veinLevel}级`}`
    ]);
    const shopText = guild.shopLevel === null ? (unlockLevels.shop ? `${unlockLevels.shop}级开放` : '未开放') : `${guild.shopLevel}级`;
    const refreshText = guild.shopAutoRefresh.enabled ? ` · 自动刷新：${formatGuildShopAutoRefreshHours(guild.shopAutoRefresh.hours)}` : '';

    quote(['【宗门商店】', `等级：${shopText}${refreshText}`]);
    quote([
      '【同门名册】',

      guild.viceLeaderLimit > 0
        ? `副宗主：${guild.viceLeaderCount}/${guild.viceLeaderLimit}`
        : `副宗主：${unlockLevels.viceLeader ? `${unlockLevels.viceLeader}级宗门开放` : '未开放'}`,
      guild.elderLimit > 0 ? `长老：${guild.elderCount}/${guild.elderLimit}` : `长老：${unlockLevels.elder ? `${unlockLevels.elder}级宗门开放` : '未开放'}`
    ]);
    quote(
      ['【宗门记事】'],
      [
        { label: '简介', command: '/宗门简介' },
        { label: '公告', command: '/宗门公告' },
        { label: '日志', command: '/宗门日志' },
        { label: '成员', command: '/宗门成员列表' }
      ]
    );
    quote(
      ['【同门去留】', `当前身份：${position}`],
      [
        { label: '退出宗门', command: '/退出宗门' },
        { label: '弹劾宗主', command: '/弹劾宗主' }
      ]
    );

    return { title: '宗门 · 宗门志', header, content: md, footer: back };
  }
  if (guild.notice?.trim()) {
    quote(['【宗门公告】', guild.notice]);
  }
  quote(['【宗门资源】', `灵石：${guild.spiritStone}/${guild.spiritStoneCap}`, `声望：${guild.prestige}/${guild.prestigeCap}`]);
  quote([`灵脉：${guild.veinLevel === null ? '未开放' : `${guild.veinLevel}级`}`]);
  const shopText = guild.shopLevel === null ? (unlockLevels.shop ? `${unlockLevels.shop}级开放` : '未开放') : `${guild.shopLevel}级`;
  const refreshText = guild.shopAutoRefresh.enabled ? ` · 自动刷新：${formatGuildShopAutoRefreshHours(guild.shopAutoRefresh.hours)}` : '';

  quote(
    [`商店：${shopText}${refreshText}`],
    [
      ...(guild.shopLevel !== null ? [{ label: '商店', command: '/宗门商店' }] : []),
      ...(membership.isLeader && guild.shopLevel !== null ? [{ label: '自动刷新', command: '/宗门商店自动刷新' }] : [])
    ]
  );
  quote(
    [storylineText],
    [
      { label: '查看', command: '/宗门主线' },
      { label: '战备', command: '/宗门战备' },
      { label: '宗门排行', command: '/排行榜 宗门榜' }
    ]
  );
  quote(['日常、养成与宗门对抗'], [{ label: '宗门活动', command: '/宗门活动' }]);
  quote(
    [
      '【同门事务】',
      `副宗主人数：${guild.viceLeaderCount}/${guild.viceLeaderLimit}`,
      `长老人数：${guild.elderCount}/${guild.elderLimit}`,
      ...(permissions.reviewer ? [`待入宗申请：${data.pendingApplications}`] : [])
    ],
    permissions.reviewer ? [{ label: data.pendingApplications > 0 ? `审核(${data.pendingApplications})` : '审核', command: '/宗门审核' }] : []
  );

  return {
    title: '我的宗门',
    header,
    content: md,
    footer: [
      [
        { label: '日常', command: '/宗门日常' },
        { label: '周常', command: '/宗门周常' },
        { label: '同门', command: '/宗门成员列表' }
      ],
      [
        { label: '飞信', command: '/飞信 宗门' },
        { label: '宗门列表', command: '/宗门列表' }
      ]
    ]
  };
}
