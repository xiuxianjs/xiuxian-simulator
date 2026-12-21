import { useMessage } from '@src/utils/useMessage';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { buildBubble, type BubbleSection, type BubbleAction } from '@src/response/presentation';
import { appendMiddlewareAdvice, appendMiddlewareBlocks, sendMiddlewareReply } from '@src/response/middlewareReply';
import { appendTreasureEffects } from '@src/response/treasureEffects';
import { adviceRenderer } from '@src/response/feedbackRenderer';
import { getCommandBusinessErrorMessage } from '@src/utils/commandError';
import { FormatGui } from '@src/utils/messageHelper';
import { Format } from 'alemonjs';
import type { GameEvent } from '@src/types/event';
import type { RobotMiddlewareReply } from '@src/api/bot/middleware-entry';
import { backToCompanion } from './queryView';

export const companionTasks = { label: '道侣任务', command: '/道侣任务' };
export const dualHistory = { label: '查看气血记录', command: '/双修 记录' };
const dualPanel = { label: '双修面板', command: '/双修' };

export function companionActivityView(event: GameEvent, title: string, dual = false) {
  const [message] = useMessage(event);
  const frame = { title, bid: event.UserId, isPrivate: isPrivateEvent(event) };
  const send = (sections: BubbleSection[], footer: BubbleAction[][] = [[backToCompanion]]) => message.send(buildBubble({ ...frame, sections, footer }));
  const pending = () => send(
      [
        {
          lines: [
            '状态：结果待核对。',
            dual ? '说明：请查看气血记录及当前道侣状态，核对后再决定是否双修。' : '说明：奖励归道侣所有，暂未获得完整领取回执，请核对对方领取状态。'
          ]
        }
      ],
      dual ? [[dualHistory], [backToCompanion]] : [[backToCompanion]]
    );
  const render = async (reply: RobotMiddlewareReply) => {
    const text = reply.text;
    const status = /今日已签到/.test(text)
      ? '道侣今日已签到'
      : /没有可领取的月卡奖励/.test(text)
        ? '暂无可领取月卡奖励'
        : /次数已达上限|次数.*上限/.test(text)
          ? '已达次数上限'
          : /待核对|服务.*不可用|服务.*未初始化|代领失败|响应不完整|内部错误/.test(text)
            ? '结果待核对'
            : '操作未完成';

    if (reply.blocks?.length || reply.rawLines || reply.nav || reply.shortages?.length || reply.treasureEffects) {
      await sendMiddlewareReply(
        event,
        { ...reply, title, buttons: [...reply.buttons.filter(b => b.command !== backToCompanion.command), backToCompanion] },
        'footer',
        true
      );

      return;
    }
    const content = Format.createMarkdown();

    if (!text.startsWith('状态：')) {
      content.addText(`状态：${status}。`).addNewline();
    }
    content.addText(text);
    if (reply.quote) {
      content.addNewline().addBlockquote(Format.createMarkdown().addText(reply.quote));
    }
    appendMiddlewareAdvice(content, reply.advice);
    const actions = reply.buttons.filter(b => b.command !== backToCompanion.command);

    if (dual && /重新打开双修面板/.test(text)) {
      actions.push(dualPanel);
    }
    if (dual && /次数已达上限/.test(text)) {
      actions.push(companionTasks);
    }
    if (status === '结果待核对' && dual) {
      actions.push(dualHistory);
    }
    if (dual && /气血待恢复/.test(text)) {
      actions.push(dualPanel);
    }
    await message.send(
      FormatGui({
        ...frame,
        content,
        footer: [[...new Map(actions.filter(b => b.command !== backToCompanion.command).map(b => [b.command, b])).values()], [backToCompanion]]
      })
    );
  };
  const renderDual = async (reply: RobotMiddlewareReply) => {
    const confirm = reply.buttons.filter(b => /^\/双修 确认 r1_/.test(b.command));
    const footer = reply.buttons.filter(b => !confirm.includes(b) && b.command !== backToCompanion.command);

    if (confirm.length && reply.blocks?.length === confirm.length && reply.blocks.every(block => !block.rows?.length && !block.inlineButtons?.length)) {
      await send(
        [
          { lines: ['状态：选择双修档位。', '条件：有效道侣关系，灵契达到共修。', ...reply.text.split('\n').filter(Boolean)] },
          ...reply.blocks.map((block, i) => ({ lines: block.text.split('\n'), actions: [confirm[i]] }))
        ],
        [[...footer], [backToCompanion]]
      );

      return;
    }
    const content = Format.createMarkdown();

    if (!reply.text.startsWith('状态：')) {
      content
        .addText(reply.title.includes('记录') ? '状态：气血记录。' : /修为：\+/.test(reply.text) ? '状态：双修结算完成。' : '状态：双修反馈。')
        .addNewline();
    }
    if (reply.heading) {
      content.addBold(reply.heading).addNewline();
    }
    reply.text
      .split('\n')
      .filter(Boolean)
      .forEach((line, index) => {
        if (index) {
          content.addNewline();
        }
        content.addText(line);
      });
    if (reply.quote) {
      content.addNewline().addBlockquote(Format.createMarkdown().addText(reply.quote));
    }
    appendMiddlewareBlocks(content, reply.blocks);
    appendTreasureEffects(content, reply.treasureEffects);
    appendMiddlewareAdvice(content, reply.advice);
    await message.send(FormatGui({ ...frame, title: reply.title || title, content, nav: reply.nav, footer: [[...confirm, ...footer], [backToCompanion]] }));
  };

  return {
    frame,
    send,
    pending,
    render: adviceRenderer(render),
    renderDual,
    handleError: async (error: unknown) => {
      const text = getCommandBusinessErrorMessage(error);

      if (text === undefined) {
        return false;
      }
      await render({ title, heading: '', text, buttons: [], advice: [] });

      return true;
    }
  };
}
