import { Format } from 'alemonjs';
import type { GameEvent } from '@src/types/event';
import type { RobotMiddlewareReply } from '@src/api/bot/middleware-entry';
import type { RobotBusinessOperation } from '@src/api/bot/robot-business';
import { useMessage } from '@src/utils/useMessage';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { getCommandBusinessErrorMessage } from '@src/utils/commandError';
import { FormatGui, addOptions } from '@src/utils/messageHelper';
import { section } from '@src/response/presentation';
import { appendMiddlewareAdvice, appendMiddlewareBlocks } from '@src/response/middlewareReply';
import { withBusinessRecovery } from '@src/response/businessRecovery';
import { adviceRenderer } from '@src/response/feedbackRenderer';

export const shopBack = { label: '返回商店', command: '/宗门商店' };
export const guildBack = { label: '返回宗门', command: '/我的宗门' };
export const settings = { label: '查看自动刷新设置', command: '/宗门商店自动刷新' };

function statusOf(text: string, mutation: boolean) {
  if (/未加入.*宗门|不在宗门|没有加入宗门/.test(text)) {
    return '尚未加入宗门';
  }
  if (/暂时不可用|暂不可用|待核对|内部错误|响应不完整|超时|网络异常|暂时无法确认|服务.*(?:未配置|未初始化)/.test(text)) {
    return mutation ? '结果待核对' : '加载失败';
  }
  if (/已经兑换|已兑换/.test(text)) {
    return '已兑换';
  }
  if (/贡献点不足/.test(text)) {
    return '贡献点不足';
  }
  if (/次数.*(?:上限|用尽|已满)/.test(text)) {
    return '刷新次数已达上限';
  }
  if (/权限|仅.*宗主|只有.*宗主/.test(text)) {
    return '操作受限';
  }
  if (/确认.*(?:失效|过期|无效)|原刷新确认内容无效/.test(text)) {
    return '确认失效';
  }
  if (/商店暂无商品/.test(text)) {
    return '暂无商品';
  }
  if (/商店未开放|商店未解锁/.test(text)) {
    return '商店未开放';
  }

  return mutation ? '操作未完成' : '暂无法查看';
}

export function shopFeedback(event: GameEvent, operation: RobotBusinessOperation, mutation: boolean) {
  const [message] = useMessage(event);
  const automatic = operation === 'guild.auto-refresh';
  const frame = { bid: event.UserId, isPrivate: isPrivateEvent(event), title: automatic ? '宗门商店自动刷新' : '宗门商店' };
  const render = adviceRenderer(async (reply: RobotMiddlewareReply) => {
    const status = statusOf(reply.text, mutation);
    const md = Format.createMarkdown().addBlockquote(section({ lines: ['状态：' + status, ...(reply.text === status ? [] : [reply.text])] }));

    if (reply.heading) {
      md.addNewline().addBold(reply.heading);
    }
    if (reply.quote && reply.quote !== reply.text) {
      md.addNewline().addBlockquote(Format.createMarkdown().addText(reply.quote));
    }
    appendMiddlewareBlocks(md, reply.blocks);
    appendMiddlewareAdvice(md, reply.advice);
    const pending = status === '结果待核对';

    if (pending) {
      md.addNewline().addText(automatic ? '请核对当前自动刷新设置，避免重复提交。' : '请核对当前商品、贡献点和宗门日志，避免重复提交。');
    }
    const buttons = reply.buttons.filter(b => !pending || [shopBack.command, guildBack.command, settings.command].includes(b.command));

    if (automatic && buttons.length) {
      md.addNewline().addText('快捷设置：');
      addOptions(md, buttons);
    }
    if (status === '贡献点不足' && !reply.advice?.some(tip => tip.command === '/宗门日常')) {
      buttons.push({ label: '查看宗门日常', command: '/宗门日常' });
    }
    const actions = automatic
      ? status === '尚未加入宗门' || status === '操作受限'
        ? []
        : [settings]
      : buttons.filter(b => b.command !== shopBack.command && b.command !== guildBack.command);
    const back = status === '尚未加入宗门' ? [guildBack] : [shopBack, guildBack];

    await message.send(FormatGui({ ...frame, content: md, footer: [actions, back] }));
  });
  const handleError = async (error: unknown) => {
    const text = getCommandBusinessErrorMessage(error);

    if (text === undefined) {
      return false;
    }
    await render(withBusinessRecovery(operation, { title: frame.title, heading: '', text, buttons: [], advice: [] }));

    return true;
  };
  const failed = () => render({ title: frame.title, heading: '', text: mutation ? '暂时无法确认操作结果。' : '服务暂时不可用，稍后可重新查看。', buttons: [], advice: [] });

  return { frame, render, handleError, failed };
}
