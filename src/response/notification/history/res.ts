import { createBackendRequestContext } from '@src/api/bot/context';
import { parseNotificationHistory } from '@src/api/bot/notification-history-queries';
import { requestRobotBusiness } from '@src/api/bot/robot-business';
import {
  fishingBossNoticeCommand,
  fishingNotificationLayout,
  isRetiredActivityNotification,
  notificationTextLayout,
  teamMatchNoticeLayout,
  pkHistoryReportLayout
} from '@src/notification/presentation';
import { selects } from '@src/response/config';
import { mentionsRetiredFeature } from '@src/response/retiredFeatures';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { flyMailNoticeQuote, flyMailPrivateReminder, parseFlyMailNotice } from '@src/utils/flyMailPresentation';
import { section, type BubbleAction } from '@src/response/presentation/sections';
import { formatGameTime } from '@src/utils/gameTime';
import { FormatGui } from '@src/utils/messageHelper';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { useMessage } from '@src/utils/useMessage';
import { Format, logger, onResponse, ResultCode, useEvent } from 'alemonjs';

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const md = Format.createMarkdown();
  const [, parentNext] = useEvent();
  const match = (e.MessageText ?? '').trim().match(/^[!！/#＃]?(?:我的通知|通知记录)(?:\s+(\d+))?$/);

  if (!match) {
    return parentNext();
  }
  const page = Number(match[1] ?? 1);
  const isPrivate = isPrivateEvent(e);
  const frame = { isPrivate, bid: e.UserId, title: '我的通知' };
  const footer = (current: number, failed = false) => [
    [
      { label: failed ? '重试' : '刷新', command: `/我的通知 ${current}`, autoEnter: false },
      { label: '通知设置', command: '/通知设置' }
    ],
    [{ label: '返回资料', command: '/我的资料' }]
  ];
  const requestedPage = Number.isSafeInteger(page) && page > 0 ? page : 1;
  const sendFailure = async (reason = '通知记录暂时无法加载，请稍后再试。') => {
    await message.send(
      FormatGui({
        ...frame,
        content: Format.createMarkdown().addBlockquote(section({ lines: [`状态：${reason}`] })),
        footer: footer(requestedPage, true)
      })
    );
  };
  let nav: Parameters<typeof FormatGui>[0]['nav'];
  const displayedIds: string[] = [];

  try {
    const response = await runRobotBusiness(
      e,
      'notifications.history',
      { pageText: match[1] ?? '' },
      data => parseNotificationHistory(data, page),
      parentNext,
      async reply => {
        await sendFailure(reply.text === '请输入 /我的通知 或 /我的通知 页码' ? reply.text : undefined);
      }
    );

    if (response.handled) {
      return;
    }
    const result = response.data;

    nav = { current: result.page, total: result.totalPages, hasNext: result.hasNext, command: '/我的通知 {page}', autoEnter: false };

    const items = result.items.filter(
      item => !isRetiredActivityNotification(item.id) && !item.id.startsWith('guild.competition.') && !mentionsRetiredFeature(item.text)
    );

    if (items.length === 0) {
      md.addBlockquote(section({ lines: ['状态：本页暂无通知。'] }));
    }
    for (const item of items) {
      if (item.id.startsWith('flymail.subscription.required:')) {
        md.addBlockquote(section({ title: '旧飞信提醒', lines: ['状态：旧飞信转发提醒已停用。'] }));
        continue;
      }
      if (!isPrivate && (item.flymail || item.id.startsWith('flymail.'))) {
        md.addBlockquote(section({ title: '飞信提醒', lines: [`说明：${flyMailPrivateReminder}`] }));
        continue;
      }
      const mail = parseFlyMailNotice(item.flymail);

      if (item.flymail || item.id.startsWith('flymail.')) {
        md.addBlockquote(flyMailNoticeQuote(mail, e.uid, formatGameTime(item.time))).addNewline();
        continue;
      }
      const fishingCastId = item.fishingCastId ?? /^fishing\.result:(fc_[0-9a-f]{32}):[1-9]\d*$/.exec(item.id)?.[1];
      const fishing = fishingCastId === undefined ? undefined : fishingNotificationLayout(item.text, fishingCastId);
      const matchNotice = /^team\.match:[1-9]\d*:[1-9]\d*:\d+:(?:success|timeout|target-unavailable)$/.test(item.id)
        ? teamMatchNoticeLayout(item.text)
        : undefined;
      const { title, lines } = fishing ?? matchNotice ?? notificationTextLayout(item.text);
      const pk = pkHistoryReportLayout(item.id, lines);
      const reportCommand = fishing?.reportCommand ?? pk.reportCommand;
      const actions: BubbleAction[] = matchNotice?.actions ?? [];

      if (reportCommand) {
        actions.push({ label: '查看战报', command: reportCommand, autoEnter: false });
      }
      const encounterCommand = fishingBossNoticeCommand(item.fishingBossEventId);

      if (encounterCommand) {
        actions.push({ label: '查看奇遇', command: encounterCommand, autoEnter: false });
      }
      md.addBlockquote(section({ title, lines: [`时间：${formatGameTime(item.time)}`, '', ...pk.lines], actions })).addNewline();
      if (item.text !== '通知内容暂不可用' && !item.text.includes('〔非文本')) {
        displayedIds.push(item.id);
      }
    }
  } catch (error) {
    logger.error('通知记录查询失败', error);
    await sendFailure();

    return;
  }
  const receipts = await message.send(
    FormatGui({
      ...frame,
      content: md,
      nav,
      footer: footer(nav?.current ?? requestedPage)
    })
  );

  if (displayedIds.length && receipts.length && receipts.every(receipt => receipt.code === ResultCode.Ok)) {
    try {
      const receipt = await requestRobotBusiness(
        e,
        'notifications.history-delivered',
        { eventIds: displayedIds },
        data => data,
        createBackendRequestContext(e, 'notifications.history-delivered')
      );

      if (!receipt.success || receipt.branch !== 'business') {
        logger.warn('通知历史送达回执未确认');
      }
    } catch (error) {
      logger.error('通知历史送达回执失败', error);
    }
  }
});
