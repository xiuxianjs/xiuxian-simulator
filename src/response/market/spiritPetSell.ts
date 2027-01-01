import { trackStage } from '@src/response/mwFeatureTrack';
import { exitSpiritPetPreview } from '@src/response/spiritPet/previewExitRes';
import { ResultCode, onResponse, useEvent, type Next } from 'alemonjs';
import { number, record, text } from '@src/api/schemas/ranking-values';
import { readMarketSpiritPet } from '@src/api/schemas/market-spirit-pet';
import { assertMarketMutationResult } from '@src/api/schemas/market-trade';
import { selects } from '@src/response/config';
import { confirmBubble, errorBubble, listBubble, resultBubble } from '@src/response/presentation';
import { runRobotBusiness } from '@src/response/robotBusiness';
import type { GameEvent } from '@src/types/event';
import { useMessage } from '@src/utils/useMessage';
import { marketRemainingTime, marketSpiritPetLines } from './spiritPetFacts';
import { petLifeText } from '@src/response/spiritPet/petLife';

const listingCommand = '/交易上架 灵宠';
const confirmCommand = '/确认灵宠上架';
const back = { label: '返回灵宠上架', command: listingCommand };
const myListings = { label: '我的上架', command: '/我的上架' };
const spiritPetMarket = { label: '返回珍宝楼灵宠', command: '/珍宝楼 筛选 灵宠' };
const referencePattern = /^r1_[a-z0-9]{1,13}_sm_[a-z0-9]{1,13}_[a-f0-9]{24}$/;
const amount = (value: string | undefined) => (value && /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value)) ? Number(value) : 0);

export async function spiritPetSell(event: GameEvent, next: Next, args: string[], confirming = false) {
  const [message] = useMessage();
  const target = { isPrivate: event.isPrivate ?? false, bid: event.UserId, bar: false as const };
  const invalid = async (reason: string) => {
    await message.send(errorBubble({ ...target, title: '灵宠上架', reason, footer: [back, myListings] }));
  };

  if (confirming) {
    const reference = args[0];

    if (args.length !== 1 || !referencePattern.test(reference) || [...`${confirmCommand} ${reference}`].length > 80) {
      return invalid('确认编号无效，请重新查看灵宠上架预览。');
    }
    const result = await runRobotBusiness(
      event,
      'spirit-pet.market-listing-confirm',
      { confirmationRef: reference },
      data => {
        assertMarketMutationResult(data, '灵宠上架回执不完整');

        return data;
      },
      next
    );

    if (!result.handled) {
      trackStage(event, '珍宝楼灵宠上架确认成功');
      const data = result.data;
      const time = data.lockedUntil ? marketRemainingTime(data.lockedUntil) : '';

      await message.send(
        resultBubble({
          ...target,
          title: '灵宠上架',
          status: 'done',
          lines: [
            `挂单：${data.itemName ?? '灵宠'} #${data.listingId}`,
            `手续费：已预扣 ${data.feeAmount ?? 0} 灵晶`,
            time ? `状态：公示剩余 ${time}` : `结果：${data.message}`
          ],
          footer: [myListings, spiritPetMarket]
        })
      );
    }

    return;
  }

  if (!args.length || args[0] === '列表') {
    const page = amount(args[1] ?? '1');

    if (!page || args.length > 2) {
      return invalid('可用 /交易上架 灵宠 列表 页码 翻页。');
    }
    const result = await runRobotBusiness(event, 'spirit-pet.market-sellable', { pageOnly: true, page }, record, next);

    if (!result.handled) {
      const data = result.data;
      const pets = Array.isArray(data.pets) ? data.pets.map(record) : [];

      await message.send(
        listBubble({
          ...target,
          title: '可上架灵宠',
          items: pets.length
            ? pets.map(pet => {
                const id = number(pet.id);

                return {
                  title: text(pet.displayName),
                  id,
                  lines: [`状态：${pet.state === 'pasture' ? '已入山' : '未入山'}`, `剩余寿命：${petLifeText(number(pet.remainingSeconds))}`],
                  actions: [{ label: '填写售价', command: `${listingCommand} ${id} `, autoEnter: false }]
                };
              })
            : [{ lines: ['状态：当前没有符合上架条件的灵宠', '条件：灵宠存活、未交易托管、未锁定、未出战，剩余寿命超过 3 分钟'] }],
          nav: { current: number(data.page), total: number(data.pages), count: number(data.total), command: `${listingCommand} 列表 {page}` },
          footer: [myListings, spiritPetMarket]
        })
      );
    }

    return;
  }

  const petId = amount(args[0]);
  const price = amount(args[1]);

  if (args.length !== 2 || !petId || !price) {
    return invalid('用法为 /交易上架 灵宠 灵宠编号 灵晶售价。');
  }
  const result = await runRobotBusiness(event, 'spirit-pet.market-listing-preview', { petId, price }, record, next);

  if (result.handled) {
    return;
  }
  const quote = result.data;
  const reference = text(quote.confirmationRef);

  if (!referencePattern.test(reference) || [...`${confirmCommand} ${reference}`].length > 80) {
    return invalid('当前报价不可确认，请重新预览。');
  }
  const receipts = await message.send(
    confirmBubble({
      ...target,
      title: '灵宠上架预览',
      target: [
        `灵宠：${text(quote.itemName)} #${petId}`,
        ...marketSpiritPetLines(readMarketSpiritPet(quote.pet), true),
        `价格：${number(quote.price)} 灵晶 · 成交净得 ${number(quote.net)} 灵晶`,
        `挂单有效：${marketRemainingTime(text(quote.listingEndsAt))}，包含 3 分钟公示`
      ],
      costs: [`预扣手续费：${number(quote.fee)} 灵晶`, '成交：灵宠本体和培养进度随宠交接，余寿继续计时'],
      risks: quote.fromPasture === true ? ['上架后移出灵宠山'] : [],
      actions: [{ label: '确认上架', command: `${confirmCommand} ${reference}` }],
      back: exitSpiritPetPreview(reference)
    })
  );

  trackStage(event, '珍宝楼灵宠上架预览送达', receipts.length > 0 && receipts.every(r => r.code === ResultCode.Ok));
}

export default onResponse(selects, async event => {
  const [, next] = useEvent();
  const args = event.MessageText.trim()
    .replace(/^[/!！#＃]/, '')
    .split(/\s+/);

  await spiritPetSell(event, next, args.slice(1), true);
});
