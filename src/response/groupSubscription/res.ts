import { useMessage } from '@src/utils/useMessage';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { parseGroupSubscriptionResult } from '@src/api/bot/group-subscription-business';
import { selects } from '@src/response/config';
import { buildBubble, type BubbleStatus } from '@src/response/presentation';
import { isPrivateEvent } from '@src/utils/privateEvent';
import { requestRobotBusiness } from '@src/api/bot/robot-business';
import { createBackendReadRequestContext } from '@src/api/bot/context';
import { groupSection } from './view';
import { onResponse, useEvent, logger } from 'alemonjs';

type SubscriptionAction = 'enable' | 'disable';
const refusalReasons = new Set([
  '请在需要接收通知的群内使用此功能。',
  '订阅服务未配置',
  'platform 和 channelId 必填',
  '订阅目标长度超限',
  'botId 长度超限',
  'targetScope 必须为 group 或 channel'
]);

const getAction = (messageText: string): SubscriptionAction | null => {
  const text = messageText.trim().replace(/^[!！/#＃]/, '');

  if (text === '开启群订阅') {
    return 'enable';
  }
  if (text === '关闭群订阅') {
    return 'disable';
  }

  return null;
};

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const [, parentNext] = useEvent();
  const bid = e.UserId;
  const isPrivate = isPrivateEvent(e);
  const action = getAction(e.MessageText ?? '');

  if (!action) {
    return parentNext();
  }

  const sendReceipt = (status: BubbleStatus, lines: string[], subscription?: unknown) => message.send(
      buildBubble({
        isPrivate,
        bid,
        mention: false,
        bar: false,
        title: '群通知订阅',
        status,
        sections: [{ lines }, ...(status === 'done' ? [{ ...groupSection(e, !isPrivate && Boolean(e.ChannelId), subscription), actions: undefined }] : [])],
        footer: [
          [
            { label: '查看通知设置', command: '/通知设置' },
            { label: '我的设置', command: '/我的设置' }
          ],
          [{ label: '返回通知列表', command: '/我的通知' }]
        ]
      })
    );

  const pending = [`状态：${action === 'enable' ? '开启或切换' : '关闭'}群订阅结果待核对。`, '说明：请查看通知设置，核对当前订阅与投递状态。'];

  const response = await runRobotBusiness(
    e,
    action === 'enable' ? 'notifications.group-enable' : 'notifications.group-disable',
    {
      isPrivate,
      platform: String(e.Platform ?? ''),
      channelId: e.ChannelId ? String(e.ChannelId) : '',
      botId: e.BotId ?? null,
      targetScope: e.Target?.scope === 'channel' || e.SpaceId?.startsWith('GUILD:') ? 'channel' : 'group'
    },
    value => parseGroupSubscriptionResult(value, action),
    parentNext,
    async reply => {
      if (refusalReasons.has(reply.text)) {
        await sendReceipt('fail', ['状态：操作未完成', reply.text]);
      } else {
        await sendReceipt('warn', pending);
      }
    }
  ).catch(async error => {
    logger.error('群订阅操作失败:', error);
    await sendReceipt('warn', pending);

    return { handled: true as const };
  });

  if (response.handled) {
    return;
  }

  const result = response.data;
  const outcome =
    action === 'enable'
      ? result.switched
        ? '已将订阅群切换至本群。'
        : '已在本群开启通知订阅。'
      : result.disabled
        ? '已关闭群通知订阅。'
        : '你当前未开启群通知订阅。';
  let subscription: unknown;

  try {
    const overview = await requestRobotBusiness(
      e,
      'settings.overview',
      { includeGroup: true },
      data => (data as { subscription?: unknown } | null)?.subscription,
      createBackendReadRequestContext()
    );

    if (overview.success && overview.branch === 'business' && overview.middleware.identity.account.playerId === e.uid) {
      subscription = overview.data;
    }
  } catch {
    // A committed write stays successful even if the subsequent read fails.
  }

  await sendReceipt('done', ['结果：' + outcome, ...(action === 'enable' ? ['说明：通知优先发至订阅群，权限受限时可查看通知记录。'] : [])], subscription);
});
