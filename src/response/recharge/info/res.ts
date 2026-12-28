import { trackFeatureOutcome } from '@src/response/mwFeatureTrack';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { activeFeatureText } from '@src/response/retiredFeatures';
import { useMessage } from '@src/utils/useMessage';
/**
 * 充值信息指令
 * 展示充值套餐、实际奖励与权益
 * 数据从 DB 读取，保证与后台配置一致
 */
import { parseRobotRechargeCatalog } from '@src/api/bot/recharge-info';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { selects } from '@src/response/config';
import { addOptions, FormatGui } from '@src/utils/messageHelper';
import { parseSpiritVein, parseTreasureDailyPacks } from '@src/api/bot/treasures';
import { createBackendRequestContext } from '@src/api/bot/context';
import { parseRechargePeriodicPacks } from '@src/api/bot/recharge-periodic-packs';
import { buildPeriodicPackFeedback, buildPeriodicPackProductPage } from '../periodicPackView';
import { handlePeriodicPackReset } from '../periodicPackReset';
import { showFirstRecharge } from '../firstRechargeInfo/res';
import type { BusinessFeedbackRenderer } from '@src/response/feedbackRenderer';
import { buildRechargeProductCard, buildSpiritVeinProductBlock, buildDailyPackProductPage, dailyPackSku } from '../productView';
import { Format, logger, onResponse, useEvent } from 'alemonjs';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = isPrivateEvent(e);
  const [, parentNext] = useEvent();
  const category = e.MessageText.trim().replace(/^[/#＃!！]?(?:充值说明|充值信息|充值)\s*/, '');
  const dailyCategory = /^(?:日礼包|每日礼包)(?:\s|$)/.test(category);
  const periodicCategory = /^(周礼包|月礼包)(?:\s|$)/.exec(category)?.[1];
  const periodicInput = periodicCategory ? category.split(/\s+/).slice(1) : [];
  const resetCommand = periodicCategory && ['重置', '确认重置'].includes(periodicInput[0]);
  const productCategory = ['道晶套餐', '月卡', '金手指', '优惠礼包', '灵脉租契'].find(name => name === category);
  const selected = periodicCategory ?? (dailyCategory ? '日礼包' : productCategory);
  const pageTitle = dailyCategory ? '每日礼包' : (selected ?? '充值');

  if ((dailyCategory || periodicCategory) && !isPrivate) {
    await message.send(
      FormatGui({
        isPrivate,
        bid,
        title: pageTitle,
        content: Format.createMarkdown().addText(
          resetCommand
            ? '礼包额度重置仅支持私聊，请在私聊中打开我的特权。'
            : `${dailyCategory ? '日礼包' : periodicCategory}仅支持私聊，请在私聊中发送 /充值 ${dailyCategory ? '日礼包' : periodicCategory}。`
        ),
        bar: false
      })
    );

    return;
  }
  if (resetCommand) {
    await handlePeriodicPackReset(e, periodicCategory === '周礼包' ? 'weekly' : 'monthly', periodicInput, parentNext);

    return;
  }

  const catalogPage = !selected || ['道晶套餐', '月卡', '金手指', '优惠礼包'].includes(selected);
  const retry = { label: '重试', command: selected ? '/充值 ' + selected : '/充值', autoEnter: false };
  const back = { label: '返回权益', command: '/我的权益', autoEnter: false };
  const sendFailure = async (reason: string) => {
    const privateOnly = !isPrivate && catalogPage;

    await message.send(
      FormatGui({
        isPrivate,
        bid,
        title: pageTitle,
        content: Format.createMarkdown()
          .addText(privateOnly ? '状态：仅限私聊查看' : '状态：加载失败')
          .addNewline()
          .addText(reason),
        footer: privateOnly ? [back] : [retry, back]
      })
    );
  };
  const startedAt = performance.now();
  let success = false;

  try {
    if (/^首充礼包(?:\s+\d+)?$/.test(category)) {
      success = await showFirstRecharge(e);

      return;
    }
    const response = await runRobotBusiness(
      e,
      'recharge.catalog',
      { private: isPrivate, ...(catalogPage && isPrivate ? { projection: 'bubble' } : {}) },
      parseRobotRechargeCatalog,
      parentNext,
      reply => sendFailure(activeFeatureText(reply.text)),
      undefined,
      undefined,
      false
    );

    if (response.handled) {
      return;
    }
    if (catalogPage && !isPrivate) {
      await sendFailure('请在私聊中发送 /充值 查看商品和购买条件。');

      return;
    }
    const result = response.data;
    const panel = result.panel;
    const entitlement = (active: boolean, days: number) => (active ? '生效中 · 剩余' + (days ? days + '天' : '不足1天') : '未生效');
    const month = panel ? entitlement(panel.monthCardActive, panel.monthCardDays) : '';
    const pass = panel ? entitlement(panel.seclusionActive, panel.seclusionDays) : '';

    const md = Format.createMarkdown();

    // 商品标题与购买按钮在引用外，奖励和资格说明在引用内。
    const addPackage = (pkg: (typeof result.normalPackages)[number], rewards = pkg.rewardParts, benefits: string[] = [], intro?: string) => {
      const blocked = panel?.blocked[pkg.id];
      const days = panel?.cardDays?.[pkg.id];
      const conditions = blocked ? ['状态：' + blocked] : panel ? ['购买条件：' + (pkg.limitText ? '按标注周期限购' : '不限购')] : [];
      const card = buildRechargeProductCard({
        heading: `${pkg.name} · ¥${pkg.yuan.toFixed(2)}${pkg.limitText}`,
        emphasis: pkg.doubleText.replace(/^\s*·\s*/u, '').trim() || undefined,
        intro,
        lines: [
          ...conditions,
          ...(days ? [`本次购买：增加${days}天有效期`] : []),
          ...benefits,
          ...(pkg.description ? [pkg.description] : []),
          ...(rewards.length ? [`奖励：${rewards.join('、')}`] : [])
        ],
        buttons: blocked ? [] : [{ label: '查看支付', command: `/充值购买 ${pkg.id}` }]
      });

      md.absorb(card);
    };

    if (!selected) {
      const available = [result.normalPackages.length, result.monthCard, result.seclusionPass, result.firstChargePackages.length].some(Boolean);

      md.addText(available ? '状态：选择商品类别，查看价格和购买条件' : '状态：暂无常规商品上架').addNewline();
      if (panel) {
        md.addText('月卡：' + month)
          .addNewline()
          .addText('金手指：' + pass)
          .addNewline();
      }
      const categories = [
        ...(isPrivate && result.genesis
          ? [
              [
                { label: '我的钱包', command: '/我的钱包' },
                { label: '我的优惠券', command: '/我的优惠券' }
              ]
            ]
          : []),
        [{ label: '道晶套餐', command: '/充值 道晶套餐' }],
        [
          { label: '月卡', command: '/充值 月卡' },
          { label: '金手指', command: '/充值 金手指' },
          { label: '灵脉租契', command: '/充值 灵脉租契' }
        ],
        [
          { label: '日礼包', command: '/充值 日礼包' },
          { label: '周礼包', command: '/充值 周礼包' },
          { label: '月礼包', command: '/充值 月礼包' }
        ],
        [...(result.firstChargePackages.length ? [{ label: '优惠礼包', command: '/充值 优惠礼包' }] : []), { label: '垂钓礼包', command: '/垂钓 礼包' }]
      ];

      for (const row of categories) {
        addOptions(
          md,
          row.map(button => ({ ...button, autoEnter: false })),
          undefined,
          false
        );
        md.addNewline();
      }
    }
    if (selected && catalogPage) {
      const current = selected === '月卡' ? month : selected === '金手指' ? pass : '';

      if (current && panel) {
        md.addText('当前权益：' + current + ' · 上限' + panel.maxDays + '天').addNewline();
      }
    }
    if (selected === '道晶套餐') {
      if (result.normalPackages.length) {
        result.normalPackages.forEach(pkg => addPackage(pkg, pkg.rewardParts, [], '简介：充值道晶，即时到账'));
      } else {
        md.addText('状态：暂无套餐上架');
      }
    }
    if (selected === '月卡') {
      if (result.monthCard) {
        addPackage(result.monthCard.package, result.monthCard.instantRewards, result.benefitView.monthCardPrivilegeLines, '简介：每日灵晶与多项便利特权');
      } else {
        md.addText('状态：月卡暂未开放');
      }
    }
    if (selected === '金手指') {
      if (result.seclusionPass) {
        addPackage(
          result.seclusionPass.package,
          result.seclusionPass.instantRewards,
          result.benefitView.seclusionPassPrivilegeLines,
          '简介：闭关、探索等修为加成与额外权益'
        );
      } else {
        md.addText('状态：' + result.benefitView.seclusionPassFallbackLine);
      }
    }
    if (selected === '优惠礼包') {
      if (!result.firstChargePackages.length) {
        md.addText('状态：暂无优惠礼包上架');
      }
      result.firstChargePackages.forEach(pkg => addPackage(pkg, pkg.rewardParts, [], '简介：优惠礼包'));
    }
    if (periodicCategory) {
      const period = periodicCategory === '周礼包' ? 'weekly' : 'monthly';
      const renderFeedback: BusinessFeedbackRenderer = async reply => {
        await message.send(
          FormatGui({
            isPrivate,
            bid,
            title: pageTitle,
            content: buildPeriodicPackFeedback(reply),
            ...(reply.nav ? { nav: { ...reply.nav, autoEnter: false } } : {}),
            footer: reply.buttons.map(button => ({ ...button, autoEnter: false }))
          })
        );
      };

      renderFeedback.preservesAdvice = true;
      const loaded = await runRobotBusiness(
        e,
        'recharge.periodic-packs',
        { period },
        parseRechargePeriodicPacks,
        parentNext,
        renderFeedback,
        createBackendRequestContext(e, 'recharge.periodic-packs'),
        undefined,
        false
      );

      if (loaded.handled) {
        return;
      }
      if (loaded.data.period !== period) {
        throw new Error('礼包周期响应不一致');
      }
      md.absorb(buildPeriodicPackProductPage(loaded.data, periodicInput));
    }
    if (selected === '灵脉租契' || selected === '日礼包') {
      const loaded =
        selected === '灵脉租契'
          ? await runRobotBusiness(
              e,
              'spirit-vein.overview',
              {},
              parseSpiritVein,
              parentNext,
              undefined,
              createBackendRequestContext(e, 'spirit-vein.overview'),
              undefined,
              false
            )
          : await runRobotBusiness(
              e,
              'treasures.daily-packs',
              {},
              parseTreasureDailyPacks,
              parentNext,
              undefined,
              createBackendRequestContext(e, 'treasures.daily-packs'),
              undefined,
              false
            );

      if (loaded.handled) {
        return;
      }
      if (selected === '灵脉租契') {
        md.absorb(buildSpiritVeinProductBlock(loaded.data as ReturnType<typeof parseSpiritVein>));
      } else {
        const input = category.split(/\s+/).slice(1);

        md.absorb(buildDailyPackProductPage(loaded.data as ReturnType<typeof parseTreasureDailyPacks>, input.length > 1 ? undefined : dailyPackSku(input[0])));
      }
    }

    if (!isPrivate && selected) {
      md.addNewline().addText('说明：购买请在私聊操作。');
    }
    await message.send(
      FormatGui({
        isPrivate,
        bid,
        title: pageTitle,
        content: md,
        keyboard: selected === '月卡' || selected === '金手指' ? [{ label: selected + '详情', command: '/我的权益 ' + selected, autoEnter: false }] : undefined,
        footer: selected
          ? [
              { label: '返回充值', command: '/充值', autoEnter: false },
              { label: '返回权益', command: '/我的权益', autoEnter: false },
              { label: '我的订单', command: '/我的订单', autoEnter: false }
            ]
          : [
              { label: '首充奖励', command: '/充值 首充礼包', autoEnter: false },
              { label: '我的权益', command: '/我的权益', autoEnter: false },
              { label: '我的订单', command: '/我的订单', autoEnter: false }
            ]
      })
    );
    success = true;
  } catch (err) {
    logger.error('充值信息渲染失败', err);

    await sendFailure('读取充值信息失败，请稍后重试');
  } finally {
    trackFeatureOutcome(e, success, startedAt);
  }
});
