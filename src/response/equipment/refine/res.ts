import { onResponse, useEvent, logger } from 'alemonjs';
import { createBackendReadRequestContext } from '@src/api/bot/context';
import { useMessage } from '@src/utils/useMessage';
import { selects } from '@src/response/config';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { buildBubble, type BubbleInput } from '@src/response/presentation';
import { refineBubble, refineCommand, decodeRefine, decodeRefineReceipt, receiptSummary } from './view';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const send = (input: BubbleInput) => message.send(buildBubble({ ...input, bid: e.UserId, isPrivate: e.isPrivate ?? false }));
  const req = refineCommand(e.MessageText);
  const back = { label: '返回装备精炼', command: '/精炼装备' };

  if (!req) {
    await send({
      title: '装备精炼 · 用法',
      sections: [
        {
          lines: ['选择装备：/精炼装备 8127', '指定次数：/精炼装备 8127 10', '升至下一品质：/精炼装备 8127 晋升', '提示：使用背包中的装备编号']
        }
      ],
      footer: [back]
    });

    return;
  }
  const reference = typeof req.reference === 'string' ? req.reference : undefined;
  const decode = (raw: unknown) => (reference ? decodeRefineReceipt(raw) : { plan: decodeRefine(raw) });
  const unavailable = () => send({ title: '装备精炼 · 未完成', status: 'warn', sections: [{ lines: ['状态：暂时无法查看精炼预览'] }], footer: [back] });
  const pending = () => send({
      title: '装备精炼 · 待核对',
      status: 'warn',
      sections: [{ lines: ['暂未取得本次回执，请勿重复精炼', '可查看装备当前进度，稍后再核对本次消耗'] }],
      footer: [
        { label: '核对结果', command: '/查询精炼回执 ' + reference },
        { label: '查看精炼进度', command: '/精炼装备' }
      ]
    });
  let result;

  try {
    result = await runRobotBusiness(e, 'equipment.refine', req, decode, next);
  } catch (error) {
    logger.error('装备精炼请求未确认', req.mode, error);
    if (!reference) {
      await unavailable();

      return;
    }
    if (req.mode !== 'confirm') {
      await pending();

      return;
    }
    // A lost confirmation may already have committed. Only read its receipt with a separate request key.
    try {
      result = await runRobotBusiness(
        e,
        'equipment.refine',
        { mode: 'receipt', reference },
        decode,
        next,
        undefined,
        createBackendReadRequestContext(),
        undefined,
        false
      );
    } catch (lookupError) {
      logger.error('装备精炼回执核对失败', lookupError);
      await pending();

      return;
    }
  }
  if (result.handled) {
    return;
  }

  if ('summary' in result.data) {
    await send(result.data.summary);

    return;
  }
  const p = result.data.plan;

  try {
    await send(refineBubble(p, req.mode === 'rates' && typeof req.id === 'number' ? req.id : undefined));
  } catch (error) {
    logger.error('装备精炼消息展示失败', error);
    if (!p.result) {
      await unavailable();

      return;
    }
    await send(receiptSummary(p.result, p.count, p.cost));
  }
});
