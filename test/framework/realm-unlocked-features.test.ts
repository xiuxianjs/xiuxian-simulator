import assert from 'node:assert/strict';
import { after, before, mock, test } from 'node:test';
import { ResultCode, shutdownLogger, type DataMarkdownButton, type ExposeValueSchema } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import breakthrough from '../../src/response/breakthrough/perform/res';
import promotion from '../../src/response/promotion/perform/res';
import { parseRealmBreakthrough } from '../../src/api/bot/realm-breakthrough';
import { parseBackendRealmPromotion } from '../../src/api/bot/realm-promotion';
import { cultivationActions } from '../../src/expose/cultivation-actions';
import { tribulationActions } from '../../src/expose/tribulation-actions';
import { project } from '../../src/expose/schema';
import { businessEnvelope, gameFixture } from './fixture';

before(() => mock.timers.enable({ apis: ['setTimeout'] }));
after(async () => {
  mock.timers.reset();
  await shutdownLogger();
});

const realm = {
  name: '炼气二层',
  level: 2,
  spiritualPower: 2,
  speed: 2,
  magicAttack: 2,
  physicalAttack: 2,
  magicDefense: 2,
  physicalDefense: 2,
  experienceLimit: 100
};

// 旧服务端只返回 Web 路由 entries；新服务端额外下发真实 QQ 指令 command。
const unlockedFeature = { id: 'tasks', name: '任务链', entries: ['/operations/tasks'], command: '/任务面板' };
const legacyFeature = { id: 'tasks', name: '任务链', entries: ['/operations/tasks'] };

function breakthroughPayload(features: Record<string, unknown>[]) {
  return {
    newRealm: realm,
    message: '突破成功',
    unlockedRecipes: [],
    isNewStage: false,
    newStageName: '',
    masterStageMessages: [],
    unlockedFeatures: features
  };
}

function promotionPayload(features: Record<string, unknown>[]) {
  return {
    mode: 'promotion',
    result: {
      success: true,
      message: '晋级成功',
      capReached: false,
      capRealmName: '',
      newRealm: { ...realm },
      tribulation: undefined,
      unlockedRecipes: [],
      masterStageMessages: [],
      unlockedFeatures: features
    },
    overview: null
  };
}

/** 递归取出真实发送树里的内联 markdown 按钮，避免按消息数组非空代替断言。 */
function markdownButtons(nodes: unknown[]): DataMarkdownButton[] {
  const buttons: DataMarkdownButton[] = [];
  const walk = (values: unknown[]): void => {
    for (const raw of values) {
      const node = raw as { type?: string; value?: unknown };

      if (node.type === 'MD.button') {
        buttons.push(raw as DataMarkdownButton);
      } else if (node.type === 'Markdown' && Array.isArray(node.value)) {
        walk(node.value);
      }
    }
  };

  walk(nodes);

  return buttons;
}

test('解析层：突破保留非空 command，旧服务端与非法值不产生该字段', () => {
  const current = parseRealmBreakthrough(breakthroughPayload([unlockedFeature]));

  assert.deepEqual(current.unlockedFeatures, [unlockedFeature]);
  const legacy = parseRealmBreakthrough(breakthroughPayload([legacyFeature]));

  assert.equal(legacy.unlockedFeatures.length, 1);
  assert.equal(Object.hasOwn(legacy.unlockedFeatures[0], 'command'), false);
  const invalid = parseRealmBreakthrough(breakthroughPayload([{ id: 'guild', name: '师门', entries: [], command: '   ' }, { id: 'cave', name: '洞府', entries: [], command: 42 }]));

  assert.ok(invalid.unlockedFeatures.every(feature => !Object.hasOwn(feature, 'command')));
});

test('解析层：晋级保留非空 command，旧服务端与非法值不产生该字段', () => {
  const current = parseBackendRealmPromotion(promotionPayload([unlockedFeature]).result);

  assert.deepEqual(current.unlockedFeatures, [unlockedFeature]);
  const legacy = parseBackendRealmPromotion(promotionPayload([legacyFeature]).result);

  assert.equal(legacy.unlockedFeatures.length, 1);
  assert.equal(Object.hasOwn(legacy.unlockedFeatures[0], 'command'), false);
  const invalid = parseBackendRealmPromotion(promotionPayload([{ id: 'guild', name: '师门', entries: [], command: '' }, { id: 'cave', name: '洞府', entries: [], command: null }]).result);

  assert.ok(invalid.unlockedFeatures.every(feature => !Object.hasOwn(feature, 'command')));
});

/** 暴露契约只校验节点形状，不依赖 Go 夹具；command 必须保持可选。 */
type SchemaNode = { type?: string; properties?: Record<string, SchemaNode>; items?: SchemaNode; required?: string[]; additionalProperties?: boolean };

const schemaNode = (value: unknown) => value as SchemaNode;

/** 晋级结果按 mode 分支包装，unlockedFeatures 可能嵌在 promotion 分支里。 */
function findFeatureSchema(node: SchemaNode | undefined): SchemaNode | undefined {
  const feature = node?.properties?.unlockedFeatures?.items;

  if (feature) {
    return feature;
  }
  for (const child of [...Object.values(node?.properties ?? {}), node?.items]) {
    const found = child ? findFeatureSchema(child) : undefined;

    if (found) {
      return found;
    }
  }

  return undefined;
}

for (const [label, outputSchema] of [
  ['突破', cultivationActions.breakthrough_realm.outputSchema],
  ['晋级', tribulationActions.promote_realm.outputSchema]
] as const) {
  test(`暴露契约：${label}的 unlockedFeatures 把 command 作为可选字段原样透传`, () => {
    const feature = findFeatureSchema(schemaNode(schemaNode(outputSchema).properties?.result));

    assert.ok(feature, `${label}暴露契约缺少 unlockedFeatures`);
    assert.deepEqual(feature.required, ['id', 'name', 'entries']);
    assert.equal(feature.properties?.command?.type, 'string');
    assert.equal(feature.additionalProperties, false);
    assert.deepEqual(project(feature as unknown as ExposeValueSchema, unlockedFeature), unlockedFeature);
    assert.deepEqual(project(feature as unknown as ExposeValueSchema, legacyFeature), legacyFeature);
  });
}

for (const privateChat of [false, true]) {
  test(`真实突破处理器把解锁入口渲染成内联按钮 private=${privateChat}`, async t => {
    const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, breakthroughPayload([unlockedFeature])));
    const event = privateChat
      ? app.events.privateMessage({ text: '/突破', platform: 'qq-bot' })
      : app.events.groupMessage({ text: '/突破', platform: 'qq-bot' });
    const result = await app.runHandler(breakthrough, event);

    assert.equal(requests.length, 1);
    assert.equal(requests[0].path, '/api/v2/robot/business/realm.breakthrough');
    assert.equal(result.messages.length, 1);
    const message = result.messages[0];

    assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
    const view = inspectMessage(message.nodes);

    assert.ok(view.text.includes('任务链'));
    assert.ok(!view.text.includes('/operations/'), '不展示服务端 Web 路由');
    const buttons = markdownButtons(message.nodes);

    assert.deepEqual(buttons.map(button => button.options?.data), ['/任务面板', '/我的境界']);
    assert.equal(buttons[0].value, '‹任务链›');
  });

  test(`旧服务端突破解锁项只渲染名字、不产生按钮也不打印路径 private=${privateChat}`, async t => {
    const { app } = await gameFixture(t, request => businessEnvelope(request.bid, breakthroughPayload([legacyFeature])));
    const event = privateChat
      ? app.events.privateMessage({ text: '/突破', platform: 'qq-bot' })
      : app.events.groupMessage({ text: '/突破', platform: 'qq-bot' });
    const result = await app.runHandler(breakthrough, event);

    assert.equal(result.messages.length, 1);
    const message = result.messages[0];
    const view = inspectMessage(message.nodes);

    assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
    assert.ok(view.text.includes('任务链'));
    assert.ok(!view.text.includes('/operations/'));
    assert.deepEqual(markdownButtons(message.nodes).map(button => button.options?.data), ['/我的境界']);
  });

  test(`真实晋级处理器把解锁入口渲染成内联按钮 private=${privateChat}`, async t => {
    const { app, requests } = await gameFixture(t, request => businessEnvelope(request.bid, promotionPayload([unlockedFeature])));
    const event = privateChat
      ? app.events.privateMessage({ text: '/晋级', platform: 'qq-bot' })
      : app.events.groupMessage({ text: '/晋级', platform: 'qq-bot' });
    const result = await app.runHandler(promotion, event);

    assert.equal(requests.length, 1);
    assert.equal(requests[0].path, '/api/v2/robot/business/realm.promotion');
    assert.equal(result.messages.length, 1);
    const message = result.messages[0];

    assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
    const view = inspectMessage(message.nodes);

    assert.ok(view.text.includes('任务链'));
    assert.ok(!view.text.includes('/operations/'));
    const buttons = markdownButtons(message.nodes);

    assert.deepEqual(buttons.map(button => button.options?.data), ['/任务面板', '/我的境界']);
    assert.equal(buttons[0].value, '‹任务链›');
  });

  test(`旧服务端晋级解锁项只渲染名字、不产生按钮也不打印路径 private=${privateChat}`, async t => {
    const { app } = await gameFixture(t, request => businessEnvelope(request.bid, promotionPayload([legacyFeature])));
    const event = privateChat
      ? app.events.privateMessage({ text: '/晋级', platform: 'qq-bot' })
      : app.events.groupMessage({ text: '/晋级', platform: 'qq-bot' });
    const result = await app.runHandler(promotion, event);

    assert.equal(result.messages.length, 1);
    const message = result.messages[0];
    const view = inspectMessage(message.nodes);

    assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
    assert.ok(view.text.includes('任务链'));
    assert.ok(!view.text.includes('/operations/'));
    assert.deepEqual(markdownButtons(message.nodes).map(button => button.options?.data), ['/我的境界']);
  });
}
