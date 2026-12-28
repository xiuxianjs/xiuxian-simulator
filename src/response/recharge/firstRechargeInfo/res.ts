import { useMessage } from '@src/utils/useMessage';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { parseBackendFirstRechargeInfo } from '@src/api/bot/first-recharge-queries';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { displayCurrencyText } from '@src/constants/currency';
import { selects } from '@src/response/config';
import { section } from '@src/response/presentation/sections';
import { FormatGui } from '@src/utils/messageHelper';
import { Format, logger, onResponse, useEvent } from 'alemonjs';

export async function showFirstRecharge(e: Parameters<typeof runRobotBusiness>[0]) {
  const [message] = useMessage();
  const [, next] = useEvent();
  const entry = /^(?:[/#＃!！])?充值/.test(e.MessageText.trim()) ? '/充值 首充礼包' : '/礼包奖励';
  const common = {
    isPrivate: isPrivateEvent(e),
    bid: e.UserId,
    title: '首充奖励',
    footer: [
      { label: '返回权益', command: '/我的权益', autoEnter: false },
      { label: '返回充值', command: '/充值', autoEnter: false }
    ]
  };

  const requestedPage = Number(e.MessageText.trim().match(/\s+(\d+)$/)?.[1] ?? 1);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const failure = async (reason: string) => {
    await message.send(
      FormatGui({
        ...common,
        content: Format.createMarkdown().addText('状态：首充奖励暂未获取').addNewline().addText(reason),
        footer: [{ label: '刷新本页', command: page === 1 ? entry : entry + ' ' + page, autoEnter: false }, ...common.footer]
      })
    );
  };

  try {
    const response = await runRobotBusiness(e, 'recharge.first-info', {}, parseBackendFirstRechargeInfo, next, reply => failure(reply.text));

    if (response.handled) {
      return false;
    }

    const { tiers } = response.data;

    const available = tiers.filter(tier => tier.status === 'claimable').length;
    const received = tiers.filter(tier => tier.status === 'claimed').length;
    const content = Format.createMarkdown();

    if (available) {
      content.addText(`状态：可领取 ${available} 档，已领取 ${received} 档`).addNewline();
      common.footer.unshift({ label: '一键领取全部首充奖励', command: '/领取礼包奖励 全部', autoEnter: false });
    } else if (tiers.length) {
      content.addText(received === tiers.length ? '状态：全部已领取' : '状态：暂无可领奖励').addNewline();
    }
    if (tiers.length) {
      content.addText('条件：符合活动规则的单笔实付达到档位金额').addNewline();
    }
    const total = Math.max(1, Math.ceil(tiers.length / 5));
    const current = Math.max(1, Math.min(total, page));
    const statusText = { claimable: '可领取', claimed: '已领取', locked: '未解锁' };

    if (!tiers.length) {
      content.addText('状态：暂无首充奖励');
    }
    for (const tier of tiers.slice((current - 1) * 5, current * 5)) {
      content.addBlockquote(
        section({
          title: `${tier.tierAmountYuan}元档`,
          lines: [`状态：${statusText[tier.status]}`, `奖励：${displayCurrencyText(tier.rewardText)}`]
        })
      );
    }
    await message.send(
      FormatGui({
        ...common,
        content,
        nav: total > 1 ? { current, total, count: tiers.length, command: `${entry} {page}`, autoEnter: false } : undefined
      })
    );

    return true;
  } catch (error) {
    logger.error('查询首充奖励失败:', error);
    await failure('请刷新本页查看最新领取状态。');

    return false;
  }
}

export default onResponse(selects, showFirstRecharge);
