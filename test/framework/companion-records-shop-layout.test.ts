import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { ResultCode, shutdownLogger } from 'alemonjs';
import { inspectMessage } from 'alemonjs/testing';
import { createGameRouter } from '../../src/router';
import { businessEnvelope, gameFixture, globalNavigationCommands } from './fixture';

after(() => shutdownLogger());
const sent = {
  id: 1,
  senderUid: 1,
  receiverUid: 12,
  senderName: '道友',
  receiverName: '青禾',
  giftName: '同心结',
  quantity: 1,
  relationText: '道侣',
  premium: true,
  intimacyGained: 15,
  tongxinGained: 5,
  createdAt: '2026-12-21T03:15:00Z'
};
const received = {
  ...sent,
  id: 2,
  senderUid: 12,
  receiverUid: 1,
  senderName: '青禾',
  receiverName: '道友',
  giftName: '灵溪玉佩',
  quantity: 2,
  intimacyGained: 3,
  tongxinGained: 0,
  premium: false
};
const records = { list: [sent, received], page: 1, totalPages: 2, total: 6 };
const empty = { list: [], page: 1, totalPages: 1, total: 0 };
const preview = { mode:'quote',reference:'r1_1_s_abc_0123456789abcdef01234567',preview:{shopCode:'DAOLV',productId:501,name:'同心礼',paid:'6 TONGXIN',granted:4,buyCount:2}};
const receipt = { mode: 'result', name: '同心礼', paid: '6 TONGXIN', granted: 4, buyCount: 2 };
const feedback = (text: string, buttons: { label: string; command: string }[] = []) => ({ title: '', heading: '', text, buttons, advice: [] });
const confirm = '/道侣商店兑换 确认 '+preview.reference;
test('赠礼记录和兑换真实路由展示对象、收益、确认、失败和待核对', async t => {
  let data: unknown;
  let reply: ReturnType<typeof feedback> | undefined;
  const { app, requests } = await gameFixture(t, req => businessEnvelope(req.bid, data, reply ? [reply] : []));
  await app.mount({ responseRouter: app.run(createGameRouter).router });
  const cases = [
    {
      cmd: '/赠礼记录',
      data: records,
      texts: [
        '青禾 #12 · 收礼人',
        '青禾 #12 · 赠礼人',
        '2026-12-21 11:15:00',
        '已送出 · 道侣 · 珍礼',
        '同心结 ×1',
        '灵契：+15',
        '赠礼方同心值：+5',
        '灵溪玉佩 ×2',
        '赠礼方同心值：+0'
      ],
      actions: ['/赠礼记录', '/赠礼记录 送出', '/赠礼记录 收到', '/赠礼记录 2', '/我的好友']
    },
    {
      cmd: '/赠礼记录 收到 2',
      data: { ...records, list: [received], page: 2 },
      texts: ['赠礼记录（收到）', '已收到'],
      actions: ['/赠礼记录 收到 1', '/赠礼记录 收到 2']
    },
    { cmd: '/赠礼记录 送出', data: empty, texts: ['暂无赠礼记录'], actions: ['/赠礼记录 送出 1', '/赠送'] },
    { cmd: '/赠礼记录', reply: feedback('查看赠礼记录失败，请稍后再试'), texts: ['记录加载失败'], actions: ['/赠礼记录 1'] },
    { cmd: '/赠礼记录', data: {}, texts: ['记录加载失败'], actions: ['/赠礼记录 1'] },
    {
      cmd: '/赠礼记录',
      reply: feedback('需达到炼气三层后开放道侣', [{ label: '查看境界', command: '/我的境界' }]),
      texts: ['赠礼记录尚未开放'],
      actions: ['/我的境界']
    },
    { cmd: '/赠礼记录', data: { ...records, list: [{ ...sent, receiverName: null }] }, texts: ['道友 #12 · 收礼人'], actions: [] },
    {
      cmd: '/道侣商店兑换',
      reply: feedback('使用方法：/道侣商店兑换 商品编号 数量\n示例：/道侣商店兑换 501'),
      texts: ['选择兑换商品'],
      actions: ['/商店 道侣']
    },
    {
      cmd: '/道侣商店兑换 501 2',
      data: preview,
      texts: ['同心礼 #501', '待确认兑换', '兑换份数：2', '合计：6 同心值', '获得：同心礼 ×4', '报价变化需重新预览'],
      actions: [confirm, '/商店 道侣']
    },
    { cmd: confirm, data: {reference:preview.reference,result:receipt}, texts: ['兑换成功', '兑换份数：2', '消耗：6 同心值', '获得：同心礼 ×4'], actions: ['/储物袋', '/商店 道侣'] },
    { cmd: confirm, reply: feedback('同心值不足'), texts: ['兑换未完成', '同心值不足'], actions: ['/商店 道侣', '/道侣任务'] },
    { cmd: confirm, reply: feedback('已超过商品限购数量'), texts: ['兑换未完成', '已超过商品限购数量'], actions: ['/商店 道侣'] },
    { cmd: confirm, reply: feedback('当前没有道侣'), texts: ['兑换未完成', '当前没有道侣'], actions: [] },
    { cmd: confirm, reply: feedback('游戏服务暂时不可用，请稍后重试。'), texts: ['结果待核对'], actions: ['/储物袋', '/商店 道侣'] },
    { cmd: confirm, data: {}, texts: ['结果待核对'], actions: ['/储物袋'] },
    { cmd: '/道侣商店兑换 501 2 确认', data: preview, texts: ['待确认兑换'], actions: [confirm] },
    { cmd: '/道侣商店兑换 501 2', data: { ...preview, preview:{...preview.preview,buyCount:3} }, texts: ['兑换预览加载失败'], actions: ['/商店 道侣'] }
  ];
  for (const item of cases)
    for (const priv of [true, false]) {
      data = item.data;
      reply = item.reply;
      const result = await app.dispatch(
        priv ? app.events.privateMessage({ text: item.cmd, platform: 'qq-bot' }) : app.events.groupMessage({ text: item.cmd, platform: 'qq-bot' })
      );
      assert.deepEqual(result.errors, []);
      if(item.cmd===confirm){
        assert.ok(requests.at(-1)?.path.endsWith('/shops.purchase'));
        assert.deepEqual(requests.at(-1)?.body.arguments,{mode:'reference',reference:preview.reference});
      }
      assert.equal(result.messages.length, 1, item.cmd);
      const output = result.messages[0];
      assert.equal(result.actions[output.actionIndex].results?.[0].code, ResultCode.Ok);
      const view = inspectMessage(output.nodes);
      for (const str of item.texts) assert.ok(view.text.includes(str), view.text);
      for (const action of item.actions) assert.ok(view.commands.includes(action), view.text);
      assert.ok(view.commands.includes('/我的道侣'));
      assert.deepEqual(view.commands.slice(-5), globalNavigationCommands);
      assert.ok(view.commands.every(command => [...command].length <= 80));
      assert.equal(
        view.commands.includes(confirm),
        item.actions.some(action => action === confirm)
      );
    }
  assert.equal(requests.length, cases.length * 2);
});
