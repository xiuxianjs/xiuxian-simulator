import { Format, useEvent, useMention } from 'alemonjs';
import { useMessage } from '@src/utils/useMessage';
import { parseExpelMasterCommand, masterMentionBid } from '@src/utils/masterCommand';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { buildBubble, confirmBubble } from '@src/response/presentation';
import { appendMiddlewareAdvice, appendMiddlewareBlocks } from '@src/response/middlewareReply';
import { adviceRenderer } from '@src/response/feedbackRenderer';
import { masterRecoveryTips } from '@src/response/masterRecovery';
import { getCommandBusinessErrorMessage } from '@src/utils/commandError';
import { FormatGui } from '@src/utils/messageHelper';
import type { GameEvent } from '@src/types/event';
import type { RobotMiddlewareReply } from '@src/api/bot/middleware-entry';
import { back } from './applicationView';

const reference = /^r1_[a-z0-9]{1,13}_me_[a-z0-9]{1,13}_[a-f0-9]{24}$/;

type Quote = {
  masterId: number;
  discipleId: number;
  masterName: string;
  discipleName: string;
  experience: number;
  virtue: number;
  inactive: number;
  cooldown: number;
  expel: boolean;
};

function parse(value: unknown, expel: boolean) {
  const row = value as { outcome: string; reference?: string; message: string; departure?: Quote };

  if (row?.outcome === 'usage') {
    return { usage: true as const };
  }
  const q = row?.departure;

  if (
    q?.expel !== expel ||
    typeof q.masterName !== 'string' ||
    typeof q.discipleName !== 'string' ||
    ![q.masterId, q.discipleId, q.experience, q.virtue, q.inactive, q.cooldown].every(n => Number.isSafeInteger(n) && n >= 0) ||
    !(row.outcome === 'preview' ? reference.test(row.reference ?? '') : row.outcome === 'result' && typeof row.message === 'string')
  ) {
    throw new Error('师门操作响应不完整');
  }

  return { usage: false as const, quote: q, reference: row.reference, message: row.message, preview: row.outcome === 'preview' };
}

export async function departure(e: GameEvent, expel: boolean) {
  const [message] = useMessage();
  const [, next] = useEvent();
  const [mention] = useMention();
  const title = expel ? '逐出师门' : '叛离师门';
  const op = expel ? 'master.expel' : 'master.rebel';
  const frame = { bid: e.UserId, isPrivate: e.isPrivate ?? false, title };
  const text = e.MessageText?.trim() ?? '';
  const ref = text.match(/\s+确认\s+(\S+)$/)?.[1];
  const target = expel ? (parseExpelMasterCommand(text) ?? '') : '';
  const render = adviceRenderer(async (reply: RobotMiddlewareReply) => {
    const pending = !!ref && /暂时不可用|待核对|超时|响应不完整|无法确认|内部错误|未配置/.test(reply.text);
    const md = Format.createMarkdown()
      .addBold('状态：' + (pending ? '结果待核对' : ref ? '操作未完成' : '无法预览'))
      .addNewline()
      .addText(reply.text);

    if (reply.heading) {
      md.addNewline().addBold(reply.heading);
    }
    if (reply.quote && reply.quote !== reply.text) {
      md.addNewline().addText(reply.quote);
    }
    appendMiddlewareBlocks(md, reply.blocks);
    appendMiddlewareAdvice(md, reply.advice);
    if (pending) {
      md.addNewline().addText('请核对师门履历与原回执，避免重复提交。');
    }
    await message.send(FormatGui({ ...frame, content: md, footer: [reply.buttons.filter(b => b.command !== back.command), [back]] }));
  });
  const fail = (text: string) => render({ title, heading: '', text, buttons: [], advice: masterRecoveryTips(op, text) });

  if (/\s+确认(?:\s|$)/.test(text) && (!ref || !reference.test(ref))) {
    await fail('确认编号无效，请重新查看师门。');

    return;
  }
  try {
    const targetBid = expel && !ref ? await masterMentionBid(mention) : undefined;
    const args = ref
      ? { reference: ref, ...(expel ? { targetArg: '' } : {}) }
      : { preview: true, ...(expel ? { targetArg: target, ...(targetBid ? { targetBid } : {}) } : {}) };
    const loaded = await runRobotBusiness(
      e,
      op,
      args,
      value => parse(value, expel),
      next,
      render,
      undefined,
      async error => {
        const reason = getCommandBusinessErrorMessage(error);

        if (reason === undefined) {
          return false;
        }
        await fail(reason);

        return true;
      }
    );

    if (loaded.handled) {
      return;
    }
    const data = loaded.data;

    if (data.usage) {
      await fail('使用方法：逐出师门 <徒弟UID|@目标>');

      return;
    }
    const q = data.quote;
    const targetLines = [
      '师父：' + q.masterName + ' #' + q.masterId,
      '徒弟：' + q.discipleName + ' #' + q.discipleId,
      '师徒关系结束，赐福失效，待审出师申请取消。'
    ];
    const costs = ['徒弟修为扣除：' + q.experience, '师父师德扣除：' + q.virtue, '再次拜师冷却：' + q.cooldown + '天'];
    const condition = (expel ? '徒弟连续5天未回应可免扣师德' : '师父连续5天未扶持可免扣修为') + '，当前' + q.inactive + '天。';

    if (data.preview) {
      await message.send(
        confirmBubble({
          ...frame,
          title: title + ' · 确认',
          target: [...targetLines, condition, '有效期：60秒'],
          costs,
          actions: [{ label: '确认' + title, command: '/' + title + ' 确认 ' + data.reference, autoEnter: false }],
          back: { label: '取消并返回师门', command: back.command }
        })
      );
    } else {
      await message.send(
        buildBubble({
          ...frame,
          sections: [{ lines: ['状态：操作成功', data.message, ...targetLines, ...costs] }],
          footer: [{ label: '查看履历', command: '/我的师门 履历' }, back]
        })
      );
    }
  } catch {
    await fail(ref ? '暂时无法确认操作结果。' : '预览加载失败，请重新查看师门。');
  }
}
