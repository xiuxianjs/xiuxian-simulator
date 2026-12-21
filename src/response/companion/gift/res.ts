import { buildBubble, errorBubble, resultBubble, listBubble, type BubbleSection } from '@src/response/presentation';
import { giftProducts, presentGift } from '@src/response/recharge/gift';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { useMessage } from '@src/utils/useMessage';
/**
 * 赠送礼物指令
 * /赠送                      → 显示支持类别
 * /赠送 装备|功法|本命物 [名称或#编号] <uid|@目标> → 选择原件、预览并确认绑定
 * /赠送 丹药 筑基丹 [uid|@目标] [数量] → 直接转赠，数量默认1
 * /赠送 礼物 <名字> [uid|@目标] → 好友赠礼
 * /赠送 <uid> [月卡|闭关卡|灵脉] → 私聊显示普通礼物和特权，指定特权直接预览
 * /赠送 <uid|@目标>          → 群聊显示礼物列表供挑选
 * /赠送 <礼物名称>           → 显示我的好友供挑选
 * /赠送 <uid|@目标> <礼物名称> → 直接赠送
 */
import { runRobotBusiness } from '@src/response/robotBusiness';
import { getCommandBusinessErrorMessage } from '@src/utils/commandError';
import { adviceRenderer } from '@src/response/feedbackRenderer';
import { appendMiddlewareAdvice, appendMiddlewareBlocks } from '@src/response/middlewareReply';
import type { RobotMiddlewareReply } from '@src/api/bot/middleware-entry';
import { backToCompanion } from '../queryView';
import { assetGiftReference, parseCompanionGiftCommand } from '@src/api/bot/companion-gift-command';
import { selects } from '@src/response/config';
import { createQuoteMarkdown, FormatGui } from '@src/utils/messageHelper';
import { Format, logger, onResponse, useEvent, useMention } from 'alemonjs';

const assetCategories = ['装备', '功法', '本命物'];
const giftBack = { label: '返回赠送', command: '/赠送' };
const giftRecords = { label: '查看赠礼记录', command: '/赠礼记录 送出' };
const giftShop = { label: '万宝楼', command: '/商店 万宝楼' };
const directGiftCategories = ['丹药', '道具', '种子', '道侣道具'];

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [mention] = useMention();
  const bid = e?.UserId;
  const isPrivate = isPrivateEvent(e);
  const [, next] = useEvent();

  const text = e.MessageText?.trim() ?? '';
  const match = text.match(/^[!！/#＃]?赠送(?:\s+(\S+))?(?:\s+(.+))?\s*$/);

  if (!match) {
    return next();
  }

  const parts = text
    .replace(/^[!！/#＃]?赠送/, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if ((/^\d+$/.test(parts[0]) && giftProducts.includes(parts[1])) || parts[0] === '确认') {
    return presentGift(e, next);
  }

  if (['丹方', '图纸', '锻造图纸'].includes(parts[0])) {
    const content = Format.createMarkdown().addText('丹方和锻造图纸不可赠送');

    await message.send(FormatGui({ isPrivate, bid, title: '赠送礼物', content, footer: [[giftBack, backToCompanion]] }));

    return;
  }
  const mentioned = await mention.findOne();
  const targetBid = mentioned?.count && mentioned.data?.UserId ? mentioned.data.UserId : undefined;
  const asset = assetCategories.includes(parts[0]);
  const confirming = parts[0] === '确认转赠';
  const category = asset || directGiftCategories.includes(parts[0]) || parts[0] === '礼物' ? parts[0] : undefined;

  const showTypes = parts.length === 0 || Boolean(category && parts.length === 1 && !(asset && targetBid));
  let firstParam: string | undefined = match[1]?.trim();
  let secondParam: string | undefined = match[2]?.trim();
  let quantity: number | undefined;

  let page: number | undefined;

  if (confirming) {
    if (parts.length !== 2 || !assetGiftReference.test(parts[1])) {
      await message.send(errorBubble({ isPrivate, bid, title: '赠送', reason: '确认编号无效，请重新选择物品。', footer: [[giftBack, backToCompanion]] }));

      return;
    }
  } else if (asset && !showTypes) {
    const args = parts.slice(1);
    const paging = /^第([1-9]\d{0,5})页$/.exec(args.at(-1) ?? '');

    if (paging) {
      page = Number(paging[1]);
      args.pop();
    }
    if (targetBid && args.at(-1)?.startsWith('@')) {
      args.pop();
    }
    firstParam = targetBid ? '@道友' : args.pop();
    secondParam = args.pop();
    if (args.length || (!targetBid && !/^\d+$/.test(firstParam ?? ''))) {
      await message.send(
        errorBubble({
          isPrivate,
          bid,
          title: '赠送',
          reason: '用法：/赠送 类别 [名称或#编号] 玩家UID或@道友，每次一件。',
          footer: [[giftBack, backToCompanion]]
        })
      );

      return;
    }
  } else if (category && !showTypes) {
    const giftName = parts[1];
    const hasTarget = parts.length >= 3 || Boolean(targetBid);
    const targetArg = targetBid ? '@道友' : parts[2];
    const quantityText = targetBid && parts[2] && !parts[2].startsWith('@') ? parts[2] : parts[3];

    quantity = quantityText === undefined ? 1 : Number(quantityText);
    if (
      parts.length > 4 ||
      (targetBid && parts.length === 4 && !parts[2].startsWith('@')) ||
      !Number.isSafeInteger(quantity) ||
      quantity < 1 ||
      (quantityText !== undefined && !/^\d+$/.test(quantityText))
    ) {
      await message.send(
        FormatGui({
          isPrivate,
          bid,
          title: '赠送',
          content: Format.createMarkdown().addText('数量须为正整数。用法：/赠送 类别 名字 UID或@道友 [数量]'),
          footer: [[giftBack, backToCompanion]]
        })
      );

      return;
    }
    firstParam = hasTarget ? targetArg : giftName;
    secondParam = hasTarget ? giftName : undefined;
  }
  const pageMatch = !category && !targetBid && /^\d+$/.test(parts[0]) && parts.length === 2 ? /^第([1-9]\d{0,5})页$/.exec(parts[1]) : null;

  if (pageMatch) {
    secondParam = undefined;
  }
  const mutationIntent = confirming || (!asset && Boolean(firstParam && secondParam));
  const pending = () => message.send(
      buildBubble({
        isPrivate,
        bid,
        title: '赠送礼物',
        sections: [{ lines: mutationIntent ? ['状态：结果待核对。', '说明：请查看赠礼记录及储物袋，核对后再决定是否赠送。'] : ['状态：礼物列表加载失败。'] }],
        footer: mutationIntent ? [[giftRecords], [giftBack, backToCompanion]] : [[giftBack, backToCompanion]]
      })
    );
  const renderFeedback = async (reply: RobotMiddlewareReply) => {
    const status = /上限|次数已尽|两次为限/.test(reply.text)
      ? '已达赠礼上限'
      : /待核对|暂时不可用|赠送失败，请稍后再试|服务.*未初始化|内部错误/.test(reply.text)
        ? mutationIntent
          ? '结果待核对'
          : '加载失败'
        : '操作未完成';
    const md = Format.createMarkdown()
      .addText('状态：' + status + '。')
      .addNewline()
      .addText(reply.text);

    if (reply.quote) {
      md.addNewline().addBlockquote(Format.createMarkdown().addText(reply.quote));
    }
    appendMiddlewareBlocks(md, reply.blocks);
    appendMiddlewareAdvice(md, reply.advice);
    const actions = [...reply.buttons.filter(button => ![giftBack.command, backToCompanion.command].includes(button.command))];

    if (status === '结果待核对') {
      actions.push(giftRecords);
    }
    if (/数量不足|礼物不足|没有.*礼物|未持有|已锁定/.test(reply.text)) {
      actions.push({ label: '查看储物袋', command: '/储物袋' });
    }
    if (/誓约道具/.test(reply.text)) {
      actions.push({ label: '结为道侣', command: '/结为道侣' });
    }
    await message.send(
      FormatGui({
        isPrivate,
        bid,
        title: '赠送礼物',
        content: md,
        footer: [[...new Map(actions.map(button => [button.command, button])).values()], [giftBack, backToCompanion]]
      })
    );
  };
  let response;

  try {
    response = await runRobotBusiness(
      e,
      'companion.gift',
      confirming
        ? { reference: parts[1] }
        : { page, firstParam, secondParam, targetBid, category: showTypes ? undefined : category, view: showTypes ? 'types' : undefined, quantity },
      parseCompanionGiftCommand,
      next,
      adviceRenderer(renderFeedback),
      undefined,
      async error => {
        const reason = getCommandBusinessErrorMessage(error);

        if (reason === undefined) {
          return false;
        }
        await renderFeedback({ title: '赠送礼物', heading: '', text: reason, buttons: [], advice: [] });

        return true;
      }
    );
  } catch {
    await pending();

    return;
  }
  if (response.handled) {
    return;
  }
  if (response.data.mode === 'TYPES') {
    const md = Format.createMarkdown();

    for (const [label, detail, example] of [
      ['丹药', '次品筑基丹、筑基丹', '筑基丹'],
      ['道具', '更名卡、改性卡、一梦筑基', '更名卡'],
      ['种子', '所有种子', '聚灵草种'],
      ['道侣道具', '礼物、誓约道具和纪念品原物', '白首盟书']
    ]) {
      md.addBlockquote(createQuoteMarkdown([`${label}：${detail}`], example ? [{ label: '赠送', command: `/赠送 ${label} ${example}` }] : []));
    }
    md.addNewline().addText('装备、功法、本命物：仅限本人道晶购入的原件，每次一件，收礼后绑定。');
    md.addNewline().addText('发送 /赠送 装备 玩家UID 选择原件，或 /赠送 装备 #编号 玩家UID 直接预览。').addNewline();
    md.addText('用法：/赠送 类别 名字 UID或@道友 [数量]');
    if (isPrivate) {
      md.addNewline().addText('私聊发送 /赠送 玩家UID，可选择月卡、闭关卡或灵脉。').addNewline();
    }
    md.addText('数量默认1，无需同宗门或好友关系。');
    md.addText('丹方和锻造图纸不可赠送。道侣道具转赠不自动触发使用效果。');
    await message.send(FormatGui({ isPrivate, bid, title: '赠送 · 支持类别', content: md, footer: [[giftBack, backToCompanion]] }));

    return;
  }

  const command = response.data;

  if (command.mode === 'ASSET') {
    const a = command.asset;
    const common = { isPrivate, bid };

    if (!a) {
      await message.send(
        errorBubble({
          ...common,
          title: '赠送',
          reason: command.mutationError ?? '赠送未完成',
          footer: [[{ label: '储物袋', command: '/储物袋' }], [giftBack, backToCompanion]]
        })
      );

      return;
    }
    const target = `${a.targetName} #${a.targetId}`;
    const item = a.items[0];
    const lines = [`${a.category}：${item.name} #${item.id}`, ...(item.detail ? [`属性：${item.detail}`] : []), `收礼人：${target}`];

    if (a.done) {
      await message.send(
        resultBubble({
          ...common,
          title: '赠送成功',
          status: 'done',
          lines: [...lines, '结果：原件已转交并绑定给收礼人。'],
          footer: [[giftBack, backToCompanion]]
        })
      );
    } else if (a.reference) {
      await message.send(
        buildBubble({
          ...common,
          title: '确认赠送',
          sections: [
            {
              lines: ['状态：待确认赠送。', ...lines, '消耗：原件 ×1', '时限：5分钟内有效', '赠送不可撤销。收礼后绑定，不能再赠送、上架或被打劫。'],
              actions: [{ label: '确认赠送', command: '/赠送 确认转赠 ' + a.reference }]
            }
          ],
          footer: [[giftBack, backToCompanion]]
        })
      );
    } else {
      const selector = secondParam && !secondParam.startsWith('#') ? item.name + ' ' : '';

      await message.send(
        listBubble({
          ...common,
          title: `赠送${a.category} · 道晶购入`,
          items: [
            { plain: true, lines: [`收礼人：${target}`] },
            ...a.items.map(i => ({
              title: i.name,
              id: i.id,
              lines: i.detail ? [`${i.blocked ? '状态' : '属性'}：${i.detail}`] : [],
              actions: i.blocked ? [] : [{ label: '预览赠送', command: `/赠送 ${a.category} #${i.id} ${a.targetId}` }]
            }))
          ],
          nav: Number(a.pages) > 1 ? { current: a.page!, total: a.pages!, command: `/赠送 ${a.category} ${selector}${a.targetId} 第{page}页` } : undefined,
          footer: [[{ label: '储物袋', command: '/储物袋' }], [giftBack, backToCompanion]]
        })
      );
    }

    return;
  }
  const firstParamUid = command.targetId;
  const isFirstParamUid = command.mode === 'OPTIONS';

  // ── 场景4: 两个参数 → 直接赠送 ──
  if (firstParam && secondParam) {
    const targetUid = command.targetId;
    const giftName = command.giftName;

    if (!targetUid || !giftName) {
      const errMd = Format.createMarkdown();

      errMd.addText('格式错误，请使用：/赠送 <UID|@目标> <礼物名称>');

      void message.send(FormatGui({ isPrivate, bid, title: '赠送礼物', content: errMd, footer: [[giftBack, backToCompanion]] }));

      return;
    }

    if (command.mutationError) {
      await renderFeedback({ title: '赠送礼物', heading: '', text: command.mutationError, buttons: [], advice: [] });

      return;
    }
    const result = command.mutation;

    if (!result) {
      await pending();

      return;
    }
    if (!result.success) {
      await renderFeedback({ title: '赠送礼物', heading: '', text: result.message, buttons: [], advice: [] });

      return;
    }
    const lines = [
      '状态：赠送成功。',
      '消耗：' + result.giftName + ' ×' + (quantity ?? 1),
      '灵契：+' + result.intimacyGained,
      '你的同心值：+' + result.tongxinGained,
      '结果：' + result.message
    ];

    await message.send(
      buildBubble({
        isPrivate,
        bid,
        title: '赠送礼物',
        sections: [{ title: result.targetName, id: targetUid, suffix: '· 收礼人', lines }, ...(result.reply ? [{ lines: result.reply.split('\n') }] : [])],
        footer: [[giftRecords], [giftBack, backToCompanion]]
      })
    );

    return;
  }
  // ── 场景2: 只有uid → 显示礼物列表 ──
  if (firstParam && isFirstParamUid) {
    const targetUid = firstParamUid;

    if (!targetUid) {
      return;
    }

    try {
      if (command.queryError) {
        await pending();

        return;
      }
      const giftListResult = command.options!;

      if (!giftListResult.targetFound) {
        const errMd = Format.createMarkdown();

        errMd.addText('未找到该用户');

        void message.send(FormatGui({ isPrivate, bid, title: '赠送礼物', content: errMd, footer: [[giftBack, backToCompanion]] }));

        return;
      }

      const d = giftListResult;

      const pageSize = 3;
      const total = Math.max(1, Math.ceil(d.gifts.length / pageSize));
      const current = Math.min(Number(pageMatch?.[1] ?? 1), total);
      const groups: BubbleSection[] = [
        {
          title: d.targetName ?? '道友',
          id: d.targetId,
          suffix: '· 接收人',
          lines: ['状态：选择要赠送的礼物。', '说明：每次消耗一件好友礼物，实际灵契及同心值以赠礼回执为准。']
        }
      ];

      for (const gift of d.gifts.slice((current - 1) * pageSize, current * pageSize)) {
        const limit = gift.isPremium
          ? '珍礼今日已送：' + d.dailyPremiumGiftUsed + '/' + d.dailyPremiumGiftLimit
          : '本周灵契：' + d.weeklyIntimacyUsed + '/' + d.weeklyIntimacyLimit;
        const limitReached = gift.isPremium ? d.dailyPremiumGiftUsed >= d.dailyPremiumGiftLimit : d.weeklyIntimacyUsed >= d.weeklyIntimacyLimit;
        const action = { label: '赠送', command: '/赠送 礼物 ' + gift.name + ' ' + d.targetId };

        groups.push({
          title: gift.name,
          lines: ['持有：' + gift.quantity + ' 件 · 消耗：1 件', '灵契：+' + gift.intimacy + '（受额度限制）', limit + (limitReached ? ' · 已达上限' : '')],
          actions: [...action.command].length <= 80 ? [action] : []
        });
      }
      if (!d.gifts.length) {
        groups.push({ lines: ['状态：储物袋里暂无礼物，可前往万宝楼选购。'] });
      }
      groups.push({
        plain: true,
        lines: ['道晶购入 · 收礼后绑定：', '丹药：', ...(isPrivate ? ['特权：'] : [])],
        lineActions: [
          assetCategories.map(label => ({ label, command: '/赠送 ' + label + ' ' + d.targetId })),
          [{ label: '赠送筑基丹 ×1', command: '/赠送 丹药 筑基丹 ' + d.targetId }],
          ...(isPrivate ? [giftProducts.map(label => ({ label, command: '/赠送 ' + d.targetId + ' ' + label, autoEnter: false }))] : [])
        ]
      });
      await message.send(
        listBubble({
          isPrivate,
          bid,
          title: '赠送礼物',
          items: groups,
          nav: total > 1 ? { current, total, count: d.gifts.length, command: '/赠送 ' + d.targetId + ' 第{page}页', autoEnter: false } : undefined,
          footer: [
            [giftShop, { label: '赠礼记录', command: '/赠礼记录' }],
            [giftBack, backToCompanion]
          ]
        })
      );
    } catch (_error) {
      logger.error('赠送礼物列表加载失败:', _error);
      const errMd = Format.createMarkdown();

      errMd.addText('❌ 加载失败，请稍后重试');

      void message.send(FormatGui({ isPrivate, bid, title: '赠送礼物', content: errMd, footer: [[giftBack, backToCompanion]] }));
    }

    return;
  }

  // ── 场景3: 只有礼物名 → 显示我的好友 ──
  if (firstParam && !isFirstParamUid) {
    const giftName = command.giftName;
    const targetLabel = command.targets?.directCategory || giftName === '筑基丹' ? '道友' : '好友';

    if (command.queryError) {
      await pending();

      return;
    }
    const friendResult = command.targets!;
    const directCategory = friendResult.directCategory;

    if (!friendResult.giftExists) {
      const errMd = Format.createMarkdown();

      errMd.addText('未找到匹配礼物');

      void message.send(FormatGui({ isPrivate, bid, title: '赠送礼物', content: errMd, footer: [[giftBack, backToCompanion]] }));

      return;
    }

    try {
      if (friendResult.friends.length === 0) {
        const contentMd = Format.createMarkdown();

        if (directCategory) {
          contentMd.addBlockquote(createQuoteMarkdown([`可向任意道友赠送「${giftName}」`, '数量默认1，无需同宗门或好友关系。']));
          contentMd.addText(`用法：/赠送 ${directCategory} ${giftName} UID或@道友 [数量]`);
          if (directCategory === '道侣道具') {
            contentMd.addText('转赠原物，不自动结契或增加灵契、同心值。');
          }
        } else {
          contentMd.addBlockquote(Format.createMarkdown().addText(`暂无${targetLabel}可赠送礼物`));
        }

        void message.send(
          FormatGui({
            isPrivate,
            bid,
            title: `赠送「${giftName}」`,
            content: contentMd,
            footer: [[giftBack, backToCompanion]]
          })
        );

        return;
      }

      const entries: BubbleSection[] = friendResult.friends.map(friend => ({
        title: friend.friendName,
        id: friend.friendId,
        suffix: friend.isCompanion ? '· 道侣' : '· 好友',
        lines: ['消耗：' + giftName + ' ×1'],
        actions: [{ label: '赠送', command: '/赠送 ' + (directCategory ?? (giftName === '筑基丹' ? '丹药' : '礼物')) + ' ' + giftName + ' ' + friend.friendId }]
      }));

      await message.send(
        listBubble({
          isPrivate,
          bid,
          title: '赠送「' + giftName + '」',
          items: [
            {
              lines: [
                '状态：选择收礼' + targetLabel + '。',
                ...(giftName === '筑基丹' ? ['默认赠送1枚；可用 /赠送 丹药 筑基丹 UID 数量，直接存入对方储物袋。'] : [])
              ]
            },
            ...entries
          ],
          footer: [[{ label: '赠礼记录', command: '/赠礼记录' }], [giftBack, backToCompanion]]
        })
      );
    } catch (_error) {
      logger.error('我的好友加载失败:', _error);
      const errMd = Format.createMarkdown();

      errMd.addText('❌ 加载失败，请稍后重试');

      void message.send(FormatGui({ isPrivate, bid, title: '赠送礼物', content: errMd, footer: [[giftBack, backToCompanion]] }));
    }

    return;
  }

  // ── 场景1: 无参数 → 显示我的好友 ──
  if (command.queryError || !command.targets) {
    await pending();

    return;
  }
  const friends = command.targets.friends;

  await message.send(
    listBubble({
      isPrivate,
      bid,
      title: '赠送礼物 · 选择好友',
      items: [
        {
          lines: [friends.length ? '状态：选择要赠送的好友。' : '状态：暂无好友可赠送礼物。', '支持向任意道友赠送筑基丹'],
          actions: [{ label: '赠送筑基丹', command: '/赠送 丹药 筑基丹' }]
        },
        ...friends.map(friend => ({
          title: friend.friendName,
          id: friend.friendId,
          suffix: friend.isCompanion ? '· 道侣' : '· 好友',
          lines: [],
          actions: [{ label: '选择', command: '/赠送 ' + friend.friendId }]
        }))
      ],
      footer: [[{ label: '赠礼记录', command: '/赠礼记录' }], [{ label: '返回好友', command: '/我的好友' }, backToCompanion]]
    })
  );
});
