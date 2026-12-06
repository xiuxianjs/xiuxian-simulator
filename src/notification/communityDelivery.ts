import { commandText } from '@src/utils/commandPrefix';
import { markdownButtonLabel } from '@src/utils/buttonLabel';
import { getBackendConfig } from '@src/api/bot/config';
import { isRetryableNotificationRequestError, NotificationReceiptLookupUnavailableError } from '@src/api/bot/notification-error';
import { formatGameTime } from '@src/utils/gameTime';
import { createHash } from 'crypto';
import { Format, getConfigValue, logger } from 'alemonjs';
import {
  acquirePlatformDeliveryLease,
  claimCommunityNotification,
  memberAvailabilityBatchSize,
  NotificationMemberAvailabilityUnavailableError,
  readCommunitySettings,
  readPlatformAvailability,
  readPlatformMemberAvailability,
  type CommunityBatch
} from '@src/api/bot/notification-cache';
import { getAppConfig } from '@src/utils/appConfig';
import { addOptions, FormatGui } from '@src/utils/messageHelper';
import { notificationChannel, NotificationProbeDeferredError, readNotificationDestinationPermission } from './channel';
import { requireCommunityBotAdministrator } from './community';
import { notificationDeliveryReceipt } from './deliveryReceipt';
import { platformObservationOutbox } from './platformObservationOutbox';
import { parseSpiritPetPresence } from '@src/api/schemas/spirit-pet-presence';
import { uploadSpiritPetPortrait } from '@src/response/spiritPet/portraitMedia';
import { section } from '@src/response/presentation/sections';

const memberAvailabilityConcurrency = 8;
const welcomeScenes = ['山门风铃轻响，又有道友踏云而来。', '云间传来脚步声，仙途又添一位同行人。', '洞府外清风拂过，一段新的相逢就此开始。'];

/** 平台事件批次不进入玩家游戏历史，不猜测成员的私聊目标。 */
type WelcomePortraits = ReadonlyMap<string, NonNullable<Awaited<ReturnType<typeof uploadSpiritPetPortrait>>>>;

export function buildCommunityBatch(batch: CommunityBatch, portraits?: WelcomePortraits) {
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

  const singleProfile = batch.kind === 'welcome' && count === 1 ? batch.welcomeProfiles?.[members[0]] : undefined;
  const hasSingleProfile = !!parseSpiritPetPresence(singleProfile?.pet);
  const welcomeActions = [
    { label: '玩法大厅', command: '/我的活动' },
    { label: '关闭', command: '/配置群欢迎 关闭' }
  ];

  if (batch.kind === 'welcome') {
    // Event-based selection stays stable across retries and Redis set ordering.
    const scene = createHash('sha256').update(batch.eventId).digest().readUInt32BE(0) % welcomeScenes.length;

    if (!hasSingleProfile) {
      quote.addText(count === 1 ? welcomeScenes[scene] : `今日山门热闹，迎来 ${count} 位道友。`).addNewline().addNewline();
    }
    if (count === 1) {
      quote.addText('欢迎 ');
    }
    members.forEach((id, index) => {
      if (index > 0) {
        quote.addText(' ');
      }
      quote.addMention(id);
    });
    quote.addText(hasSingleProfile ? ' 入群' : count === 1 ? '，愿你在此结识同道，共赴仙途。' : '').addNewline();
    if (count > 1) {
      quote.addNewline().addText('仙途漫漫，往后便有同道同行。').addNewline();
    }
    if (!hasSingleProfile) {
      quote.addNewline();
      addOptions(quote, [{ label: '踏入仙途', command: '/踏入仙途' }, welcomeActions[0]]);
      quote.addNewline();
      addOptions(quote, [welcomeActions[1]]);
    }
  } else {
    quote.addText(`收到 ${count} 条加群申请事件，请管理员在 QQ 群管理中核实与处理。`).addNewline();
    quote.addText('事件记录不代表申请仍待审核；不会自动审批。').addNewline();
    quote.addButton(markdownButtonLabel('申请记录'), { data: commandText('加群申请记录') });
  }

  const content = Format.createMarkdown().addBlockquote(quote);

  if (batch.kind === 'welcome') {
    for (const id of members) {
      const profile = batch.welcomeProfiles?.[id];
      const pet = parseSpiritPetPresence(profile?.pet);

      if (!pet || typeof profile?.name !== 'string' || typeof profile.realm !== 'string') { continue; }
      const image = portraits?.get(id);

      if (hasSingleProfile && typeof profile.bannerImageUrl === 'string' && profile.bannerImageUrl) {
        content.addNewline().addImage(profile.bannerImageUrl, { width: 430, height: 100 }).addNewline();
      } else if (!hasSingleProfile && image) {
        content.addNewline().addImage(image.url, { width: image.width, height: image.height }).addNewline();
      }
      content.addBlockquote(section({
        title: profile.name,
        lines: [`境界：${profile.realm}`, `同行灵宠：${pet.name} · ${pet.realm}`]
      }));
      if (hasSingleProfile && image) {
        content.addNewline().addImage(image.url, { width: image.width, height: image.height }).addNewline();
      }
    }
    if (hasSingleProfile) {
      content.addNewline();
      addOptions(content, welcomeActions);
    }
  }

  return FormatGui({
    mention: false,
    bar: false,
    title: batch.kind === 'welcome' ? (count === 1 ? '仙途来客' : '同道相逢') : '修仙 · 加群申请',
    content
  }).format.value;
}

async function availableWelcomeMembers(target: CommunityBatch['target'], ids: string[]): Promise<string[]> {
  const available: string[] = [];
  let useBatchRead = ids.length > 1;

  for (let offset = 0; offset < ids.length;) {
    if (useBatchRead) {
      const members = ids.slice(offset, offset + memberAvailabilityBatchSize);
      const flags = await readPlatformMemberAvailability(target, members);

      if (flags !== null) {
        available.push(...members.filter((_, index) => flags[index]));
        offset += members.length;
        continue;
      }
      useBatchRead = false;
    }

    const members = ids.slice(offset, offset + memberAvailabilityConcurrency);
    const results = await Promise.allSettled(members.map(id => readPlatformAvailability(target, id)));

    for (const [index, result] of results.entries()) {
      if (result.status === 'rejected') {
        throw result.reason;
      }
      if (result.value?.available === true) {
        available.push(members[index]);
      }
    }
    offset += members.length;
  }

  return available;
}

async function deliverBatch(batch: CommunityBatch, consumer: string) {
  const settings = await readCommunitySettings(batch.target);
  const enabled = batch.kind === 'shop-raid' ? settings.shopRaidEnabled : batch.kind === 'welcome' ? settings.welcomeEnabled : settings.requestReminders;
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
  let items = [...new Set(batch.items)];

  if (batch.kind === 'welcome') {
    items = await availableWelcomeMembers(batch.target, items);
  } else if (batch.kind === 'request') {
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
  const portraits = new Map<string, NonNullable<Awaited<ReturnType<typeof uploadSpiritPetPortrait>>>>();

  if (batch.kind === 'welcome' && batch.welcomeProfiles) {
    const context = { Platform: batch.target.platform, BotId: batch.target.BotId, Target: batch.target };

    for (let offset = 0; offset < items.length; offset += memberAvailabilityConcurrency) {
      await Promise.all(items.slice(offset, offset + memberAvailabilityConcurrency).map(async id => {
        const pet = parseSpiritPetPresence(batch.welcomeProfiles?.[id]?.pet);

        if (!pet) { return; }
        const portrait = await uploadSpiritPetPortrait(context, pet.species, pet.bloodline, 'animated');

        if (portrait) { portraits.set(id, portrait); }
      }));
    }
  }

  try {
    await notificationChannel.send(batch.target, buildCommunityBatch({ ...batch, items }, portraits), permission);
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

              if (!(await receipt.read())) {
                sent = await deliverBatch(batch, consumer);
                if (sent) {
                  await receipt.save({ route: 'group', reason: 'sent' });
                }
              }
            } catch (error) {
              retry = true;
              const unavailableBeforeSend =
                !sent &&
                (error instanceof NotificationReceiptLookupUnavailableError ||
                  error instanceof NotificationMemberAvailabilityUnavailableError ||
                  isRetryableNotificationRequestError(error));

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
