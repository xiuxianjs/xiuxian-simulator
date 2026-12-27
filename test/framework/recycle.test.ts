import router from '../../src/router';
import assert from 'node:assert/strict';
import { after, before, mock, test } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import recycle from '../../src/response/recycle/res';
import { recycleCommand } from '../../src/response/recycle/contract';
import { businessEnvelope, gameFixture } from './fixture';

before(() => mock.timers.enable({ apis: ['setTimeout'] }));
after(async () => {
  mock.timers.reset();
  await shutdownLogger();
});

const reference = 'r1_1_rc_mj04mrb7_0123456789abcdef01234567';
const item = {
  id: 123,
  name: '灵蛇链',
  grade: '法器',
  wash: 2,
  upgraded: true,
  paid: 480,
  count: 3,
  amount: 432,
  lines: [{ body: false, date: '2026-12-19', days: 0, rate: 9000, unit: 160, count: 3, amount: 432 }]
};
test('回收选择、列表、报价、明细、确认及取消按钮往返', async t => {
  const { app, requests } = await gameFixture(t, r => {
    const args = r.body.arguments as { action: string; page: number };
    const mode = args.action;
    return businessEnvelope(
      r.bid,
      mode === 'list'
        ? { mode, page: 1, total: 1, pages: 1, items: [item] }
        : { mode: mode === 'confirm' ? 'done' : mode === 'cancel' ? 'cancelled' : mode, item, reference, balance: 1234 }
    );
  });
  const run = async (text: string) => {
    const result = await app.runHandler(recycle, app.events.groupMessage({ text, platform: 'qq-bot' }));
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1, text);
    const v = inspectMessage(result.messages[0].nodes);
    for (const cmd of v.commands) assert.ok([...cmd].length <= 80);
    return v;
  };
  const click = async (v: Awaited<ReturnType<typeof run>>, prefix: string) => {
    const cmd = v.commands.find(c => c.startsWith(prefix));
    assert.ok(cmd, JSON.stringify(v.commands));
    return run(cmd);
  };
  const home = await run('/回收');
  const list = await click(home, '/回收 本命物');
  assert.match(list.text, /432/);
  const quote = await click(list, '/回收 本命物 123');
  assert.match(quote.text, /5分钟/);
  const detail = await click(quote, '/回收明细 ');
  assert.match(detail.text, /2026-12-19/);
  const done = await click(detail, '/确认回收 ');
  assert.match(done.text, /回收成功/);
  assert.match(done.text, /1,234/);
  assert.equal((requests.at(-1)?.body.arguments as { reference: string }).reference, reference);
  const cancel = await click(quote, '/取消回收 ');
  assert.match(cancel.text, /已取消/);
  assert.ok(requests.every(r => r.path.endsWith('recycle.command')));
});
test('编号、引用预算与相邻指令边界', () => {
  assert.equal(recycleCommand('/回收红包 3'), undefined);
  assert.equal(recycleCommand('/回收 本命物 9007199254740991')?.id, Number.MAX_SAFE_INTEGER);
  assert.equal(recycleCommand('/回收 本命物 9007199254740992')?.action, 'usage');
  assert.equal(recycleCommand('/确认回收 ' + reference.slice(0, -1))?.action, 'usage');
  assert.equal(recycleCommand('/回收 本命物 p2')?.page, 2);
  const ref = 'r1_' + 'z'.repeat(13) + '_rc_' + 'z'.repeat(13) + '_' + 'a'.repeat(24);
  const cmd = '/回收明细 ' + ref + ' p9999';
  tlog(cmd);
  const exact = cmd.replace(' ', ' '.repeat(81 - [...cmd].length));
  assert.equal([...exact].length, 80);
  assert.equal(recycleCommand(exact)?.action, 'detail');
  assert.equal(recycleCommand(exact.replace(' ', '  '))?.action, 'usage');
});
function tlog(cmd: string) {
  console.info('最长明细按钮', [...cmd].length, Buffer.byteLength(cmd));
}

test('没有可回收物品、过期、报价变化及分页', async t => {
  const { app } = await gameFixture(t, r => {
    const args = r.body.arguments as { action: string; page?: number; id?: number };
    if (args.action === 'list')
      return businessEnvelope(
        r.bid,
        args.page === 2 ? { mode: 'list', page: 2, total: 4, pages: 2, items: [item] } : { mode: 'list', page: 1, total: 0, pages: 1 }
      );
    if (args.action === 'rules') return businessEnvelope(r.bid, { mode: 'rules' });
    return businessEnvelope(r.bid, { mode: args.id === 12 ? 'blocked' : 'expired', reason: args.id === 12 ? '已锁定' : '报价已过期' });
  });
  for (const [text, expected] of [
    ['/回收 本命物', '暂无可回收'],
    ['/回收 本命物 p2', '灵蛇链'],
    ['/回收说明', '90%'],
    ['/回收 本命物 12', '已锁定'],
    ['/确认回收 ' + reference, '报价已过期']
  ]) {
    const result = await app.runHandler(recycle, app.events.privateMessage({ text, platform: 'qq-bot' }));
    assert.deepEqual(result.errors, []);
    const view = inspectMessage(result.messages[0].nodes);
    assert.ok(view.text.includes(expected), view.text);
    if (text === '/回收说明') assert.match(view.text, /已绑定.*已上架.*交易中.*已隐藏.*托管中.*洗涤待确认/);
    if (text.endsWith('p2')) assert.ok(view.commands.includes('/回收 本命物 p1'), view.commands.join(','));
    assert.ok(view.commands.every(c => !c.startsWith('/确认回收 ')));
  }
});

test('群聊与私聊路由按类型分发，回收红包独立', async t => {
  const { app, requests } = await gameFixture(t, r => businessEnvelope(r.bid, { mode: 'list', page: 1, total: 0, pages: 1 }));
  await app.mount({ responseRouter: router });
  for (const privateChat of [true, false]) {
    const opt = { text: '/回收 本命物', platform: 'qq-bot' };
    const result = await app.dispatch(privateChat ? app.events.privateMessage(opt) : app.events.groupMessage(opt));
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    const msg = result.messages[0];
    assert.equal(result.actions[msg.actionIndex].results?.[0].code, ResultCode.Ok);
    assert.match(inspectMessage(msg.nodes).text, /暂无可回收/);
  }
  assert.equal(requests.length, 2);
  await app.dispatch(app.events.groupMessage({ text: '/回收红包 3', platform: 'qq-bot' }));
  assert.equal(requests.filter(r => r.path.endsWith('/recycle.command')).length, 2);
});

test('灵晶和混合回收分别展示实付、报价、明细及到账余额',async t=>{
 let mixed=false;
 const {app}=await gameFixture(t,r=>{
 const {action} = r.body.arguments as {action:string}
 const v={...item,paid:mixed?480:0,amount:mixed?432:0, crystalPaid:6000, crystalAmount:5400,lines:[...(mixed?item.lines:[]),{...item.lines[0],crystal:true,unit:6000,count:1,amount:5400}]}
 return businessEnvelope(r.bid,action==='list'?{mode:'list',page:1,pages:1,total:1,items:[v]}:{mode:action==='confirm'?'done':action,item:v,reference,balance:1234,crystalBalance:9400})
 })
 for(mixed of [false,true]){
 for(const text of ['/回收 本命物','/回收 本命物 123','/回收明细 '+reference,'/确认回收 '+reference]){
 const result=await app.runHandler(recycle,app.events.privateMessage({text,platform:'qq-bot'}))
 assert.deepEqual(result.errors,[])
 const view=inspectMessage(result.messages[0].nodes)
 assert.match(view.text,/5,400 灵晶/)
 if(mixed) assert.match(view.text,/432 道晶/)
 else assert.doesNotMatch(view.text,/0 道晶|当前道晶/)
 if(text.startsWith('/确认'))assert.match(view.text,/9,400/)
 if(text.startsWith('/回收明细'))assert.match(view.text,/6,000 灵晶/)
 }
 }
})

test('功法回收从分类到回执都保留功法入口', async t => {
  const book = { ...item, name: '青云诀', book: true, upgraded: false, wash: 0, count: 1, paid: 0, amount: 0,
    crystalPaid: 6000, crystalAmount: 5400, lines: [{ ...item.lines[0], body: true, crystal: true, count: 1, unit: 6000, amount: 5400 }] };
  const { app } = await gameFixture(t, r => {
    const {action,category}=r.body.arguments as {action:string;category:string};
    if(['list','quote','detail'].includes(action))assert.equal(category,'skill_book');
    return businessEnvelope(r.bid,action==='list'?{mode:action,total:1,page:1,pages:1,items:[book]}:{mode:action==='confirm'?'done':action,item:book,reference,balance:0,crystalBalance:9400});
  });
  await app.mount({responseRouter:router});
  for(const group of [true,false]){
    const run=async(text:string)=>{
      const event={text,platform:'qq-bot'};
      const result=await app.dispatch(group?app.events.groupMessage(event):app.events.privateMessage(event));
      assert.deepEqual(result.errors,[]);
      assert.equal(result.messages.length,1,text);
      return inspectMessage(result.messages[0].nodes);
    };
    const home=await run('/回收');
    assert.ok(home.commands.includes('/回收 功法'));
    const list=await run('/回收 功法');
    assert.ok(list.commands.includes('/回收 功法 123'),list.text);
    assert.ok(list.commands.includes('/回收明细 功法 123'));
    const quote=await run('/回收 功法 123');
    assert.match(quote.text,/5,400 灵晶/);
    assert.doesNotMatch(quote.text,/洗涤|本命物/);
    assert.ok(quote.commands.includes('/确认回收 '+reference));
    const detail=await run('/回收明细 功法 123');
    assert.match(detail.text,/功法回收明细/);
    const done=await run('/确认回收 '+reference);
    assert.ok(done.commands.includes('/回收 功法'));
    assert.match(done.text,/9,400/);
  }
});

test('旧活动仙玉分列本体和材料，补退品保留原兑换日期', async t => {
  const line = { body: true, date: '2026-05-01', days: 236, rate: 6740, unit: 3280, jadeUnit: 328, count: 1, amount: 2210 };
  const { app } = await gameFixture(t, r => {
    const { action, id } = r.body.arguments as { action: string; id: number };
    const returned = id === 124;
    return businessEnvelope(r.bid, {
      mode: action, reference,
      item: { ...item, name: '嗜血刃', id, upgraded: !returned, returned, jadeBody: 328,
        jadeMaterials: returned ? undefined : 984, jadeDao: returned ? 3280 : 13120,
        paid: returned ? 3280 : 13120, amount: returned ? 2210 : 8842, count: returned ? 1 : 4,
        lines: returned ? [line] : [line, { ...line, body: false, count: 3, amount: 6632 }] }
    });
  });
  for (const id of [123, 124]) {
    const result = await app.runHandler(recycle, app.events.groupMessage({ text: '/回收明细 本命物 ' + id, platform: 'qq-bot' }));
    assert.deepEqual(result.errors, []);
    const view = inspectMessage(result.messages[0].nodes);
    assert.match(view.text, /328 仙玉/);
    assert.match(view.text, /2026-05-01/);
    assert.doesNotMatch(view.text, /实付单价/);
    assert.match(view.text, id === 123 ? /984 仙玉/ : /升品补退/);
    assert.match(view.text, id === 123 ? /8,842 道晶/ : /2,210 道晶/);
    assert.ok(view.commands.includes('/确认回收 ' + reference));
  }
});

test('装备回收从分类到回执都保留装备入口', async t => {
  const gear = { ...item, name: '青云剑 +15', category: 'equipment', ore: 90, refineMaterial: 8, stone: 722, upgraded: false, wash: 0, count: 1, paid: 0, amount: 0,
    crystalPaid: 6000, crystalAmount: 5400, lines: [{ ...item.lines[0], body: true, crystal: true, count: 1, unit: 6000, amount: 5400 }] };
  const { app } = await gameFixture(t, r => {
    const {action,category}=r.body.arguments as {action:string;category:string};
    if(['list','quote','detail'].includes(action))assert.equal(category,'equipment');
    return businessEnvelope(r.bid,action==='list'?{mode:action,total:1,page:1,pages:1,items:[gear]}:{mode:action==='confirm'?'done':action,item:gear,reference,balance:0,crystalBalance:9400});
  });
  await app.mount({responseRouter:router});
  for(const group of [true,false]){
    const run=async(text:string)=>{
      const event={text,platform:'qq-bot'};
      const result=await app.dispatch(group?app.events.groupMessage(event):app.events.privateMessage(event));
      assert.deepEqual(result.errors,[]);
      assert.equal(result.messages.length,1,text);
      return inspectMessage(result.messages[0].nodes);
    };
    const home=await run('/回收');
    assert.ok(home.commands.includes('/回收 装备'));
    const list=await run('/回收 装备');
    assert.ok(list.commands.includes('/回收 装备 123'),list.text);
    assert.ok(list.commands.includes('/回收明细 装备 123'));
    const quote=await run('/回收 装备 123');
    assert.match(quote.text,/5,400 灵晶/);
    assert.match(quote.text,/矿石精华：90/);
    assert.match(quote.text,/精炼石：8/);
    assert.match(quote.text,/灵石：722/);
    assert.doesNotMatch(quote.text,/养成资源不返还/);
    assert.doesNotMatch(quote.text,/洗涤|本命物/);
    assert.ok(quote.commands.includes('/确认回收 '+reference));
    const detail=await run('/回收明细 装备 123');
    assert.match(detail.text,/装备回收明细/);
    const done=await run('/确认回收 '+reference);
    assert.ok(done.commands.includes('/回收 装备'));
    assert.match(done.text,/9,400/);
  }
});
