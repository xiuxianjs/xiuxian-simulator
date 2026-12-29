import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseBackendOwnPlayerShop } from '@src/api/bot/player-shop-own';
import { selects } from '@src/response/config';
import { FormatGui } from '@src/utils/messageHelper';
import { Format, onResponse, useEvent } from 'alemonjs';

/** 共享导航 */
const SHOP_HEADER = [
  { label: '小店列表', command: '/小店' },
  { label: '我的小店', command: '/我的小店' },
  { label: '珍宝楼', command: '/珍宝楼' }
];

/**
 * 我的小店指令
 * - 指令格式：/我的小店
 * - 展示自己店铺的详情信息
 */
export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;

  const [, next] = useEvent();
  const back = { label: '返回珍宝楼', command: '/珍宝楼', autoEnter: false };
  const frame = { isPrivate, bid, title: '我的小店' };
  const sendFailure = async (text: string) => {
    await message.send(
      FormatGui({
        ...frame,
        content: Format.createMarkdown().addText('状态：加载失败').addNewline().addText(text),
        footer: [{ label: '刷新', command: '/我的小店', autoEnter: false }, back]
      })
    );
  };

  try {
    const loaded = await runRobotBusiness(e, 'player-shop.mine', {}, parseBackendOwnPlayerShop, next, async reply => {
      await sendFailure(reply.text);
    });

    if (loaded.handled) {
      return;
    }

    const shop = loaded.data;
    const contentMd = Format.createMarkdown();

    contentMd.addText(shop.activeListings ? '状态：在售 ' + shop.activeListings + ' 件' : '状态：暂无在售商品').addNewline();
    contentMd.addText(`店铺：${shop.shopName ?? '未命名'} #${shop.shopId}`).addNewline();
    contentMd.addText(`店主：${shop.ownerName ?? '名称暂缺'} #${shop.userId}`);
    contentMd.addNewline();

    if (shop.description) {
      contentMd.addText(`简介：${shop.description}`);
      contentMd.addNewline();
    }

    contentMd.addNewline();
    contentMd.addText(`等级：${shop.levelName}（Lv.${shop.level}）`);
    contentMd.addNewline();
    contentMd.addText(`交易热度：${shop.heatScore}`);
    contentMd.addNewline();
    contentMd.addText(`累计成交：${shop.totalSales}笔`);
    contentMd.addNewline();
    contentMd.addText(`累计成交额：${shop.totalVolume} 灵晶`);
    contentMd.addNewline();

    contentMd.addNewline();
    contentMd.addBlockquote(
      Format.createMarkdown()
        .addText('上架物品到珍宝楼即可增加热度')
        .addNewline()
        .addText('每笔成交 +10热度，每成交1000灵晶额外 +1热度')
        .addNewline()
        .addText('热度每日自然衰减2%，保持交易才能维持排名')
    );

    await message.send(
      FormatGui({
        ...frame,
        header: SHOP_HEADER.slice(0, 2),
        content: contentMd,
        footer: [
          [
            { label: '重命名', command: '/命名店铺 ', autoEnter: false },
            { label: '店铺简介', command: '/店铺简介 ', autoEnter: false }
          ],
          [
            { label: '调整上架', command: '/我的上架' },
            { label: '上架', command: '/交易上架' }
          ],
          [back]
        ]
      })
    );
  } catch {
    await sendFailure('获取店铺信息失败，请稍后再试');
  }
});
