import { exactInteger } from '@src/api/core/exact-json';
import { formatNumber } from '@src/utils/formatHelper';
import { useMessage } from '@src/utils/useMessage';
/**
 * 宗门商店
 * - /宗门商店      ：查看商店
 * - /宗门商店 刷新 ：预览本次刷新费用
 */

import { runRobotBusiness } from '@src/response/robotBusiness';
import { confirmBubble, resultBubble, buildBubble, type BubbleSection } from '@src/response/presentation';
import { guildShopRefreshReference, parseRobotGuildShop } from '@src/api/bot/guild-shop-robot-query';
import { buildGuildShopDisplay } from './view';
import { selects } from '@src/response/config';

import { shopFeedback, shopBack, guildBack } from './feedback';
import { onResponse, useEvent } from 'alemonjs';
/** 宗门商店导航 */
const SHOP_HEADER = [
  { label: '刷新预览', command: '/宗门商店 刷新' },
  { label: '经营', command: '/宗门活动 宗门经营' }
];

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;
  const [, next] = useEvent();
  const rawText = (e.MessageText ?? '').trim();
  const refresh = rawText.match(/^(?:[!！/#＃])?宗门商店\s+刷新(?:\s+(.+))?$/);
  const reference = refresh?.[1];
  const isRefresh = refresh !== null;

  const operation = isRefresh ? 'guild.shop-refresh' : 'guild.shop';
  const feedback = shopFeedback(e, operation, !!reference);

  if (reference && !guildShopRefreshReference.test(reference)) {
    await feedback.render({ title: '宗门商店', heading: '', text: '刷新确认编号无效，请重新发送 /宗门商店 刷新', buttons: [], advice: [] });

    return;
  }
  const loaded = await runRobotBusiness(
    e,
    operation,
    isRefresh ? (reference ? { reference } : { preview: true }) : {},
    (value, uid) => parseRobotGuildShop(value, isRefresh, uid),
    next,
    feedback.render,
    undefined,
    feedback.handleError
  ).catch(async () => {
    await feedback.failed();

    return { handled: true as const };
  });

  if (loaded.handled) {
    return;
  }
  const data = loaded.data;

  if (data.outcome === 'preview') {
    await message.send(
      confirmBubble({
        isPrivate,
        bid,
        title: '宗门商店 · 确认刷新',
        target: ['结果：重新上架商品，重置全体成员兑换记录', '有效期：60 秒', '手动与自动刷新共用每日次数'],
        costs: [`消耗：${formatNumber(data.cost)} 宗门灵石`],
        actions: [{ label: '确认刷新', command: `/宗门商店 刷新 ${data.reference}` }],
        back: { label: '取消并返回商店', command: '/宗门商店' }
      })
    );

    return;
  }
  if (data.outcome === 'receipt') {
    await message.send(
      resultBubble({
        isPrivate,
        bid,
        title: '宗门商店',
        status: 'done',
        lines: [
          '结果：刷新成功，已记入宗门日志',
          '商品列表暂时无法加载，请返回商店查看。',
          `消耗：${formatNumber(data.receipt.cost)} 宗门灵石`,
          `今日剩余：${data.receipt.remaining} 次`
        ],
        footer: [shopBack, guildBack]
      })
    );

    return;
  }
  const refreshReceipt = data.receipt;
  const { contributionPoints, shopItems, autoRefreshEnabled, autoRefreshHours, autoRefreshStatusText, refreshDailyLimit, isLeader } = buildGuildShopDisplay(
    data.page
  );

  const sections: BubbleSection[] = [];

  if (refreshReceipt) {
    sections.push({
      lines: [
        '结果：刷新成功，已记入宗门日志',
        `消耗：${formatNumber(refreshReceipt.cost)} 宗门灵石 · 今日剩余：${refreshReceipt.remaining}/${refreshDailyLimit} 次`
      ]
    });
  }
  const autoRefreshButtons = isLeader
    ? [
        { label: autoRefreshEnabled ? '自动刷新' + autoRefreshHours.join('/') : '自动刷新', command: '/宗门商店自动刷新' },
        ...(autoRefreshEnabled ? [{ label: '关闭自动刷新', command: '/宗门商店自动刷新 关闭' }] : [])
      ]
    : [];

  sections.push({
    lines: [`贡献点：${formatNumber(contributionPoints)}`, `每日刷新上限：${refreshDailyLimit} 次（手动与自动共用）`, `自动刷新：${autoRefreshStatusText}`],
    actions: shopItems.length ? autoRefreshButtons : []
  });
  if (!shopItems.length) {
    sections.push({ lines: ['暂无商品'] });
  }
  for (const item of shopItems) {
    if (item.locked) {
      sections.push({ title: `【${item.index}】${item.slotName}`, lines: [item.statusText] });
      continue;
    }
    const slot = item.slotName ? `【${item.index}·${item.slotName}】` : `【${item.index}】`;
    const category = item.categoryLabel ? `【${item.categoryLabel}】` : '';
    const name = item.itemName.trim() || '未知商品';
    const quantity = formatNumber(exactInteger(item.quantity));
    const price = formatNumber(exactInteger(item.price));

    sections.push({
      title: slot + category,
      lines: [`${name} ×${quantity}（${item.statusText}）`, `价格：${price} 贡献点`],
      actions: item.canExchange ? [{ label: '兑换', command: '/宗门商店兑换 ' + item.index }] : []
    });
  }
  await message.send(buildBubble({ isPrivate, bid, title: '宗门商店', header: SHOP_HEADER, sections, footer: [guildBack] }));
});
