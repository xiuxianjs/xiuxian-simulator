import { harvestCycles, harvestRevision, type CaveView } from '../agent-play/harvest-cycles';
import { compareForecast } from './meditation-forecast';
import { compareLoadouts } from './loadout-comparison';
import { taskList } from './goal-schema';
import { realmTasks } from '../agent-play/realm-tasks';
import type { Realm } from '../agent-play/goal-review';
import { createHmac } from 'node:crypto';
import { getBackendConfig } from '../api/bot/config';
import { Expose, ExposeError, type ExposeCallContext, type ExposeValueSchema } from 'alemonjs';
import { authorizedEvent, currentPlayer } from './access';
import { object, number, text } from './schema';

// Multiple projections of one private planning message must agree on the same overview.
// Never reuse an observation for another message or a background evaluation.
const overviews = new WeakMap<object, { scope: string; data: unknown }>();

// Only explicitly selected fields from validated player responses may enter a planning turn.
function projection<T>(action: string, description: string, outputSchema: ExposeValueSchema, select: (data: T) => unknown) {
  return Expose.action<Record<string, never>, unknown>({
    description,
    effect: 'read',
    inputSchema: object({}),
    outputSchema,
    async handler(_, context: ExposeCallContext) {
      const event = authorizedEvent(context);

      if (!event.IsPrivate) {
        throw new ExposeError('FORBIDDEN', '只允许本人私聊调查');
      }
      const shared = action === 'get_realm' && event.MessageId;
      const scope = shared ? JSON.stringify([context.callerApp, context.provider, event.BotId, event.UserId, event.MessageId, getBackendConfig().scope]) : '';
      const previous = shared ? overviews.get(event) : undefined;

      context.signal.throwIfAborted();
      if (previous?.scope === scope) {
        return select(previous.data as T);
      }
      const result = await Expose.create().call('xiuxian.player.v1', context.provider, action, {}, { signal: context.signal, timeoutMs: 3200 });

      if (!result.ok) {
        throw new ExposeError('HANDLER_FAILED', '本轮未取得资料');
      }

      context.signal.throwIfAborted();
      if (shared) {
        overviews.set(event, { scope, data: result.data });
      }

      return select(result.data as T);
    }
  });
}
export const inquiry = {
  name: 'agent.inquiry.v1',
  version: '1.0.0',
  description: '本人私聊的修炼规划资料',
  actions: {
    field_status: projection<CaveView>(
      'get_cave',
      '洞府成熟灵田采收状态',
      object(
        {
          灵田: text,
          observationTopic: { type: 'string', enum: ['本批成熟灵田'] },
          previewRevision: text,
          previewAction: { type: 'string', enum: ['harvest-mature'] },
          previewOrder: { type: 'string', enum: ['洞府 24小时'] }
        },
        ['previewAction', 'previewOrder', 'previewRevision', 'observationTopic']
      ),
      cave => {
        const cycles = harvestCycles(cave);
        const summary = { 灵田: '已种植 ' + cave.plantedCount + ' 块，成熟 ' + cave.matureCount + ' 块' };

        const revision = harvestRevision(cycles);

        if (!revision) { return summary; }

        return {
          ...summary,
          previewAction: 'harvest-mature',
          previewOrder: '洞府 24小时',
          observationTopic: '本批成熟灵田',
          previewRevision: revision
        };
      }
    ),
    compare_options: compareLoadouts,
    compare_forecast: compareForecast,
    // Reserved for the host. No actor input and no reusable background capability.
    memory_scope: Expose.action<Record<string, never>, unknown>({
      description: '核对当前私聊的角色记忆归属，不授予执行权限',
      effect: 'read',
      inputSchema: object({}),
      outputSchema: object({ binding: text }),
      async handler(_, context) {
        const event = authorizedEvent(context);

        if (!event.IsPrivate || !event.BotId) {
          throw new ExposeError('FORBIDDEN', '仅本人私聊可核对角色归属');
        }
        const { uid, bid } = await currentPlayer(context);
        const { robotAuthToken, scope, channelMode } = getBackendConfig();

        if (!robotAuthToken || !scope) {
          throw new ExposeError('FORBIDDEN', '无法核对服区');
        }
        const binding = createHmac('sha256', robotAuthToken)
          .update(JSON.stringify(['agent.memory.v1', context.callerApp, scope, channelMode, event.BotId, bid, uid]))
          .digest('hex');

        return { binding };
      }
    }),
    preparation: projection<Realm>(
      'get_realm',
      '调查境界突破或晋升任务，拆解修为、材料缺口、资格依赖和后续关注条件',
      object({ topic: text, tasks: taskList }),
      data => ({ topic: '突破', tasks: realmTasks(data) })
    ),
    character: projection<{ realm: { name: string }; experience: number; breakthrough: { canBreak: boolean }; promotion: { canPromote: boolean } }>(
      'get_realm',
      '核对境界、当前修为、突破和晋升资格',
      object({ 境界: text, 修为: number, 突破资格: text, 晋升资格: text }),
      data => ({
        境界: data.realm.name,
        修为: data.experience,
        突破资格: data.breakthrough.canBreak ? '具备' : '未具备',
        晋升资格: data.promotion.canPromote ? '具备' : '未具备'
      })
    ),
    resources: projection<{ found: boolean; user?: { mentalValue?: number; qiValue?: number } }>(
      'get_profile',
      '核对可用灵气与神念',
      object({ 灵气: number, 神念: number }, ['灵气', '神念']),
      data => {
        if (!data.found || !data.user) {
          throw new ExposeError('HANDLER_FAILED', '未取得角色资料');
        }
        const { qiValue, mentalValue } = data.user;

        return { ...(qiValue !== undefined ? { 灵气: qiValue } : {}), ...(mentalValue !== undefined ? { 神念: mentalValue } : {}) };
      }
    ),
    daily: projection<{ daily: { signed: boolean; available: boolean } }>(
      'get_checkin_status',
      '核对今日签到路线是否可选，耗时与收益未知',
      object({ 每日签到: text }),
      ({ daily }) => ({ 每日签到: daily.signed ? '今日已签' : daily.available ? '当前可签到' : '当前不可签到' })
    ),
    meditation: projection<{ active: boolean }>('get_meditation_active', '核对闭关活跃标记，不推断收益', object({ 闭关标记: text }), data => ({
      闭关标记: data.active ? '活跃' : '未活跃'
    }))
  }
};
