import type { TreasureMerchantOverview } from '@src/api/bot/treasures';
import { section } from '../presentation';
import { Format } from 'alemonjs';

const number = (value: number) => new Intl.NumberFormat('zh-CN').format(value);

export const treasureMerchantNavigation = [
  { label: '返回上古遗珍', command: '/上古遗珍', autoEnter: false },
  { label: '刷新商店', command: '/上古遗珍 秘宝商人', autoEnter: false },
  { label: '我的礼盒', command: '/储物袋 礼盒', autoEnter: false }
];

/** Each product follows the established shop card: name, price, quota, exchange. */
export function buildTreasureMerchantPage(data: TreasureMerchantOverview) {
  const content = Format.createMarkdown();

  content.addText(`仙蕴：${data.xianYun}`).addNewline().addNewline();
  for (const product of data.products) {
    const period = product.period === 'monthly' ? '月' : '周';
    const limit = product.remaining === null ? '不限购' : `${period}限购${product.limit} · 剩余${product.remaining}`;
    const round = product.tier ? `本${period}第${product.tier}轮 · ` : '';
    const lines = [`价格：${number(product.unitPrice)}仙蕴`, `条件：${round}${round ? limit.replace(period, '') : limit}`];

    if (product.kind === 'map' && product.nextUnitPrice !== undefined) {
      lines.push(`本轮兑完后每张${number(product.nextUnitPrice)}仙蕴。`);
    }
    if (product.kind !== 'map' && product.nextUnitPrice !== undefined) {
      lines.push(`本轮兑完后每份${number(product.nextUnitPrice)}仙蕴，单次只兑换当前轮。`);
    }
    if (product.kind === 'lootbox') {
      lines.push('兑换后放入背包，开启时自选一件同稀有度完整宝物。');
    }
    if (!product.available && product.unavailableReason) {
      lines.push(product.unavailableReason);
    }
    content.addBlockquote(
      section({
        title: product.name,
        lines,
        actions: product.available ? [{ label: '兑换', command: `/上古遗珍 兑换 ${product.name} 每份${product.unitPrice}仙蕴 1`, autoEnter: false }] : []
      })
    );
  }
  content.addText('点兑换可填写含单价的指令，修改末尾数量后手动发送。').addNewline();
  content.addText('藏宝图每次只兑换当前价位，换完本档后再查看新价格。周限购每周一、月限购每月1日北京时间0点重置。').addNewline();

  return content;
}
