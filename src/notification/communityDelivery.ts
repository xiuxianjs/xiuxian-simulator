import { commandText } from '@src/utils/commandPrefix';
import { markdownButtonLabel } from '@src/utils/buttonLabel';
import { getBackendConfig } from '@src/api/bot/config';
import { isRetryableNotificationRequestError, NotificationReceiptLookupUnavailableError } from '@src/api/bot/notification-error';
import { formatGameTime } from '@src/utils/gameTime';
import { Format, getConfigValue, logger } from 'alemonjs';
import { acquirePlatformDeliveryLease, claimCommunityNotification, readCommunitySettings, type CommunityBatch } from '@src/api/bot/notification-cache';
import { getAppConfig } from '@src/utils/appConfig';
import { addOptions, FormatGui } from '@src/utils/messageHelper';
import { notificationChannel, NotificationProbeDeferredError, readNotificationDestinationPermission } from './channel';
import { requireCommunityBotAdministrator } from './community';
import { notificationDeliveryReceipt } from './deliveryReceipt';
import { platformObservationOutbox } from './platformObservationOutbox';

type ActiveBatch = Exclude<CommunityBatch, { kind: 'welcome' }>;

/** 平台事件批次不进入玩家游戏历史，不猜测成员的私聊目标。 */
export function buildCommunityBatch(batch: ActiveBatch) {
  if (batch.kind === 'shop-raid') {
    const { id, departureAt, nextGuardSeat, noPaidGuard, manifest } = batch.convoy;
    const quote = Format.createMarkdown();
    const cargo = manifest.map(item => {
      const name = item.name?.length
        ? item.name
        : item.currency === 'SPIRIT_STONE'
          ? '灵石'
          : item.currency === 'SPIRIT_CRYSTAL'
            ? '灵晶'
            : (item.effectCode ?? `货物 #${item.templateId}`);

      return `${name} ×${item.quantity}`;
    });

    quote.addText(cargo.join('、')).addNewline();
    quote.addText(`启程：${formatGameTime(departureAt)}`).addNewline();
    addOptions(quote, [
      ...(!noPaidGuard && nextGuardSeat ? [{ label: '加入护卫', command: `/加入商运护卫 ${id} ${nextGuardSeat}` }] : []),
      { label: '创队伍', command: '/打劫队 创建' },
      { label: '查看商队', command: `/商运 ${id}` }
    ]);

    return FormatGui({
      mention: false,
      bar: false,
      title: '万宝楼商队｜护卫招募中',
      content: Format.createMarkdown().addBlockquote(quote)
    }).format.value;
  }
  const members = [...new Set(batch.items)];
  const count = members.length;
  const quote = Format.createMarkdown();

  quote.addText(`收到 ${count} 条加群申请事件，请管理员在 QQ 群管理中核实与处理。`).addNewline();
  quote.addText('事件记录不代表申请仍待审核；不会自动审批。').addNewline();
  quote.addButton(markdownButtonLabel('申请记录'), { data: commandText('加群申请记录') });

  const content = Format.createMarkdown().addBlockquote(quote);

  return FormatGui({
    mention: false,
    bar: false,
    title: '修仙 · 加群申请',
    content
  }).format.value;
}

async function deliverBatch(batch: ActiveBatch, consumer: string) {
  const settings = await readCommunitySettings(batch.target);
  const enabled = batch.kind === 'shop-raid' ? settings.shopRaidEnabled : settings.requestReminders;
  const expired = () => batch.kind === 'shop-raid' && !(Date.now() < Date.parse(batch.convoy.departureAt));

  if (getAppConfig()?.close_proactive_message || !enabled || expired()) {
    return false;
  }
  const permission = await readNotificationDestinationPermission(batch.target, { deferOnCooldown: true });

  // 新接口未确认允许时不猜测主动发送能力；未知状态稍后重试。
  if (permission?.state === 'blocked') {
    return false;
  }
  if (permission?.state !== 'allowed') {
    throw new NotificationProbeDeferredError('群主动消息权限暂时无法确认');
  }
  if (permission.retryAt && permission.retryAt > Date.now()) {
    throw new NotificationProbeDeferredError('群通知通道仍在失败冷却中');
  }
  const items = [...new Set(batch.items)];

  if (batch.kind === 'request') {
    await requireCommunityBotAdministrator(batch.target);
  }
  if (items.length === 0 || expired()) {
    return false;
  }
  // The lease lasts at least as long as this card remains useful. If QQ
  // accepted a send but its receipt was lost, a retry cannot resend the card.
  if (batch.kind === 'shop-raid' && !(await acquirePlatformDeliveryLease(batch.eventId, consumer))) {
    return false;
  }
  if (expired()) {
    return false;
  }
  try {
    await notificationChannel.send(batch.target, buildCommunityBatch({ ...batch, items }), permission);
  } catch (error) {
    if (!isRetryableNotificationRequestError(error)) {
      await notificationChannel.recordFailure(batch.target).catch(cacheError => logger.error('群平台通知失败状态保存失败', cacheError));
    }
    throw error;
  }

  return true;
}

let running = false;
let pending = false;

export async function dispatchCommunityNotifications(): Promise<void> {
  pending = true;
  if (running) {
    return;
  }
  running = true;
  try {
    while (pending) {
      pending = false;
      const values = getConfigValue() ?? {};
      const config = { ...values['qq-bot'], ...values['@alemonjs/qq-bot'] };
      const botIds = config.bots ? Object.keys(config.bots) : config.app_id ? [String(config.app_id)] : [];
      const backend = getBackendConfig();
      const selectedBotIds = backend.channelMode ? botIds.filter(id => id === backend.channelBotId) : botIds;

      if (backend.channelMode && selectedBotIds.length === 0) {
        throw new Error('渠道通知机器人未在 QQ 平台配置中启用');
      }

      const results = await Promise.allSettled(
        selectedBotIds.map(async botId => {
          for (let processed = 0; processed < 10; processed++) {
            if (getBackendConfig().notificationQueueScope !== backend.notificationQueueScope) {
              return;
            }
            const claim = await claimCommunityNotification(botId);

            if (!claim) {
              break;
            }
            const { batch, consumer, clearRecovery } = claim;

            if (getBackendConfig().notificationQueueScope !== backend.notificationQueueScope) {
              await platformObservationOutbox.recordCommunityFinish(backend.notificationQueueScope, batch.eventId, consumer, true, true);
              clearRecovery?.();

              return;
            }
            let sent = false;
            let retry = false;
            let deferred = false;

            try {
              const receipt = notificationDeliveryReceipt(batch.eventId);

              if (batch.kind !== 'welcome' && !(await receipt.read())) {
                sent = await deliverBatch(batch, consumer);
                if (sent) {
                  await receipt.save({ route: 'group', reason: 'sent' });
                }
              }
            } catch (error) {
              retry = true;
              const unavailableBeforeSend = !sent && (error instanceof NotificationReceiptLookupUnavailableError || isRetryableNotificationRequestError(error));

              deferred = unavailableBeforeSend || error instanceof NotificationProbeDeferredError;
              if (unavailableBeforeSend) {
                logger.warn('群平台通知发送前依赖不可用，延期重试', error);
              } else if (!deferred) {
                logger.warn('群平台通知等待重试', error instanceof Error ? error.message : '未知错误');
              }
            }
            const keepClaiming = await platformObservationOutbox.recordCommunityFinish(
              backend.notificationQueueScope,
              batch.eventId,
              consumer,
              retry,
              deferred
            );

            clearRecovery?.();
            if (keepClaiming === false) {
              break;
            }
            if (processed === 9) {
              pending = true;
            }
          }
        })
      );
      const failure = results.find(result => result.status === 'rejected');

      if (failure?.status === 'rejected') {
        throw failure.reason;
      }
    }
  } finally {
    running = false;
  }
}
