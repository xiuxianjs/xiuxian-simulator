import { routine } from '@src/response/taskPanel/routine';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseBackendRechargeRights } from '@src/api/bot/recharge-rights-queries';
import { parseSpiritVein, parseSpiritVeinCalendar } from '@src/api/bot/treasures';
import { requestRobotBusiness } from '@src/api/bot/robot-business';
import { createBackendRequestContext } from '@src/api/bot/context';
import { getBackendFirstRechargeInfo } from '@src/api/bot/first-recharge-queries';
import { getBackendWorldMilestoneView } from '@src/api/bot/world-milestone-queries';
import { selects } from '@src/response/config';
import { getCommandBusinessErrorMessage } from '@src/utils/commandError';
import { section } from '@src/response/presentation/sections';
import { addOptions, FormatGui } from '@src/utils/messageHelper';
import { formatGameTime, formatGameDate } from '@src/utils/gameTime';
import { Format, logger, onResponse, useEvent } from 'alemonjs';

type RightsButton = { label: string; command: string };
const monthActions = [{ label: '一键领取月卡', command: '/一键领取月卡' }, routine];
const manual = (buttons: RightsButton[]) => buttons.map(button => ({ ...button, autoEnter: false }));
const leaseStatus = (lease: ReturnType<typeof parseSpiritVein>) => lease.active ? '生效中' : lease.endDate ? (lease.claimableDays > 0 ? '已到期 · 可补领' : '已到期') : '未开通';
const leaseClaimable = (lease: ReturnType<typeof parseSpiritVein>) => lease.claimableDays > 0 && lease.claimableCrystal > 0;

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const bid = e.UserId;
  const isPrivate = isPrivateEvent(e);
  const rawDetail = e.MessageText.trim().replace(/^[/#＃!！]?我的权益\s*/, '');
  const detail = rawDetail.replace(/\s+\d+$/, '');
  let refreshCommand = ['灵脉租契', '月卡', '月卡日历', '金手指'].includes(detail) ? `/我的权益 ${detail}` : '/我的权益';
  const monthPage = Number(rawDetail.match(/^月卡日历\s+(\d+)$/)?.[1] ?? 1);

  if (detail === '月卡日历' && Number.isSafeInteger(monthPage) && monthPage > 1) {
    refreshCommand = `/我的权益 月卡日历 ${monthPage}`;
  }
  const footer = manual([
    { label: '返回权益', command: '/我的权益' },
    { label: '充值', command: '/充值' }
  ]);
  const recovery = () => manual([
      { label: '刷新', command: refreshCommand },
      ...(refreshCommand !== '/我的权益' ? [{ label: '返回权益', command: '/我的权益' }] : []),
      { label: '我的订单', command: '/我的订单' }
    ]);
  const queryFailure = async (title: string, text: string) => {
    await message.send(FormatGui({ isPrivate, bid, title, content: Format.createMarkdown().addText(text), footer: recovery() }));
  };
  const send = async (title: string, content: ReturnType<typeof Format.createMarkdown>) => {
    await message.send(FormatGui({ isPrivate, bid, title, content, footer }));
  };

  try {
    const md = Format.createMarkdown();
    const block = (lines: string[], buttons: RightsButton[] = []) => {
      md.addBlockquote(section({ lines: lines.filter(Boolean), actions: manual(buttons) }));
    };

    if (/^灵脉租契(?:日历|\s+日历)(?:\s|$)/.test(rawDetail)) {
      const rawPage = rawDetail.replace(/^灵脉租契\s*日历/, '').trim();
      const page = rawPage ? Number(rawPage) : 1;

      if (!Number.isSafeInteger(page) || page < 1) {
        await send('灵脉租契收益日历', Format.createMarkdown().addText('日历页码须为正整数。'));

        return;
      }
      refreshCommand = `/我的权益 灵脉租契日历 ${page}`;
      const loaded = await runRobotBusiness(e, 'spirit-vein.calendar', { page }, parseSpiritVeinCalendar, next, reply => queryFailure('灵脉租契收益日历', reply.text)
      );

      if (loaded.handled) {
        return;
      }
      const calendar = loaded.data;
      const hasRewards =
        calendar.claimableDays === undefined ? calendar.items.some(day => day.state === 'claimable' && day.spiritCrystal > 0) : calendar.claimableDays > 0;

      block([
        '灵脉租契收益按北京时间逐日解锁，到期后仍可补领已解锁收益。',
        `已购权益共 ${calendar.totalDays} 个收益日`,
        ...(calendar.claimableDays === undefined ? [] : [`全部页面可领取 ${calendar.claimableDays} 天`])
      ]);
      for (const day of calendar.items) {
        block([
          `第 ${day.day} 天 · ${day.rewardDate} · ${{ claimed: '已领取', claimable: '可领取', upcoming: '未到领取日' }[day.state]}`,
          `灵晶 ×${day.spiritCrystal}`
        ]);
      }
      if (!calendar.items.length) {
        block(['暂无收益日历。']);
      }
      await message.send(
        FormatGui({
          isPrivate,
          bid,
          title: '灵脉租契收益日历',
          content: md,
          nav: { current: calendar.page, total: calendar.totalPages, command: '/我的权益 灵脉租契日历 {page}', autoEnter: false },
          footer: manual([
            ...(hasRewards ? [{ label: '一键领取全部灵晶', command: '/灵脉租契 领取' }, routine] : []),
            { label: '权益详情', command: '/我的权益 灵脉租契' },
            { label: '查看续订', command: '/充值 灵脉租契' },
            { label: '我的订单', command: '/我的订单' }
          ])
        })
      );

      return;
    }
    if (detail === '灵脉租契') {
      const loaded = await runRobotBusiness(e, 'spirit-vein.overview', {}, parseSpiritVein, next, reply => queryFailure('灵脉租契详情', reply.text));

      if (loaded.handled) {
        return;
      }
      const lease = loaded.data;

      block([
        `灵脉租契 · ${leaseStatus(lease)}`,
        ...(lease.startDate ? [`权益开始：${lease.startDate.slice(0, 10)}`] : []),
        ...(lease.endDate ? [`权益截止：${lease.endDate.slice(0, 10)}`] : []),
        `剩余 ${lease.remainingDays} 个收益日`
      ]);
      block([
        `累计已领 ${lease.claimedDays === undefined ? '待获取' : `${lease.claimedDays} 天`} · 可领 ${lease.claimableDays} 天 · 未来 ${lease.futureDays === undefined ? '待获取' : `${lease.futureDays} 天`}`,
        ...(lease.totalDays === undefined ? [] : [`已购权益共 ${lease.totalDays} 个收益日`]),
        leaseClaimable(lease) ? `可领取灵晶 ${lease.claimableCrystal}（到期后仍可补领）` : '暂无可领取收益',
        ...(lease.rightsNote ? [lease.rightsNote] : []),
        '说明：按北京时间逐日解锁。续订顺延收益日，同日发放量保持一致。',
        ...(!lease.canPurchase && lease.purchaseUnavailableReason ? [`续订提示：${lease.purchaseUnavailableReason}`] : [])
      ]);
      block(
        [],
        [
          ...(leaseClaimable(lease) ? [{ label: '领取灵晶', command: '/灵脉租契 领取' }, routine] : []),
          { label: '收益日历', command: '/我的权益 灵脉租契日历' },
          { label: '查看续订', command: '/充值 灵脉租契' },
          { label: '我的订单', command: '/我的订单' }
        ]
      );
      await send('灵脉租契详情', md);

      return;
    }
    const loaded = await runRobotBusiness(e, 'membership.rights', {}, parseBackendRechargeRights, next, reply => queryFailure('我的权益', reply.text));

    if (loaded.handled) {
      return;
    }
    const data = loaded.data;
    const status = (active: boolean, expire: string | null) => (active ? '生效中' : expire ? '已过期' : '未开通');
    const expiry = (active: boolean, expire: string | null) => (expire ? `${active ? '到期' : '已到期'}：${formatGameTime(expire, 'YYYY-MM-DD HH:mm')}` : '');
    const mc = data.monthCard;
    const sp = data.seclusionPass;

    if (detail === '月卡' || detail === '月卡日历') {
      block([
        `月卡 · ${status(mc.active, mc.expireTime)}${mc.package ? ` · ¥${mc.package.priceAmount / 100}` : ''}`,
        expiry(mc.active, mc.expireTime),
        `剩余 ${mc.remainingDays} 天 · 可续期 ${mc.remainingQuota} 天 · 上限 ${mc.maxDays} 天`
      ]);
      block(
        [
          `可领 ${mc.daily.claimableCount} 天 · 累计已发 ${mc.daily.claimedCount} 天 · 后续待发 ${mc.daily.upcomingCount} 天`,
          '奖励按北京时间逐日解锁，到期后仍可补领已解锁奖励',
          ...((mc.daily.prepaidCount ?? 0) > 0 ? [`未解锁的 ${mc.daily.prepaidCount} 天奖励已历史发放，不会重复领取`] : []),
          ...(mc.daily.reviewRequired ? ['月卡购买记录待核对，暂不可领取，请联系管理员'] : [])
        ],
        [
          ...(!mc.daily.reviewRequired && mc.daily.claimableCount > 0 ? monthActions : []),
          { label: detail === '月卡日历' ? '月卡详情' : '奖励日历', command: detail === '月卡日历' ? '/我的权益 月卡' : '/我的权益 月卡日历' }
        ]
      );
      if (detail === '月卡日历') {
        const page = Math.max(1, Math.min(Math.ceil(mc.daily.calendarState.length / 7) || 1, monthPage));

        for (const day of mc.daily.calendarState.slice((page - 1) * 7, page * 7)) {
          block([
            `第 ${day.day} 天 · ${formatGameDate(day.rewardDate)} · ${day.prepaid ? '未解锁 · 历史已发' : mc.daily.reviewRequired && day.state === 'claimable' ? '待核对' : { claimed: '已领取', claimable: '可领取', upcoming: '未到领取日' }[day.state]}`
          ]);
        }
        if (!mc.daily.calendarState.length) {
          md.addText('暂无奖励日历');
        }
        await message.send(
          FormatGui({
            isPrivate,
            bid,
            title: '月卡奖励日历',
            content: md,
            nav: { current: page, total: Math.max(1, Math.ceil(mc.daily.calendarState.length / 7)), command: '/我的权益 月卡日历 {page}', autoEnter: false },
            footer
          })
        );

        return;
      }
      if (data.monthCardInstantRewards.length) {
        block(['奖励：开通即得', ...data.monthCardInstantRewards]);
      }
      block(
        [],
        [
          { label: mc.active ? '查看续期' : '查看开通商品', command: '/充值 月卡' },
          { label: '月卡特权', command: '/我的特权 月卡' }
        ]
      );
      await send('月卡详情', md);

      return;
    }
    if (detail === '金手指') {
      block([`金手指 · ${status(sp.active, sp.expireTime)}`, expiry(sp.active, sp.expireTime), `剩余 ${sp.remainingDays} 天 · 时长上限 ${sp.maxDays} 天`]);
      block([data.seclusionPriceText, ...data.seclusionRewards], [{ label: sp.active ? '查看续期商品' : '查看开通商品', command: '/充值 金手指' }]);
      await send('金手指详情', md);

      return;
    }
    // Only the overview loads secondary summaries. Failed sections remain unknown.
    const rightsUid = e.uid;
    const [first, world, leaseLoaded] = await Promise.allSettled([
      getBackendFirstRechargeInfo(bid, e.uid as number),
      getBackendWorldMilestoneView(bid, e.uid as number),
      // This secondary read must not dispatch a standalone middleware reply.
      requestRobotBusiness(e, 'spirit-vein.overview', {}, parseSpiritVein, createBackendRequestContext(e, 'spirit-vein.overview')).then(result => result.success && result.branch === 'business' && result.middleware.identity.account.playerId === rightsUid ? result.data : undefined
      )
    ]);
    const lease = leaseLoaded.status === 'fulfilled' ? leaseLoaded.value : undefined;
    const firstCount = first.status === 'fulfilled' ? first.value.tiers.filter(tier => tier.status === 'claimable').length : 0;
    const milestoneCount = world.status === 'fulfilled' && world.value.code === 'VIEW' ? world.value.unclaimedCount : 0;
    const milestoneBlockReason = world.status === 'rejected' ? getCommandBusinessErrorMessage(world.reason) : undefined;
    const monthClaimable = !mc.daily.reviewRequired && mc.daily.claimableCount > 0;
    const leaseCanClaim = lease && leaseClaimable(lease);
    const overview = Format.createMarkdown();
    const addSummary = (line: string, ...actions: RightsButton[]) => {
      overview.addText(line);
      addOptions(overview, manual(actions));
    };

    addSummary('等级：VIP ' + data.vipLevel, { label: '我的特权', command: '/我的特权' });
    if (monthClaimable) {
      addSummary('待领取：月卡 ' + mc.daily.claimableCount + ' 天', ...monthActions);
    }
    if (leaseCanClaim) {
      addSummary('待领取：灵脉租契 ' + lease.claimableDays + ' 天', { label: '领取租契灵晶', command: '/灵脉租契 领取' }, ...(monthClaimable ? [] : [routine]));
    }
    if (milestoneCount > 0) {
      addSummary('待领取：世界里程碑 ' + milestoneCount + ' 档', { label: '领取里程碑', command: '/里程碑 领取' });
    }
    if (monthClaimable || leaseCanClaim || milestoneCount > 0) {
      overview.addNewline();
    }
    addSummary(
      mc.daily.reviewRequired
        ? '状态：月卡购买记录待核对'
        : mc.active
          ? '有效期：月卡剩 ' + mc.remainingDays + ' 天'
          : '状态：月卡' + status(mc.active, mc.expireTime),
      { label: '月卡详情', command: '/我的权益 月卡' }
    );
    addSummary('状态：金手指' + status(sp.active, sp.expireTime), { label: '金手指详情', command: '/我的权益 金手指' });
    addSummary(lease ? '状态：灵脉租契' + leaseStatus(lease) : '状态：灵脉租契暂未获取', { label: '租契详情', command: '/我的权益 灵脉租契' });
    if (milestoneBlockReason) {
      overview.addText('状态：世界里程碑暂未解锁').addNewline().addText(milestoneBlockReason).addNewline();
    }
    await message.send(
      FormatGui({
        isPrivate,
        bid,
        title: '我的权益',
        content: Format.createMarkdown().addBlockquote(overview),
        footer: [
          manual([
            { label: firstCount > 0 ? '首充奖励 · 待领 ' + firstCount + ' 档' : '首充奖励', command: '/礼包奖励' },
            { label: '新人返利', command: '/新人返利' },
            { label: '周周返利', command: '/周周返利' }
          ]),
          manual([
            { label: '世界里程碑', command: '/里程碑' },
            { label: '充值', command: '/充值' },
            { label: '我的订单', command: '/我的订单' }
          ])
        ],
        bar: false
      })
    );
  } catch (error) {
    logger.error('我的权益查询失败:', error);
    await message.send(
      FormatGui({
        isPrivate,
        bid,
        title: '我的权益',
        content: Format.createMarkdown().addText(detail.startsWith('灵脉租契') ? '灵脉租契权益暂未获取，请稍后重试。' : '状态：权益暂未获取'),
        footer: recovery()
      })
    );
  }
});
