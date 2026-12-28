import { trackAlchemy } from '@src/analytics';
import { onResponse, useEvent } from 'alemonjs';
import { selects } from '@src/response/config';
import { runRobotBusiness } from '@src/response/robotBusiness';
import { sendMiddlewareReply } from '@src/response/middlewareReply';
import { appendCompactTreasureEffects } from '@src/response/treasureEffects';
import { parseAlchemyV2Reply } from '@src/api/bot/alchemy-v2';
import { encyclopediaUrl, parseEncyclopediaLinkCommand } from '@src/utils/encyclopediaMessage';
import { getCommandErrorMessage } from '@src/utils/commandError';
import { alchemyRetryCommand, normalizeAlchemyCommand } from './commands';

// Navigation only: never retain a confirmation token or authoritative game state.
const previewTargets = new Map<string, { command: string; expires: number }>();

export default onResponse(selects, async event => {
  const [, next] = useEvent();
  const originalText = event.MessageText;

  event.MessageText = normalizeAlchemyCommand(originalText ?? '');

  try {
    const result = await runRobotBusiness(event, 'alchemy.v2', {}, parseAlchemyV2Reply, next);

    if (!result.handled) {
      const settlement = result.data.alchemySettlement;

      if (settlement && !settlement.replayed) {
        const { count, successCount, failedCount, exp } = settlement;

        trackAlchemy(event.uid, successCount > 0, { count, successCount, failedCount, exp });
      }
      const key = JSON.stringify([event.Platform, event.BotId, event.UserId, event.uid]);
      const command = event.MessageText ?? '';
      const panel = /^\/炼丹(?:\s+(丹方|记录|指引)(?:\s|$)|$)/.exec(command);
      const header = panel
        ? [
            { label: '职业', command: '/炼丹', selected: !panel[1], autoEnter: false },
            { label: '丹方', command: '/炼丹 丹方', selected: panel[1] === '丹方', autoEnter: false },
            { label: '记录', command: '/炼丹 记录', selected: panel[1] === '记录', autoEnter: false }
          ]
        : undefined;

      if (header) {
        const guideTab = { label: '指引', command: '/炼丹 指引', selected: panel?.[1] === '指引', autoEnter: false };

        result.data.buttons = [
          guideTab,
          ...result.data.buttons.filter(button => !header.some(tab => tab.command === button.command) && button.command !== '/炼丹 指引')
        ];
      }
      const preview = /^\/炼丹 预览 ([1-9]\d*) ([1-9]\d*)$/.exec(command);

      if (preview && Number(preview[2]) <= 1000) {
        previewTargets.delete(key);
        previewTargets.set(key, { command, expires: Date.now() + 30 * 60 * 1000 });
        if (previewTargets.size > 256) {
          previewTargets.delete(previewTargets.keys().next().value!);
        }
      }
      const target = previewTargets.get(key);

      if (target && target.expires <= Date.now()) {
        previewTargets.delete(key);
      } else if (target && /^\/炼丹 (?:天工|装备|卸下|补领天工|确认)(?:\s|$)/.test(command)) {
        // A craft receipt already has its authoritative next-preview action.
        if (!result.data.buttons.some(button => button.label === '再次预览')) {
          result.data.buttons = [
            { label: '返回原丹方预览', command: target.command },
            ...result.data.buttons.filter(button => button.label !== '返回丹方预览' && button.command !== target.command)
          ];
        }
      }
      await sendMiddlewareReply(
        event,
        result.data,
        'footer',
        false,
        command => {
          if (!command.startsWith('/图鉴详情 材料 ')) {
            return undefined;
          }
          const target = parseEncyclopediaLinkCommand(command, true);

          return typeof target === 'string' ? undefined : encyclopediaUrl(target);
        },
        header,
        appendCompactTreasureEffects
      );
    }
  } catch (error) {
    const confirmation = /^\/炼丹 确认 \S+$/.test(event.MessageText ?? '');
    const retry = alchemyRetryCommand(event.MessageText ?? '');

    await sendMiddlewareReply(
      event,
      {
        title: '炼丹',
        heading: '',
        text: confirmation ? '本次操作结果暂未确认。请重试原操作核对结果；若已完成，将返回原回执，不会重复扣料或扣款。' : getCommandErrorMessage(error),
        buttons: retry ? [{ label: '重试原操作', command: retry }] : confirmation ? [] : [{ label: '返回炼丹', command: '/炼丹' }],
        advice: []
      },
      'footer'
    );
  } finally {
    event.MessageText = originalText;
  }
});
