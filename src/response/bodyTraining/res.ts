import { onResponse, useEvent, logger } from 'alemonjs';
import { createBackendRequestContext } from '@src/api/bot/context';
import { SDKError } from '@src/api/core/error';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { buildBubble, type BubbleInput } from '@src/response/presentation';
import { selects } from '@src/response/config';
import { useMessage } from '@src/utils/useMessage';
import { parseTrainingCommand, validRef } from './commands';
import { quoteLines, receiptLines, type TrainingQuote, type TrainingView, type TrainingReceipt, type TrainingHistory } from './model';
import { trainingScreen, historyScreen, omenSection } from './view';

const back = { label: '返回身况', command: '/百脉淬身 身况', autoEnter: false };
const myTraining = { label: '我的炼体', command: '/我的炼体', autoEnter: false };

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function view(value: unknown): TrainingView {
  if (
    !record(value) ||
    typeof value.unlocked !== 'boolean' ||
    (value.unlocked && (!Number.isSafeInteger(value.stageId) || !record(value.attributes) || !Array.isArray(value.presets)))
  ) {
    throw new Error('身况回执不完整');
  }

  return value as TrainingView;
}
function quote(value: unknown): TrainingQuote {
  if (!record(value) || typeof value.message !== 'string' || typeof value.confirmationRef !== 'string' || !validRef(value.confirmationRef)) {
    throw new Error('确认凭据无效');
  }

  return value as TrainingQuote;
}
function receipt(value: unknown): TrainingReceipt {
  if (!record(value) || typeof value.message !== 'string' || typeof value.action !== 'string') {
    throw new Error('炼体回执不完整');
  }

  return value as TrainingReceipt;
}

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, next] = useEvent();
  const send = (screen: BubbleInput) => message.send(buildBubble({ bid: e.UserId, isPrivate: e.isPrivate ?? e.name.startsWith('private.'), ...screen }));
  const notice = (message: string) => send({ title: '百脉淬身', sections: [{ lines: [message] }], footer: [back] });
  const handleDailyLimit = async (error: unknown) => {
    if (!(error instanceof SDKError) || error.code !== 'BODY_DAILY_LIMIT') {
      return false;
    }

    await send({ title: '百脉淬身', sections: [{ lines: [`状态：${error.message}`] }], footer: [myTraining] });

    return true;
  };

  try {
    const cmd = parseTrainingCommand(e.MessageText ?? '');

    if (cmd.kind === 'invalid') {
      await notice(cmd.message);

      return;
    }
    if (cmd.kind === 'history') {
      const result = await runRobotBusiness(
        e,
        'bodyTraining.history',
        cmd.before ? { before: cmd.before } : {},
        value => {
          if (
            !record(value) ||
            !Array.isArray(value.entries) ||
            !value.entries.every(entry => record(entry) && Number.isSafeInteger(entry.id) && typeof entry.at === 'string' && record(entry.receipt))
          ) {
            throw new Error('账本回执不完整');
          }

          return value as TrainingHistory;
        },
        next
      );

      if (!result.handled) {
        await send(historyScreen(result.data, cmd.before, cmd.page, cmd.id));
      }

      return;
    }
    if (cmd.kind === 'view') {
      const prepare = cmd.pane === '我的炼体' ? 'advance' : cmd.pane === '开始' ? 'start' : undefined;
      const result = await runRobotBusiness(e, 'bodyTraining.overview', prepare ? { prepare } : {}, view, next);

      if (!result.handled) {
        await send(trainingScreen(result.data, cmd.pane, cmd.page));
      }

      return;
    }
    if (cmd.kind === 'preview') {
      const result = await runRobotBusiness(e, 'bodyTraining.preview', cmd.input, quote, next, undefined, undefined, handleDailyLimit);

      if (!result.handled) {
        await send({
          title: '百脉淬身 · 核对',
          sections: [{ lines: quoteLines(result.data, cmd.input.action) }],
          footer: [{ label: '确认本次操作', command: '/百脉淬身 确认 ' + result.data.confirmationRef, autoEnter: false }, back]
        });
      }

      return;
    }
    const ctx = createBackendRequestContext(e, 'bodyTraining.action');

    if (!ctx.idempotencyKey) {
      await notice('本次消息缺少回执编号，请重新发送指令。');

      return;
    }
    const params =
      cmd.kind === 'confirm'
        ? { confirmationRef: cmd.confirmationRef }
        : cmd.kind === 'convert'
          ? { selectedConversion: cmd.item }
          : { ...cmd.input, requestKey: ctx.idempotencyKey };
    const result = await runRobotBusiness(e, 'bodyTraining.action', params, receipt, next, undefined, ctx, handleDailyLimit);

    if (!result.handled) {
      const response = result.data;
      const r = response.action === 'choose' && response.settlement?.action === 'settle' ? response.settlement : response;
      const title =
        r.action === 'breakthrough'
          ? r.promotionFailed
            ? '晋级失败'
            : r.majorPromotion
              ? '晋级成功'
              : '突破成功'
          : r.action === 'start'
            ? '开始淬炼'
            : r.action === 'settle'
              ? '淬炼结果'
              : r.action === 'convert'
                ? '转化成功'
                : '百脉淬身 · 操作回执';

      const standaloneAdvance = r.action === 'breakthrough' && !r.promotionFailed;
      const spent = standaloneAdvance && r.items?.length ? r.items.map(item => `${item.name} ×${item.quantity}`).join('、') : undefined;
      const session = r.session;
      const omen = r.action === 'start' && session?.instant && session.omenName && session.choices?.length === 2 ? omenSection(session) : undefined;

      await send({
        title,
        sections: [...(spent ? [{ plain: true, lines: [`消耗 ${spent}`] }] : []), { lines: receiptLines(r, standaloneAdvance) }, ...(omen ? [omen] : [])],
        footer: [myTraining]
      });
    }
  } catch (error) {
    logger.error('百脉淬身收取回执失败', error);
    await notice('暂时无法收取回执，请查看身况核对进度。');
  }
});
