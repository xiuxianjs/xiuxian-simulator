import { formatGameDate, formatGameTime } from '@src/utils/gameTime';
import { commandText } from '@src/utils/commandPrefix';
import { markdownButtonLabel } from '@src/utils/buttonLabel';
import { appendMiddlewareAdvice } from '@src/response/middlewareReply';
import { masterRecoveryTips } from '@src/response/masterRecovery';
import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseMasterInfo } from '@src/api/bot/master-info-queries';
import type { MasterInfoRelation } from '@src/api/schemas/master-info-query';
import { sendSecondLayerLockedPage } from '@src/response/access/secondLayer';
import { selects } from '@src/response/config';
import { createQuoteMarkdown, FormatGui } from '@src/utils/messageHelper';
import { Format, onResponse, useEvent } from 'alemonjs';

const TABS = ['总览', '日常', '师父', '徒弟', '履历', '管理'] as const;
const HISTORY_GROUP_ORDER = ['已出师', '已叛离', '已逐出'];
const PAGE_SIZE = 5;

type Button = { label: string; command: string };

const relationLines = (relation: MasterInfoRelation): string[] => {
  const progress = relation.graduationProgress;
  const direction = (label: string, value: MasterInfoRelation['masterSupportProgress']) => `${label}：互动${value.interactionCount}次 · 活跃${value.activeDays}天 · 最近${formatGameDate(value.lastInteractionDate)} · 连续未互动${value.inactiveDays}天`;

  return [
    `拜师 ${formatGameDate(relation.startedAt)} · 互动 ${relation.interactionCount} 次 · 活跃 ${relation.activeDays} 天`,
    `出师：${progress.statusText}`,
    `关系 ${progress.relationDays}/${progress.requiredRelationDays} 天 · 活跃 ${progress.activeDays}/${progress.requiredActiveDays} 天`,
    `互动 ${progress.interactionCount}/${progress.requiredInteractionCount} 次 · 目标 ${progress.targetRealm ?? '金丹初期'}${(progress.targetReached ?? progress.reachedGoldenCore) ? '已达成' : '未达成'}`,
    `突破奖励 ${progress.breakthroughRewarded ? '已领取' : '未领取'} · 培养收益 ${relation.dailyProgress.rewardClosed ? '已停止' : '开放中'}`,
    direction('师父扶持', relation.masterSupportProgress),
    direction('徒弟回应', relation.discipleResponseProgress)
  ];
};

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const bid = e.UserId;
  const isPrivate = e.isPrivate ?? false;
  const args = e.MessageText.trim()
    .replace(/^[!！/#＃]?(?:我的师门|师门)\s*/, '')
    .split(/\s+/);
  const detailUid = args[0] === '徒弟详情' ? Number(args[1]) : undefined;
  const tab = detailUid !== undefined ? '徒弟' : (TABS.find(value => value === args[0]) ?? '总览');
  const rawPage = Number(args[1] ?? 1);
  const requestedPage = Number.isSafeInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  const view = detailUid !== undefined ? 'detail' : ({ 总览: 'home', 日常: 'daily', 师父: 'teacher', 徒弟: 'students', 履历: 'history', 管理: 'manage' } as const)[tab];
  const masterView = detailUid === undefined || (Number.isSafeInteger(detailUid) && detailUid > 0) ? `v1/${view}/${requestedPage}` : '';

  let result: ReturnType<typeof parseMasterInfo>;

  try {
    const loaded = await runRobotBusiness(e, 'master.info', { masterView }, parseMasterInfo, next);

    if (loaded.handled) {
      return;
    }
    result = loaded.data;
  } catch {
    const md = Format.createMarkdown().addText('状态：加载失败 · 获取师门信息失败，请稍后重试');

    appendMiddlewareAdvice(md, masterRecoveryTips('master.info', '获取师门信息失败'));
    await message.send(FormatGui({ isPrivate, bid, title: '我的师门', content: md, footer: [{ label: '重新查看', command: '/我的师门' }] }));

    return;
  }
  if (!result.access.allowed) {
    sendSecondLayerLockedPage({ bid, isPrivate, message, title: '我的师门', realmName: result.access.realmName ?? '未知' });

    return;
  }

  const md = Format.createMarkdown();

  for (const row of [TABS.slice(0, 3), TABS.slice(3)]) {
    for (const label of row) {
      const command = label === '总览' ? '/我的师门' : `/我的师门 ${label}`;

      md.addButton(markdownButtonLabel(label, label === tab), { data: commandText(command) }).addText(' ');
    }
    md.addNewline();
  }
  md.addNewline();
  const block = (lines: string[], buttons: Button[] = []) => md.addBlockquote(createQuoteMarkdown(lines, buttons));
  const teacher = result.discipleSide;
  const master = result.masterSide;
  const teacherId = teacher?.masterUserId ? ' #' + teacher.masterUserId : '';
  const findTeacher = [
    { label: '寻找师父', command: '/圣人榜' },
    { label: '拜师说明', command: '/拜师' }
  ];
  let back = { label: '返回总览', command: '/我的师门' };
  const disciples = master?.disciples ?? [];
  const projection = result.qqPage;
  const studentCount = projection?.students ?? disciples.length;
  const selfHistory = projection?.selfHistory ?? result.discipleHistory.length;
  const history = projection?.history ?? master?.history.length ?? 0;
  const historyCount = selfHistory + history;
  let nav: Parameters<typeof FormatGui>[0]['nav'];
  const paged = <T>(items: T[], command: string): T[] => {
    const count = projection?.students ?? items.length;
    const total = Math.max(1, Math.ceil(count / PAGE_SIZE));
    const page = Math.min(total, requestedPage);

    if (total > 1) {
      nav = { current: page, total, count, command };
    }

    return projection?.students !== undefined ? items : items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  };
  const virtueLine = master
    ? `师德 ${master.virtueProgress.progressExp}${master.virtueProgress.progressRequired === null ? '' : `/${master.virtueProgress.progressRequired}`} · ${master.virtueTitle}`
    : '';
  const addTitleBlock = (reward: NonNullable<NonNullable<typeof master>['titleReward']>, count: number) => {
    block(
      [
        `师门称号 · ${reward.displayTitleName}`,
        `累计出师 ${count}/${reward.requiredGraduatedCount} 人 · ${reward.owned ? '已获得' : reward.canClaim ? '可领取' : '未达成'}`
      ],
      [{ label: '师门成就', command: '/成就 师门' }, ...(reward.owned ? [{ label: '查看佩戴', command: '/我的称号' }] : [])]
    );
  };

  if (tab === '总览') {
    if (teacher) {
      block(
        [`师父 · ${teacher.displayMasterName}${teacherId} · ${teacher.displayMasterRealm}`, teacher.graduationProgress.statusText],
        [{ label: '师承详情', command: '/我的师门 师父' }]
      );
    }
    if (master) {
      block(
        [
          virtueLine,
          `门下 ${master.stats.activeDiscipleCount}/${master.stats.discipleCap}`,
          `累计收徒 ${master.stats.totalAcceptedDiscipleCount} · 出师 ${master.stats.totalGraduatedCount}`
        ],
        [{ label: '我的徒弟', command: '/我的师门 徒弟' }]
      );
      if (master.titleReward) {
        addTitleBlock(master.titleReward, master.stats.totalGraduatedCount);
      }
    }
    if (!teacher && (master || historyCount)) {
      block(['当前没有师父'], [{ label: '查看拜师条件', command: '/我的师门 师父' }]);
    }
    if (teacher || studentCount) {
      block(['今日培养'], [{ label: '师门日常', command: '/我的师门 日常' }]);
    }
    if (historyCount) {
      block([`师承履历 ${selfHistory} 段 · 收徒履历 ${history} 段`], [{ label: '查看履历', command: '/我的师门 履历' }]);
    }
    if (!teacher && !master && !historyCount) {
      block(
        ['暂无师承关系 · 尚未加入师门', '拜师范围：炼气三层至化神初期', '师父须达到筑基初期，境界高于你且有收徒名额。', '正式出师后不可再次拜师。'],
        [...findTeacher, { label: '我的信息', command: '/我的信息' }]
      );
    }
  } else if (tab === '师父') {
    if (!teacher) {
      block(['当前没有师父', '拜师范围：炼气三层至化神初期，师父境界须高于你。', '正式出师后不可再次拜师，离开师门后需核对冷却。'], findTeacher);
    } else {
      block([`${teacher.displayMasterName}${teacherId} · ${teacher.displayMasterRealm}`, ...relationLines(teacher)]);
      if (teacher.blessing) {
        block([`「师门赐福」修为 +${teacher.blessing.percent}%`, `持续至 ${formatGameTime(teacher.blessing.expireAt)}`]);
      }
      block(
        [teacher.graduationProgress.canGraduate ? '已满足出师条件' : '继续修行，与师父共同完成培养'],
        [{ label: '今日培养', command: '/我的师门 日常' }, ...(teacher.graduationProgress.canGraduate ? [{ label: '申请出师', command: '/申请出师' }] : [])]
      );
    }
  } else if (tab === '徒弟') {
    if (detailUid !== undefined) {
      back = { label: '返回徒弟列表', command: '/我的师门 徒弟' };
      const index = disciples.findIndex(item => item.discipleUserId === detailUid);
      const disciple = disciples[index];

      if (!disciple) {
        block(['当前徒弟中没有这位道友']);
      } else {
        const page = Math.floor((projection?.index ?? index) / PAGE_SIZE) + 1;

        block(
          [`${disciple.displayDiscipleName} #${disciple.discipleUserId} · ${disciple.displayDiscipleRealm}`, ...relationLines(disciple)],
          [
            { label: '今日培养', command: `/我的师门 日常 ${page}` },
            { label: '管理', command: `/我的师门 管理 ${page}` }
          ]
        );
        back.command = `/我的师门 徒弟 ${page}`;
      }
    } else {
      if (master) {
        md.addText(`门下 ${master.stats.activeDiscipleCount}/${master.stats.discipleCap}`).addNewline();
      }
      if (!disciples.length) {
        md.addText('当前没有在培养的徒弟');
      }
      for (const disciple of paged(disciples, '/我的师门 徒弟 {page}')) {
        block(
          [`${disciple.displayDiscipleName} #${disciple.discipleUserId} · ${disciple.displayDiscipleRealm}`, disciple.graduationProgress.statusText],
          [{ label: '详情', command: `/我的师门 徒弟详情 ${disciple.discipleUserId}` }]
        );
      }
    }
  } else if (tab === '日常') {
    if (teacher) {
      const daily = teacher.dailyProgress;

      block([
        `师父 · ${teacher.displayMasterName}`,
        ...(daily.rewardClosed
          ? ['培养收益已关闭 · 已满足出师条件']
          : [
              `今日传功 ${daily.teachCount}/${daily.teachLimit} · 赐福 ${daily.blessCount}/${daily.blessLimit} · 赐丹 ${daily.giftCount}/${daily.giftLimit}`,
              `有效互动 · ${daily.hasAnyActionToday ? '已完成' : '未完成'}`
            ])
      ]);
    }
    const active = disciples.map(item => item.dailyProgress).filter(daily => !daily.rewardClosed);
    const buttons: Button[] = [];

    if (projection?.actions?.teach ?? active.some(daily => daily.teachCount < daily.teachLimit)) {
      buttons.push({ label: '一键传功', command: '/一键传功' });
    }
    if (projection?.actions?.bless ?? active.some(daily => daily.blessCount < daily.blessLimit)) {
      buttons.push({ label: '一键赐福', command: '/一键赐福' });
    }
    if (projection?.actions?.gift ?? active.some(daily => daily.giftCount < daily.giftLimit)) {
      buttons.push({ label: '一键赐丹', command: '/一键赐丹' });
    }
    if (buttons.length) {
      block(['门下培养'], buttons);
    }
    for (const disciple of paged(disciples, '/我的师门 日常 {page}')) {
      const daily = disciple.dailyProgress;
      const done = daily.teachCount >= daily.teachLimit && daily.blessCount >= daily.blessLimit && daily.giftCount >= daily.giftLimit;

      block([
        `${disciple.displayDiscipleName} #${disciple.discipleUserId} · ${disciple.displayDiscipleRealm}`,
        ...(daily.rewardClosed
          ? ['培养收益已关闭 · 已满足出师条件']
          : [
              `传功 ${daily.teachCount}/${daily.teachLimit}`,
              `赐福 ${daily.blessCount}/${daily.blessLimit} · 消耗元力丹×1`,
              `赐丹 ${daily.giftCount}/${daily.giftLimit} · 消耗培元丹×2／筑基丹×1`,
              ...(done ? ['今日培养已完成'] : [])
            ])
      ]);
    }
    if (!teacher && !disciples.length) {
      md.addText('当前没有师门日常');
    }
  } else if (tab === '履历') {
    const histories = [
      ...result.discipleHistory.map(item => ({ ...item, role: '师父' })),
      ...(master?.history ?? []).map(item => ({ ...item, role: '徒弟' }))
    ].sort((a, b) => {
      const order = (status: string) => {
        const index = HISTORY_GROUP_ORDER.indexOf(status);

        return index < 0 ? HISTORY_GROUP_ORDER.length : index;
      };

      return order(a.statusText) - order(b.statusText);
    });

    if (!histories.length) {
      md.addText('暂无师门履历');
    }
    for (const history of paged(histories, '/我的师门 履历 {page}')) {
      block([
        `${history.role} · ${history.displayTargetName} · ${history.displayTargetRealm}`,
        history.statusText,
        `拜师 ${formatGameDate(history.startedAt)} · 结束 ${formatGameDate(history.finishedAt, '--')}`
      ]);
    }
  } else if (tab === '管理') {
    block(
      ['申请处理'],
      [
        { label: '拜师申请', command: '/同意拜师' },
        { label: '出师申请', command: '/同意出师' }
      ]
    );
    if (master?.titleReward) {
      addTitleBlock(master.titleReward, master.stats.totalGraduatedCount);
    }
    if (teacher) {
      const support = teacher.masterSupportProgress;

      block(
        [`师父 · ${teacher.displayMasterName}`, ...(support.canLeaveWithoutPenalty ? [`连续 ${support.inactiveDays} 天未扶持 · 可无损叛离`] : [])],
        [
          ...(teacher.graduationProgress.canGraduate ? [{ label: '申请出师', command: '/申请出师' }] : []),
          { label: support.canLeaveWithoutPenalty ? '无损叛离' : '叛离师门', command: '/叛离师门' }
        ]
      );
    }
    for (const disciple of paged(disciples, '/我的师门 管理 {page}')) {
      const canClear = disciple.discipleResponseProgress.canLeaveWithoutPenalty;

      block(
        [
          `${disciple.displayDiscipleName} #${disciple.discipleUserId} · ${disciple.displayDiscipleRealm}`,
          disciple.graduationProgress.statusText,
          ...(canClear ? [`连续 ${disciple.discipleResponseProgress.inactiveDays} 天未回应 · 可清退`] : [])
        ],
        [
          ...(disciple.graduationProgress.canGraduate ? [{ label: '出师', command: `/同意出师 ${disciple.discipleUserId}` }] : []),
          { label: canClear ? '清退' : '逐出', command: `/逐出师门 ${disciple.discipleUserId}` }
        ]
      );
    }
  }

  await message.send(
    FormatGui({
      isPrivate,
      bid,
      title: '我的师门',
      content: md,
      nav,
      footer: [...(tab === '总览' ? [] : [back]), { label: '师谱', command: '/师谱' }, { label: '圣人榜', command: '/圣人排行榜' }]
    })
  );
});
