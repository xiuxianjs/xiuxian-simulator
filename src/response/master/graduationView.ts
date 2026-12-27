import { Format, useEvent } from 'alemonjs';
import { useMessage } from '@src/utils/useMessage';
import { FormatGui } from '@src/utils/messageHelper';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseMasterAction, parseMasterDecision } from '@src/api/bot/master-actions';
import { appendMiddlewareAdvice, appendMiddlewareBlocks } from '@src/response/middlewareReply';
import { masterRecoveryTips } from '@src/response/masterRecovery';
import { adviceRenderer } from '@src/response/feedbackRenderer';
import { buildBubble, type BubbleSection } from '@src/response/presentation';
import { getCommandBusinessErrorMessage } from '@src/utils/commandError';
import type { RobotMiddlewareReply } from '@src/api/bot/middleware-entry';
import type { GameEvent } from '@src/types/event';
import { back } from './applicationView';

function facts(value: unknown): string[] {
  if (!value || typeof value !== 'object') {
    return [];
  }
  const row = value as Record<string, unknown>;
  const g = row.graduation as
    | {
        masterName: string;
        masterId: number;
        masterRealm: string;
        discipleName: string;
        discipleId: number;
        discipleRealm: string;
        progress: Record<string, unknown>;
      }
    | undefined;

  if (!g?.progress) {
    return [];
  }
  const p = g.progress;

  return [
    '师父：' + g.masterName + ' #' + g.masterId + ' · ' + g.masterRealm,
    '徒弟：' + g.discipleName + ' #' + g.discipleId + ' · ' + g.discipleRealm,
    '关系 ' + p.relationDays + '/' + p.requiredRelationDays + '天 · 活跃 ' + p.activeDays + '/' + p.requiredActiveDays + '天',
    '互动 ' + p.interactionCount + '/' + p.requiredInteractionCount + '次',
    '目标：' + p.targetRealm + ' · ' + (p.targetReached ? '已达成' : '未达成'),
    '突破奖励：' + (p.breakthroughRewarded ? '已领取' : '未领取'),
    String(p.statusText)
  ];
}

function status(text: string, write: boolean) {
  if (/出师申请已存在/.test(text)) {
    return '重复申请 · 等待师父确认';
  }
  if (/未达到出师|尚未满足出师/.test(text)) {
    return '条件未达成';
  }
  if (/不存在|没有来自|已变更|过期/.test(text)) {
    return '申请不可用';
  }
  if (/暂时不可用|暂不可用|超时|待核对|未配置|内部错误|响应不完整|无法确认|加载失败/.test(text)) {
    return write ? '结果待核对' : '加载失败';
  }

  return '操作未完成';
}

export async function graduation(event: GameEvent, mode: 'apply' | 'accept' | 'reject') {
  const [message] = useMessage(event);
  const [, next] = useEvent();
  const apply = mode === 'apply';
  const reject = mode === 'reject';
  const command = reject ? '拒绝出师' : '同意出师';
  const arg =
    event.MessageText?.trim()
      .match(/^[!！/#＃]?(?:同意|拒绝)出师(?:\s+(.+))?$/)?.[1]
      ?.trim() ?? '';
  const operation = ('master.graduation-' + mode) as 'master.graduation-apply' | 'master.graduation-accept' | 'master.graduation-reject';
  const frame = { bid: event.UserId, isPrivate: event.isPrivate ?? false, title: '出师申请' };
  const footer = [apply ? { label: '查看出师条件', command: '/我的师门 师父' } : { label: '查看申请', command: '/' + command }, back];
  const render = adviceRenderer(async (reply: RobotMiddlewareReply) => {
    const state = status(reply.text, apply || !!arg);
    const md = Format.createMarkdown()
      .addBold('状态：' + state)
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
    if (state === '结果待核对') {
      md.addNewline().addText('请核对师门关系和原回执，避免重复提交。');
    }
    await message.send(FormatGui({ ...frame, content: md, footer: [reply.buttons.filter(b => !footer.some(f => f.command === b.command)), footer] }));
  });
  const handleError = async (error: unknown) => {
    const text = getCommandBusinessErrorMessage(error);

    if (text === undefined) {
      return false;
    }
    await render({ title: frame.title, heading: '', text, buttons: [], advice: masterRecoveryTips(operation, text) });

    return true;
  };
  const loaded = await runRobotBusiness(
    event,
    operation,
    apply ? {} : { discipleArg: arg },
    value => {
      const result = apply ? { outcome: 'decided' as const, ...parseMasterAction(value) } : parseMasterDecision(value);

      return { result, raw: value as Record<string, unknown> };
    },
    next,
    render,
    undefined,
    handleError
  ).catch(async () => {
    await render({ title: frame.title, heading: '', text: apply || arg ? '暂时无法确认操作结果。' : '加载失败，请重新查看申请。', buttons: [], advice: [] });

    return { handled: true as const };
  });

  if (loaded.handled) {
    return;
  }
  const { result, raw } = loaded.data;

  if (result.outcome === 'list') {
    const sections: BubbleSection[] = [{ lines: [result.received.length ? '待处理的出师申请：' + result.received.length + '条' : '暂无待处理的出师申请'] }];

    for (const item of result.received) {
      const detail = facts(item);

      sections.push({
        title: item.fromName,
        id: item.fromUserId,
        lines: ['状态：待审核', 'UID：' + item.fromUserId, ...(item.fromMid ? ['MID：' + item.fromMid] : []), '境界：' + item.fromRealm, ...detail],
        actions: [
          ...(!reject ? [{ label: '同意出师', command: '/同意出师 ' + item.fromUserId, autoEnter: false }] : []),
          { label: '拒绝出师', command: '/拒绝出师 ' + item.fromUserId, autoEnter: false }
        ]
      });
    }
    await message.send(buildBubble({ ...frame, sections, footer: [back] }));

    return;
  }
  const lines = ['状态：' + (apply ? '申请成功 · 等待师父确认' : reject ? '已拒绝 · 师徒关系保留' : '已同意 · 正式出师'), result.message, ...facts(raw)];

  if (!apply && !reject && Number.isSafeInteger(raw.rewardExperience)) {
    lines.push('徒弟修为：+' + raw.rewardExperience, '师父当前师德：' + raw.virtueExperience);
  }
  const md = Format.createMarkdown().addBlockquote(Format.createMarkdown().addText(lines.join('\n')));

  appendMiddlewareAdvice(md, masterRecoveryTips(operation, result.message));
  await message.send(FormatGui({ ...frame, content: md, footer }));
}
