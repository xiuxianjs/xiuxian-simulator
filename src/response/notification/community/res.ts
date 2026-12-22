import { formatGameTime } from '@src/utils/gameTime';
import { useMessage } from '@src/utils/useMessage';
import { logger, onResponse, useEvent } from 'alemonjs';
import { selects } from '@src/response/config';
import { listCommunityJoinRequests, readCommunitySettings, writeCommunitySettings } from '@src/api/bot/notification-cache';
import { requireCommunityAdministrator, requireCommunityBotAdministrator } from '@src/notification/community';
import { buildBubble, type BubbleAction } from '@src/response/presentation';

const safeSummary = (value: string): string => value.replace(/[\r\n<>`[\]*_]/g, ' ').slice(0, 80);
const settingKeys = { 群欢迎: 'welcomeEnabled', 加群提醒: 'requestReminders', 商运公示: 'shopRaidEnabled' } as const;

export default onResponse(selects, async e => {
  const [message] = useMessage();
  const text = (e.MessageText ?? '').trim().replace(/^[!！/#＃]/, '');
  const configuration = text.match(/^配置(群欢迎|加群提醒|商运公示)\s+(开启|关闭)$/);
  const history = text.match(/^加群申请记录(?:\s+(\d+))?$/);
  const [, next] = useEvent();

  if (text !== '群通知管理' && !configuration && !history) {
    return next();
  }

  const lines: string[] = [];
  const actions: BubbleAction[] = [];
  let nav: { current: number; hasNext?: boolean; command: string } | undefined;

  try {
    const target = await requireCommunityAdministrator(e);

    if (history) {
      await requireCommunityBotAdministrator(target);
      const page = Number(history[1] ?? 1);

      if (!Number.isSafeInteger(page) || page < 1) {
        throw new Error('页码必须是正整数。');
      }
      const result = await listCommunityJoinRequests(target, page);

      lines.push('平台事件摘要；收到事件不代表申请仍待审核。', '请在 QQ 群管理中核实与处理；此处不会自动审批。');
      if (result.items.length === 0) {
        lines.push('本页暂无申请记录。');
      }
      for (const request of result.items) {
        lines.push(
          `${safeSummary(request.userName || request.userId)} · ${request.autoApproved ? '平台已自动通过' : '已收到，状态待核实'}`,
          `申请时间：${formatGameTime(request.appliedAt)}`
        );
      }
      if (result.hasNext || page > 1) {
        nav = { current: page, hasNext: result.hasNext, command: '/加群申请记录 {page}' };
      }
    } else {
      const settings = await readCommunitySettings(target);

      if (configuration) {
        const enabled = configuration[2] === '开启';
        const name = configuration[1] as keyof typeof settingKeys;
        const key = settingKeys[name];

        if (configuration[1] === '加群提醒' && enabled) {
          await requireCommunityBotAdministrator(target);
        }
        await writeCommunitySettings(target, {
          ...settings,
          [key]: enabled,
          updatedBy: e.UserId,
          updatedAt: Date.now()
        });
        settings[key] = enabled;
        lines.push(`结果：本群${name === '群欢迎' ? '成员欢迎' : name}已${enabled ? '开启' : '关闭'}。`);
      } else if (text !== '群通知管理') {
        throw new Error('请使用 /群通知管理、/配置群欢迎 开启或关闭、/配置加群提醒 开启或关闭、/加群申请记录。');
      }
      lines.push(
        `成员欢迎：${settings.welcomeEnabled ? '已开启' : '已关闭'}`,
        `加群申请提醒：${settings.requestReminders ? '已开启' : '已关闭'}`,
        `商运公示订阅：${settings.shopRaidEnabled ? '已开启' : '已关闭'}`,
        '这些设置不改变个人游戏订阅。主动提醒还需应用推送能力、额度及群授权。'
      );
      if (settings.failedBatches) {
        lines.push(`有 ${settings.failedBatches} 批提醒多次失败，已停止重试；请核对权限和平台限制。`);
      }
      actions.push(
        { label: settings.welcomeEnabled ? '关闭欢迎' : '开启欢迎', command: `配置群欢迎 ${settings.welcomeEnabled ? '关闭' : '开启'}` },
        { label: settings.requestReminders ? '关闭提醒' : '开启提醒', command: `配置加群提醒 ${settings.requestReminders ? '关闭' : '开启'}` },
        { label: '申请记录', command: '加群申请记录' },
        { label: settings.shopRaidEnabled ? '关闭商运公示' : '开启商运公示', command: `配置商运公示 ${settings.shopRaidEnabled ? '关闭' : '开启'}` }
      );
    }
  } catch (error) {
    logger.warn('群通知管理操作未完成', error instanceof Error ? error.message : '未知错误');
    lines.push(error instanceof Error ? error.message : '群通知管理暂时不可用。');
  }
  await message.send(
    buildBubble({
      isPrivate: e.isPrivate,
      bid: e.UserId,
      mention: false,
      bar: false,
      title: '修仙 · 群通知管理',
      sections: [{ lines, actions: actions.length ? actions : undefined }],
      nav
    })
  );
});
