import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotGuildShopExchange } from '@src/api/bot/guild-shop-robot-query';
import { selects } from '@src/response/config';
import { buildBubble } from '@src/response/presentation';
import { onResponse, useEvent } from 'alemonjs';
import { shopFeedback, shopBack, guildBack } from '../shop/feedback';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const match = e.MessageText?.match(/宗门商店兑换\s+(\d+)/);
  const itemIndex = match ? parseInt(match[1], 10) : null;
  const operation = 'guild.shop-exchange';
  const feedback = shopFeedback(e, operation, itemIndex !== null);
  const loaded = await runRobotBusiness(e, operation, { itemIndex }, parseRobotGuildShopExchange, next, feedback.render, undefined, feedback.handleError).catch(
    async () => {
      await feedback.failed();

      return { handled: true as const };
    }
  );

  if (loaded.handled) {
    return;
  }
  const { data } = loaded;

  if (data.outcome === 'usage') {
    await message.send(
      buildBubble({
        ...feedback.frame,
        sections: [{ lines: ['状态：请指定商品编号', '请先查看当前宗门商店，选择本次列表中的有效商品编号，再决定兑换。'] }],
        footer: [shopBack, guildBack]
      })
    );

    return;
  }
  const receipt = data.receipt;
  const delta = receipt.contributionDelta;

  await message.send(
    buildBubble({
      ...feedback.frame,
      title: '宗门商店 · 兑换',
      sections: [
        {
          lines: [
            '状态：兑换成功',
            '商品编号：' + itemIndex,
            '获得：' + receipt.itemName + ' × ' + receipt.quantity,
            '贡献点净变化：' + (delta > 0 ? '+' : '') + delta,
            '宗门声望 +' + receipt.prestigeGain,
            '今日剩余声望获取次数：' + receipt.remainingDailyCount + '/3',
            ...(receipt.remainingDailyCount === 0 ? ['今日声望获取次数已达上限，仍可兑换其他商品。'] : [])
          ]
        }
      ],
      footer: [{ ...shopBack, label: '查看商品与余额' }, guildBack]
    })
  );
});
