import { trackStage } from '@src/response/mwFeatureTrack';
import { validFishingReference } from '@src/api/bot/fishing';
import { fishingBubble } from './view';
import { fishInventoryRealms } from './commands';
import type { Next } from 'alemonjs';
import { ResultCode } from 'alemonjs';
import type { GameEvent } from '@src/types/event';
import { useMessage } from '@src/utils/useMessage';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotMarketSell } from '@src/api/bot/market-sell-query';
import { buildBubble, errorBubble, type BubbleAction } from '@src/response/presentation';
import { createBackendReadRequestContext, createBackendRequestContext } from '@src/api/bot/context';

const kg = (g: number) => `${Math.trunc(g / 1000)}.${String(g % 1000).padStart(3, '0')} kg`;
const manual = (label: string, command: string): BubbleAction => ({ label, command, autoEnter: false });

const pageNumber = (raw = '1') => {
  const page = Number(raw);

  return /^\d+$/.test(raw) && page >= 1 && page <= 2147483647 ? String(page) : undefined;
};

function parseFishPicker(parts: string[], suffix?: string) {
  const [target, first, second, third, last] = parts;
  const input = { mode: 'fish-picker' as const, category: 'fish' as const };

  if (target === '鱼种') {
    const page = pageNumber(second);
    const returnPage = pageNumber(third);
    const fishRealm = last === undefined || last === '全部' ? undefined : fishInventoryRealms.indexOf(last);

    if (suffix || parts.length > 5 || !first || !/^fishing_r[0-9]_[a-e]$/.test(first) || !page || !returnPage || (fishRealm !== undefined && fishRealm < 0)) {
      return null;
    }

    return { ...input, speciesId: first, page, returnPage, ...(fishRealm === undefined ? {} : { fishRealm }) };
  }
  const fishRealm = target === undefined || target === '全部' ? undefined : fishInventoryRealms.indexOf(target);

  if (fishRealm === -1) {
    return undefined;
  }
  const page = pageNumber(first ?? suffix);

  return page && parts.length <= 2 && (!suffix || target === undefined) ? { ...input, page, ...(fishRealm === undefined ? {} : { fishRealm }) } : null;
}

function parseFishMarketArguments(parts: string[], suffix?: string) {
  if (parts[0] === '报价') {
    const [, catchId, rawPrice] = parts;
    const price = Number(rawPrice);

    return !suffix &&
      parts.length === 3 &&
      /^[A-Za-z0-9_.:-]{1,40}$/.test(catchId) &&
      /^[1-9]\d*$/.test(rawPrice) &&
      Number.isSafeInteger(price) &&
      price <= 100000000
      ? { mode: 'quote' as const, category: 'fish', catchId, firstNumber: price }
      : null;
  }
  const picker = parseFishPicker(parts, suffix);

  if (picker !== undefined) {
    return picker;
  }
  const [catchId, argument] = parts;

  if (parts.length > 2 || !pageNumber(suffix)) {
    return null;
  }
  if (catchId === '确认') {
    return argument && validFishingReference(argument, 'z') ? { mode: 'confirm' as const, reference: argument } : null;
  }
  if (!/^[A-Za-z0-9_.:-]{1,40}$/.test(catchId)) {
    return null;
  }
  const price = argument === undefined ? null : Number(argument);

  if (price !== null && (!/^[1-9]\d*$/.test(argument) || !Number.isSafeInteger(price) || price > 100000000)) {
    return null;
  }

  return { mode: price === null ? ('start' as const) : ('direct' as const), category: 'fish', catchId, firstNumber: price, secondNumber: null };
}

/** Preserve the original market workflow while keeping catch IDs as strings. */
export async function handleFishingMarketSell(event: GameEvent, next: Next): Promise<boolean> {
  const match = /^\s*[/#＃!！]?交易上架\s+(?:鱼类|渔获|fish)(\d+)?(?:\s+(.*?))?\s*$/.exec(event.MessageText ?? '');

  if (!match) {
    return false;
  }
  const [message] = useMessage();
  const common = { bid: event.UserId, isPrivate: isPrivateEvent(event) };
  const footer = [manual('返回渔获', '/储物袋 渔获'), manual('我的上架', '/我的上架')];
  const send = async (body: Parameters<typeof message.send>[0]) => {
    const receipts = await message.send(body);

    if (!receipts.length || receipts.some(receipt => receipt.code !== ResultCode.Ok)) {
      throw new Error('鱼交易消息未确认送达');
    }
  };
  const parts = match[2]?.split(/\s+/).filter(Boolean) ?? [];
  const args = [...(event.MessageText ?? '')].length <= 80 ? parseFishMarketArguments(parts, match[1]) : null;

  if (!args) {
    await send(
      errorBubble({
        ...common,
        title: '交易上架 · 未完成',
        reason: '说明：/交易上架 鱼类 [境界 [页码]]，或 /交易上架 鱼类 完整鱼编号 [整尾灵晶单价]。数量固定1。',
        footer
      })
    );

    return true;
  }
  const { mode } = args;

  try {
    const response = await runRobotBusiness(
      event,
      'market.sell',
      args,
      (data, uid) => parseRobotMarketSell(data, mode === 'direct' ? 'receipt' : mode === 'quote' ? 'start' : mode, 'fish', uid),
      next,
      async reply => {
        await send(
          buildBubble({
            ...common,
            title: reply.title || '交易上架 · 未完成',
            sections: [{ lines: [reply.text], actions: reply.buttons.map(button => manual(button.label, button.command)) }],
            footer
          })
        );
      },
      mode === 'confirm' || mode === 'direct' || mode === 'quote' ? createBackendRequestContext(event, 'market.sell.fish') : createBackendReadRequestContext()
    );

    if (response.handled) {
      return true;
    }
    const data = response.data;

    if (data.mode === 'confirm') {
      const confirmation = data.fishConfirmation;

      await send(fishingBubble(confirmation, event, confirmation.confirmationRef ? `/交易上架 鱼类 确认 ${confirmation.confirmationRef}` : undefined));
      if (confirmation.confirmationRef) {
        trackStage(event, '珍宝楼鱼类上架预览送达');
      }

      return true;
    }
    if (data.mode === 'fish-picker') {
      const expected = 'speciesId' in args ? 'market-fish-instances' : 'market-fish-species';

      if (data.view.view !== expected) {
        throw new Error('可上架鱼类列表与筛选条件不一致');
      }
      await send(fishingBubble(data.view, event));

      return true;
    }
    if (data.mode === 'receipt') {
      if (mode === 'confirm') {
        trackStage(event, '珍宝楼鱼类上架确认成功');
      }
      await send(fishingBubble(data.receipt, event));

      return true;
    }
    if (mode === 'quote' && data.mode === 'start' && data.fishConfirmation?.confirmationRef) {
      await send(fishingBubble(data.fishConfirmation, event, `/交易上架 鱼类 确认 ${data.fishConfirmation.confirmationRef}`));
      trackStage(event, '珍宝楼鱼类上架预览送达');

      return true;
    }
    if (data.mode !== 'start' || args.mode !== 'start' || data.fishConfirmation || !data.range.fixedQuantity || data.range.maxListingQuantity !== 1) {
      throw new Error('鱼单尾交易规则不匹配');
    }
    const { catchId } = args;
    const range = data.range;
    const referenceText = range.referencePrice >= range.minPrice && range.referencePrice <= range.maxPrice ? `（参考价 ${range.referencePrice} 灵晶）` : '';
    const actions: BubbleAction[] = [];

    for (const [label, amount] of [
      ['最低价', range.minPrice],
      ['最高价', range.maxPrice],
      ['参考价', range.referencePrice]
    ] as const) {
      const command = `/交易上架 鱼类 ${catchId} ${amount}`;

      if (range.referenceFee !== undefined && label !== '参考价') {
        continue;
      }
      if (amount >= range.minPrice && amount <= range.maxPrice && !actions.some(action => action.command === command)) {
        actions.push(manual(range.referenceFee === undefined ? label : `按${amount}灵晶上架`, command));
      }
    }
    await send(
      buildBubble({
        ...common,
        title: '交易上架',
        sections: [
          {
            title: data.itemName ?? '原渔获',
            id: catchId,
            lines: [
              ...(data.weightG === undefined ? [] : [`重量：${kg(data.weightG)}`]),
              '数量：1尾',
              ...(data.listingId
                ? [...(data.message ? [data.message] : []), `上架ID：${data.listingId}`]
                : [
                    `单价区间：${range.minPrice}~${range.maxPrice} 灵晶${referenceText}`,
                    ...(range.referenceFee === undefined
                      ? []
                      : [`手续费：按参考价上架先扣${range.referenceFee}灵晶`, `成交净得：按参考价成交净得${range.referencePrice - range.referenceFee}灵晶`]),
                    '状态：成交前仍占1个渔获位置。',
                    '说明：可修改快捷指令里的单价，发送后直接上架。'
                  ])
            ],
            actions: data.listingId ? [] : actions
          }
        ],
        footer:
          referenceText && range.referenceFee !== undefined ? [manual('修改标价', `/交易上架 鱼类 报价 ${catchId} ${range.referencePrice}`), ...footer] : footer
      })
    );
  } catch {
    await send(
      errorBubble({ ...common, title: '交易上架 · 结果待核对', reason: '说明：本次市场结果尚未核实，请查看我的上架；不要重新选择另一尾鱼代替原操作。', footer })
    );
  }

  return true;
}
