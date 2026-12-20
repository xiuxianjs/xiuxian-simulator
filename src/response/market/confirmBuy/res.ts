import { spiritPetAdmissionLink } from '@src/response/spiritPet/admission';
import { exitSpiritPetPreview } from '@src/response/spiritPet/previewExitRes';
import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotMarketPurchase } from '@src/api/bot/market-robot-query';
import { selects } from '@src/response/config';
import { FormatGui } from '@src/utils/messageHelper';
import { Format, onResponse, useEvent } from 'alemonjs';
import { appendMiddlewareAdvice } from '@src/response/middlewareReply';
import { withBusinessRecovery } from '@src/response/businessRecovery';
import { assertMarketMutationResult } from '@src/api/schemas/market-trade';
import { record } from '@src/api/schemas/ranking-values';
import { confirmBubble, errorBubble, resultBubble } from '@src/response/presentation';
import { marketRemainingTime, marketSpiritPetLines } from '../spiritPetFacts';

const confirmCommand = '/确认选购';
const petMarket = { label: '返回灵宠分类', command: '/珍宝楼 筛选 灵宠' };
const marketReference = /^r1_[a-z0-9]{1,13}_m_[a-z0-9]{1,13}_[a-f0-9]{24}$/;

/**
 * 选购指令
 * - 指令格式：/选购 上架ID [数量] [确认]
 * - 兼容格式：/选购 上架ID*数量 [确认]
 * - 珍宝楼购买按钮直接触发
 * - 带"确认"参数时跳过二次确认直接购买
 */
export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;
  const text = (e.MessageText ?? '').trim();
  const m = text.match(/选购\s+(\d+)(?:(?:\s+|[*xX×])(\d+))?(?:\s+(确认))?/);

  const [, next] = useEvent();
  const sendFailure = async (text: string, withBack = true) => {
    await message.send(
      FormatGui({
        isPrivate,
        bid,
        title: '珍宝楼',
        content: Format.createMarkdown().addText(text),
        header: withBack ? [{ label: '返回', command: '/珍宝楼' }] : undefined
      })
    );
  };

  if (/^(?:[/!！#＃])?确认选购(?:\s|$)/.test(text)) {
    const reference = /^(?:[/!！#＃])?确认选购\s+(\S+)$/.exec(text)?.[1] ?? '';

    if (!marketReference.test(reference) || [...`${confirmCommand} ${reference}`].length > 80) {
      await sendFailure('购买确认编号无效，请从原挂单重新预览。');

      return;
    }
    const receipt = await runRobotBusiness(e, 'market.purchase', { reference }, raw => {
      const result = record(raw).result;

      assertMarketMutationResult(result, '选购回执不完整');

      return result;
    }, next);

    if (!receipt.handled) {
      const data = receipt.data;
      const id = data.spiritPetId;

      await message.send(resultBubble({
        isPrivate, bid, title: id ? '灵宠成交' : '珍宝楼', status: 'done', bar: id ? false : undefined,
        lines: [`结果：${id ? '灵宠已成交，可在「我的灵宠」查看' : data.message}`, ...(id ? [`灵宠：${data.itemName ?? '灵宠'} #${id}`, `实付：${data.totalPrice} 灵晶`] : [])],
        actions: id ? [{ label: '查看灵宠', command: `/灵宠详情 ${id}` }, spiritPetAdmissionLink(id)] : [],
        footer: [id ? petMarket : { label: '返回珍宝楼', command: '/珍宝楼' }, { label: '交易记录', command: '/我的交易记录' }]
      }));
    }

    return;
  }
  let loaded;

  try {
    loaded = await runRobotBusiness(
      e,
      'market.purchase',
      {
        listingId: m ? Number(m[1]) : null,
        quantity: m ? (m[2] ? Number(m[2]) : 1) : null,
        confirmed: m?.[3] === '确认'
      },
      parseRobotMarketPurchase,
      next,
      async reply => {
        await sendFailure(reply.text, reply.buttons.length > 0);
      }
    );
  } catch (error) {
    await sendFailure(error instanceof Error ? error.message : '选购失败，请稍后再试');

    return;
  }
  if (loaded.handled) {
    return;
  }

  if ('preview' in loaded.data) {
    const data = loaded.data.preview;

    if (data.spiritPet) {
      const ref = loaded.data.reference;

      if (!ref || !marketReference.test(ref) || [...`${confirmCommand} ${ref}`].length > 80) {
        await message.send(errorBubble({ isPrivate, bid, bar: false, title: '灵宠购买预览', reason: '购买预览已失效，请重新打开挂单。', footer: [petMarket] }));

        return;
      }
      await message.send(confirmBubble({
        isPrivate, bid, bar: false,
        title: '灵宠购买预览',
        target: [
          `灵宠：${data.itemName} · 挂单 #${data.listingId}`,
          ...marketSpiritPetLines(data.spiritPet),
          ...(data.listingEndsAt ? [`挂单剩余：${marketRemainingTime(data.listingEndsAt)}`] : []),
          ...(data.petCanFight === false ? [`出战：主角需达到${data.spiritPet.realmName ?? '灵宠当前境界'}`] : [])
        ],
        costs: [`实付：${data.totalPrice} ${data.currencyName}`],
        risks: [
          ...(data.shortPetLife ? ['剩余寿命少于 24 小时，买入后继续计时'] : []),
          ...(data.overpriceWarning ? [data.overpriceWarning] : [])
        ],
        actions: [{ label: '确认购买', command: `${confirmCommand} ${ref}` }],
        actionsInFooter: true,
        back: exitSpiritPetPreview(ref)
      }));

      return;
    }
    const confirmMd = Format.createMarkdown();

    if (data.equipmentHint) {
      confirmMd.addText(data.equipmentHint);
      confirmMd.addNewline();
    }

    if (data.overpriceWarning) {
      confirmMd.addText(data.overpriceWarning);
      confirmMd.addNewline();
    }

    if (data.shouldConfirm) {
      confirmMd.addText('⚠️ 大额购买提醒');
      confirmMd.addNewline();
    }

    confirmMd.addText(`将购买：${data.itemName} ×${data.quantity}`);
    confirmMd.addNewline();
    confirmMd.addText(`合计：${data.totalPrice} ${data.currencyName}`);
    confirmMd.addNewline();
    confirmMd.addText('确认购买？');

    void message.send(
      FormatGui({
        isPrivate,
        bid,
        title: '珍宝楼',
        content: confirmMd,
        footer: [
          { label: '确认', command: `/选购 ${data.listingId} ${data.quantity} 确认` },
          { label: '取消', command: '/珍宝楼' }
        ]
      })
    );

    return;
  }

  const md = Format.createMarkdown();
  const displayMsg = loaded.data.message;

  md.addText(displayMsg);
  appendMiddlewareAdvice(
    md,
    withBusinessRecovery('market.purchase', {
      title: '',
      heading: '',
      text: displayMsg,
      buttons: [],
      advice: []
    }).advice
  );
  md.addNewline();

  void message.send(
    FormatGui({
      isPrivate,
      bid,
      title: '珍宝楼',
      content: md,
      header: [
        { label: '返回', command: '/珍宝楼' },
        { label: '交易记录', command: '/我的交易记录' }
      ]
    })
  );
});
