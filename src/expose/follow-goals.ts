import { Expose, getCurrentEvent } from 'alemonjs';
import { beginObservation, previewDelegation, beginPlan, planOptions, begin, currentBinding, evaluate, execute, reconcileHarvest, trusted, waitForState } from '../agent-play/follow';
import { object, text, boolean, integer, list } from './schema';
import { taskList } from './goal-schema';

const plan = object(
  {
    benchmark: object({ series: text, start: integer, end: integer, expected: integer, actual: integer, check: text }, ['actual', 'check']),
    resources: object({ scope: text, items: list(text), wallet: text, price: integer, balance: integer }, ['wallet', 'price', 'balance']),
    obstacle: object({ code: text, evidence: text }),
    alternatives: list(object({ item: text, ready: boolean, evidence: text, next: text })),
    nativeCovered: boolean,
    findings: list(text),
    validUntil: integer,
    contested: boolean,
    wake: text,
    trace: object({ token: text, note: text }),
    tasks: taskList,
    cursor: text,
    summary: text,
    next: text,
    done: boolean,
    operation: text,
    opportunity: text,
    preview: object({ label: text, command: text })
  },
  ['benchmark', 'obstacle', 'alternatives', 'preview', 'tasks', 'resources', 'wake', 'trace', 'findings', 'validUntil', 'contested', 'nativeCovered']
);

const help = [
  '/目标跟进 观察 突破（只观察，不主动发消息）',
  '/目标跟进 开启 突破（进展提醒）',
  '/目标跟进 开启 闭关诊断（修为预估、金手指到期、真气上限）',
  '/目标跟进 开启 活动到期（提前一小时内）',
  '以上两项可将开启改为观察，只记记录。',
  '/目标跟进 观察 打坐复盘 7天（或将打坐换成秘境#1，次日开始，仅记录）',
  '/目标跟进 开启 洞府',
  '/目标跟进 开启 采购 材料 灵草 不超过 5000',
  '采购按完整名称匹配，支持材料或功法。只读跟进 30 天，不自动购买或突破。',
  '/目标跟进 托管 洞府 24小时',
  '托管会自动采收本人全部成熟地块，预算为零，不播种、不加速、不消费。',
  '请核对预览后再购买。'
].join('\n');

export const followGoals = {
  name: 'agent.goal.v1',
  version: '1.0.0',
  description: help,
  actions: {
    begin_observation: Expose.action<{revision:string}, unknown>({
      description: '本人逐项确认后只观察原批次，不能执行采收。',
      effect: 'write',
      inputSchema: object({ revision: text }),
      outputSchema: object({ authorization: text, binding: text, title: text, slot: text, automatic: boolean, expires: integer, plan }),
      authorize: (_, ctx) => trusted(ctx) && !!getCurrentEvent()?.IsPrivate,
      handler: beginObservation
    }),
    preview_delegation: Expose.action<Record<string, never>, unknown>({
      description: '按本人原始私聊指令核对委托范围与时限，不签发授权。',
      effect: 'read',
      inputSchema: object({}),
      outputSchema: object({ binding: text, title: text, action: text, budget: integer, durationMinutes: integer }),
      authorize: (_, context) => trusted(context) && !!getCurrentEvent()?.IsPrivate,
      handler: (_, context) => previewDelegation(context)
    }),
    current_binding: Expose.action<Record<string, never>, unknown>({
      description: '核对本人私聊的当前跟进范围，不授予后台权限。',
      effect: 'read',
      inputSchema: object({}),
      outputSchema: object({ binding: text }),
      authorize: (_, context) => trusted(context) && !!getCurrentEvent()?.IsPrivate,
      handler: (_, context) => currentBinding(context)
    }),
    plan_options: Expose.action<Record<string, never>, unknown>({
      description: '仅从本次私聊中提取可附带观察的范围，不创建任务。',
      effect: 'read',
      inputSchema: object({}),
      outputSchema: object({ topics: list(text) }),
      authorize: (_, context) => trusted(context) && !!getCurrentEvent()?.IsPrivate,
      handler: (_, context) => planOptions(context)
    }),
    begin_plan: Expose.action<Record<string, never>, unknown>({
      description: '按本人私聊逐项列明的期限和范围签发只读观察授权。',
      effect: 'write',
      inputSchema: object({}),
      outputSchema: object({
        grants: list(
          object({
            authorization: text,
            binding: text,
            title: text,
            slot: text,
            automatic: boolean,
            expires: integer,
            plan
          })
        )
      }),
      authorize: (_, context) => trusted(context) && !!getCurrentEvent()?.IsPrivate,
      handler: (_, context) => beginPlan(context)
    }),
    begin: Expose.action<Record<string, never>, unknown>({
      description: '按原始私聊命令创建限定跟进授权。',
      effect: 'write',
      inputSchema: object({}),
      outputSchema: object(
        {
          authorization: text,
          binding: text,
          title: text,
          slot: text,
          automatic: boolean,
          expires: integer,
          plan,
          delegation: object({ action: text, budget: integer, scope: text })
        },
        ['delegation']
      ),
      authorize: (_, context) => trusted(context) && !!getCurrentEvent()?.IsPrivate,
      handler: (_, context) => begin(context)
    }),
    wait_for_state: Expose.action<{ authorization: string; after: string }, unknown>({
      description: '等待已授权目标的版本变化，仅用于唤醒后重新核对。',
      effect: 'read',
      inputSchema: object({ authorization: text, after: text }),
      outputSchema: object({ changed: boolean }),
      authorize: (_, context) => trusted(context) && !getCurrentEvent(),
      handler: waitForState
    }),
    evaluate: Expose.action<{ authorization: string; cursor: string }, unknown>({
      description: '重新核对身份与目标状态，未变化时省略计划。',
      effect: 'read',
      inputSchema: object({ authorization: text, cursor: text }),
      outputSchema: object({ plan, revoked: boolean }, ['plan', 'revoked']),
      authorize: (_, context) => trusted(context) && !getCurrentEvent(),
      handler: evaluate
    }),
    settlement: Expose.action<{ scope: string; operation: string }, unknown>({
      description: '本人只读核对采收结算，不执行游戏操作。',
      effect: 'read',
      inputSchema: object({ scope: text, operation: text }),
      outputSchema: object({ operation: text, outcome: text, text, spent: integer }, ['spent']),
      authorize: (_, context) => trusted(context) && !!getCurrentEvent()?.IsPrivate,
      handler: reconcileHarvest
    }),
    execute: Expose.action<{ authorization: string; operation: string; action: string; budget: number }, unknown>({
      description: '核对原授权和本轮成熟地块后执行采收。',
      effect: 'write',
      inputSchema: object({ authorization: text, operation: text, action: text, budget: integer }),
      outputSchema: object({ operation: text, outcome: text, text, spent: integer }, ['spent']),
      authorize: (_, context) => trusted(context) && !getCurrentEvent(),
      handler: execute
    })
  }
};
