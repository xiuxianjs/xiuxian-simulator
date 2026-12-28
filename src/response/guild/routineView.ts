import type { GuildDailyMilestone } from '@src/api/bot/guild-daily-task-query';
import { routine } from '@src/response/taskPanel/routine';
import { Format, logger, useEvent } from 'alemonjs';
import type { GameEvent } from '@src/types/event';
import type { RobotMiddlewareReply } from '@src/api/bot/middleware-entry';
import type { RobotBusinessOperation } from '@src/api/bot/robot-business';
import { useMessage } from '@src/utils/useMessage';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { getCommandBusinessErrorMessage } from '@src/utils/commandError';
import { FormatGui } from '@src/utils/messageHelper';
import { buildBubble, quantityText, rewardTierLine, section, type BubbleSection } from '@src/response/presentation';
import { appendMiddlewareAdvice, appendMiddlewareBlocks } from '@src/response/middlewareReply';
import { withBusinessRecovery } from '@src/response/businessRecovery';
import { adviceRenderer } from '@src/response/feedbackRenderer';
import { runRobotBusiness } from '@src/response/robotBusiness';

const home = { label: '返回宗门', command: '/我的宗门' };
const day = { label: '宗门日常', command: '/宗门日常' };
const week = { label: '宗门周常', command: '/宗门周常' };

type Routine = {
  guildId: number;
  guildName: string;
  contributionPoints: number;
  claimAllAvailable: boolean;
  canCollectMining?: boolean;
  miningAction?: string;
  canSignToday?: boolean;
  todayCheckinDone?: boolean;
  weeklyTasks?: { key: string; completed: boolean }[];
  milestones: GuildDailyMilestone[];
};

export function routinePage(weekly: boolean, data: Routine, activity: string, tasks: BubbleSection, stipend?: BubbleSection) {
  const page = weekly ? week : day;
  const sections: BubbleSection[] = [
    { title: data.guildName, id: data.guildId, lines: [activity, '贡献点：' + data.contributionPoints] },
    tasks,
    { plain: true, lines: [{ bold: '【活跃度奖励】' }] }
  ];

  for (const item of data.milestones) {
    const status = item.claimed ? 'claimed' : item.canClaim ? 'claimable' : 'locked';

    const rewards = [
      ['宗门灵石', item.rewardSpiritStone],
      ['贡献点', item.rewardContribution],
      ['宗门声望', item.rewardPrestige]
    ] as const;
    const description =
      item.description.trim() ||
      rewards.flatMap(([name, count]) => (count && Number.isSafeInteger(count) && count > 0 ? [quantityText(name, count)] : [])).join('、');

    sections.push({ plain: true, lines: [rewardTierLine(status, `${item.threshold}点`, description)] });
  }
  const hasRewards = data.milestones.some(item => item.canClaim && !item.claimed);

  if (hasRewards && !data.claimAllAvailable) {
    sections.push({ plain: true, lines: ['批领暂不可用，请刷新核对进度。'] });
  }
  if (!hasRewards) {
    sections.push({ plain: true, lines: [data.milestones.length ? '暂无可领取奖励' : '暂无活跃度奖励'] });
  }
  if (stipend) {
    sections.push(stipend);
  }
  const canSign = weekly ? data.todayCheckinDone === false && data.weeklyTasks?.some(task => task.key === 'checkin' && !task.completed) : data.canSignToday;
  const actions = [
    ...(data.claimAllAvailable && hasRewards ? [{ label: '一键领取', command: weekly ? '/一键领取宗门周活奖励' : '/一键领取宗门日活奖励' }] : []),
    ...(canSign || data.canCollectMining || data.miningAction === 'collect' || (data.claimAllAvailable && hasRewards) ? [routine] : []),
    ...(weekly && data.miningAction === 'start' ? [{ label: '开始采矿', command: '/宗门采矿' }] : []),
    { label: '商店', command: '/宗门商店' }
  ];

  return {
    title: page.label,
    header: [
      { ...day, selected: !weekly },
      { ...week, selected: weekly }
    ],
    sections,
    footer: [actions, [home]]
  };
}

export function receiptPage(weekly: boolean, status: string, lines: string[]) {
  const page = weekly ? week : day;

  return { title: page.label, sections: [{ lines: ['状态：' + status] }, { plain: true, lines }], footer: [[{ ...page, label: '查看' + page.label }], [home]] };
}

function activityStatus(text: string) {
  if (/已完成祭祀|已经签到|已签到|已祭祀/.test(text)) {
    return '今日已完成';
  }
  if (/次数.*(?:上限|用尽|已满)|已达.*次数/.test(text)) {
    return '次数已达上限';
  }

  return '操作未完成';
}

export async function runRoutine<T>(
  event: GameEvent,
  operation: RobotBusinessOperation,
  args: Record<string, unknown>,
  decode: (value: unknown) => T,
  weekly: boolean,
  present: (data: T) => Parameters<typeof buildBubble>[0],
  activity?: { title: string; readOnly?: boolean }
) {
  const [message] = useMessage(event);
  const [, next] = useEvent();
  const page = weekly ? week : day;
  const frame = { bid: event.UserId, isPrivate: isPrivateEvent(event), title: activity?.title ?? page.label };
  const mutation = !activity?.readOnly && operation !== 'guild.daily' && operation !== 'guild.weekly';
  const render = adviceRenderer(async (reply: RobotMiddlewareReply) => {
    const text = reply.text;
    const noGuild = /未加入.*宗门|没有宗门|不在宗门/.test(text);
    const uncertain = /暂时不可用|暂不可用|待核对|内部错误|响应不完整|超时|网络异常|暂时无法确认|服务.*(?:未配置|未初始化)/.test(text);
    const status = noGuild
      ? '尚未加入宗门'
      : !mutation
        ? '加载失败'
        : uncertain
          ? '结果待核对'
          : activity
            ? activityStatus(text)
            : /已领取/.test(text)
              ? '已领取'
              : /没有可领取|暂无可领取/.test(text)
                ? '暂无可领取奖励'
                : '领取未完成';
    const md = Format.createMarkdown().addBlockquote(section({ lines: ['状态：' + status, ...(text === status ? [] : [text])] }));

    if (reply.heading) {
      md.addNewline().addBold(reply.heading);
    }
    if (reply.quote && reply.quote !== text) {
      md.addNewline().addBlockquote(Format.createMarkdown().addText(reply.quote));
    }
    appendMiddlewareBlocks(
      md,
      reply.blocks?.filter(block => block.text !== text || !!block.rows?.length || !!block.inlineButtons?.length)
    );
    appendMiddlewareAdvice(md, reply.advice);
    if (status === '结果待核对') {
      md.addNewline().addText(activity ? '请查看宗门日常，核对任务进度和原回执，避免重复提交。' : '请核对原回执和当前领取状态，避免重复提交。');
    }
    const buttons = [...reply.buttons];

    if (!noGuild) {
      if (activity?.readOnly) {
        buttons.push({ label: '重新加载', command: '/祭祀祖师' });
      }
      buttons.push({ ...page, label: mutation || activity ? '查看' + page.label : '重新加载' });
    }
    const inline = new Set(reply.advice?.map(tip => tip.command));

    const unique = new Map(
      buttons
        .filter(
          b => !inline.has(b.command) &&
            b.command !== home.command &&
            (!mutation || !/领取宗门|领取全部|一键领取|宗门签到|联盟签到|宗门采矿|宗门挖矿|祭祀祖师\s/.test(b.command))
        )
        .map(b => [b.command, b])
    );

    await message.send(FormatGui({ ...frame, content: md, footer: [[...unique.values()], ...(inline.has(home.command) ? [] : [[home]])] }));
  });
  const handleError = async (error: unknown) => {
    const text = getCommandBusinessErrorMessage(error);

    if (text === undefined) {
      return false;
    }
    await render(withBusinessRecovery(operation, { title: frame.title, heading: '', text, buttons: [], advice: [] }));

    return true;
  };
  let result;

  try {
    result = await runRobotBusiness(event, operation, args, decode, next, render, undefined, handleError);
  } catch (error) {
    logger.error('宗门任务请求失败:', error);
    await render({ title: frame.title, heading: '', text: mutation ? '暂时无法确认操作结果。' : '暂时无法获取任务进度。', buttons: [], advice: [] });

    return;
  }
  if (!result.handled) {
    await message.send(buildBubble({ ...frame, ...present(result.data) }));
  }
}
