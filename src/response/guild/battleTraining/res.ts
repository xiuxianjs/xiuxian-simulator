import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseRobotGuildTraining } from '@src/api/bot/guild-training-robot-query';
import { selects } from '@src/response/config';
import { FormatGui } from '@src/utils/messageHelper';
import { Format, onResponse, useEvent } from 'alemonjs';

import { buildBubble, section } from '@src/response/presentation';
import { appendMiddlewareAdvice, appendMiddlewareBlocks } from '@src/response/middlewareReply';
import { withBusinessRecovery } from '@src/response/businessRecovery';
import { adviceRenderer } from '@src/response/feedbackRenderer';
import { getCommandBusinessErrorMessage } from '@src/utils/commandError';
import type { RobotMiddlewareReply } from '@src/api/bot/middleware-entry';
import { home, back, overview, upgraded } from './view';

function statusOf(text: string, upgrade: boolean) {
  if (/未加入.*宗门|没有加入宗门/.test(text)) {
    return '尚未加入宗门';
  }
  if (/已满级|已达.*上限/.test(text)) {
    return '已达上限';
  }
  if (/贡献点不足/.test(text)) {
    return '贡献点不足';
  }
  if (/宗门资源不足/.test(text)) {
    return '宗门资源不足';
  }
  if (/只有副宗主|权限/.test(text)) {
    return '操作受限';
  }
  if (/宗门达到.*级后/.test(text)) {
    return '尚未开放';
  }
  if (/暂时不可用|暂不可用|待核对|内部错误|响应不完整|超时|网络异常|暂时无法确认|服务.*(?:未配置|未初始化)/.test(text)) {
    return upgrade ? '结果待核对' : '加载失败';
  }

  return upgrade ? '升级未完成' : '查询未完成';
}

const REG = /^[!！/#＃]?宗门战备(?:\s+(团队|个人)\s+(攻|守|血|速|命|会))?$/;

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const bid = e?.UserId;
  const isPrivate = e.isPrivate ?? false;
  const [, next] = useEvent();
  const text = (e.MessageText || '').trim();
  const match = text.match(REG);

  const branch = match?.[1] as '团队' | '个人' | undefined;
  const key = match?.[2] as '攻' | '守' | '血' | '速' | '命' | '会' | undefined;
  const upgrade = !!(branch && key);
  const operation = upgrade ? 'guild.training-upgrade' : 'guild.training-overview';
  const frame = { title: '宗门战备', bid, isPrivate };
  const render = adviceRenderer(async (reply: RobotMiddlewareReply) => {
    const status = statusOf(reply.text, upgrade);
    const md = Format.createMarkdown().addBlockquote(section({ lines: ['状态：' + status, ...(upgrade ? [branch + '战备 · ' + key] : []), reply.text] }));

    if (reply.heading) {
      md.addNewline().addBold(reply.heading);
    }
    if (reply.quote && reply.quote !== reply.text) {
      md.addNewline().addBlockquote(Format.createMarkdown().addText(reply.quote));
    }
    appendMiddlewareBlocks(md, reply.blocks);
    appendMiddlewareAdvice(md, reply.advice);
    if (status === '结果待核对') {
      md.addNewline().addText('请核对当前等级、余额和原回执，避免重复升级。');
    }
    const buttons = reply.buttons.filter(b => b.command !== home.command && b.command !== back.command && !b.command.startsWith('/宗门战备 '));
    const footer = status === '尚未加入宗门' ? [home] : [back, home];

    await message.send(FormatGui({ ...frame, content: md, footer: [buttons, footer] }));
  });
  const handleError = async (error: unknown) => {
    const reason = getCommandBusinessErrorMessage(error);

    if (reason === undefined) {
      return false;
    }
    await render(withBusinessRecovery(operation, { title: frame.title, heading: '', text: reason, buttons: [], advice: [] }));

    return true;
  };
  const loaded = await runRobotBusiness(
    e,
    operation,
    upgrade ? { branch, key } : {},
    value => parseRobotGuildTraining(value, branch, key),
    next,
    render,
    undefined,
    handleError
  ).catch(async () => {
    await render({ title: frame.title, heading: '', text: upgrade ? '暂时无法确认升级结果。' : '服务暂时不可用，请重新查看战备。', buttons: [], advice: [] });

    return { handled: true as const };
  });

  if (loaded.handled) {
    return;
  }
  const result = loaded.data;

  await message.send(buildBubble({ ...frame, ...(result.code === 'OK' ? upgraded(result.data) : overview(result.data)) }));
});
