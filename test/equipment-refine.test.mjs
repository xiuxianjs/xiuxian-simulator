import test from 'node:test';
import assert from 'node:assert/strict';
import { refineCommand, decodeRefine, refineBubble } from '../src/response/equipment/refine/view.ts';
const reference = 'r1_1_er_m1_0123456789abcdef01234567';
const x = { id: 8127, name: '「绝品」星盘', quality: 99, slot: '头饰', progress: 1510, limit: 1600, maxCount: 9 };
const plan = {
  mode: 'detail',
  items: [x],
  odds: ['普通淬炼', '灵光乍现', '器韵共鸣', '天工造化'].map((name, i) => ({ name, chance: [75, 20, 4, 1][i], gain: [10, 20, 50, 100][i] })),
  price: 1000,
  cost: 0,
  count: 0,
  gain: 0,
  material: 12,
  stone: 20000,
  rolls: [0, 0, 0, 0],
  before: [0, 0, 0, 0, 8321, 0],
  after: [0, 0, 0, 0, 8405, 0]
};
const bubble = p => refineBubble(decodeRefine(p)).sections[0];
test('精炼指令与凭据隔离', () => {
  assert.deepEqual(refineCommand('/精炼装备 8127 晋升'), { mode: 'promote', id: 8127 });
  assert.deepEqual(refineCommand('/精炼装备 8127 10'), { mode: 'batch', id: 8127, count: 10 });
  assert.equal(refineCommand('/查询精炼回执 ' + reference).mode, 'receipt');
  for (const s of ['精炼装备 -2', '精炼装备 2 311', '精炼装备 1 0', '精炼概率 -1', '确认精炼装备 ' + reference.replace('_er_', '_ed_')])
    assert.equal(refineCommand(s), null);
});
test('进度和预览总价，操作不超长', () => {
  assert.match(bubble(plan).lines.join(' '), /1510\/1600.*生命 \+84/);
  const preview = bubble({ ...plan, mode: 'promote', count: 9, cost: 9000, reference });
  assert.match(preview.lines.join(' '), /9,000/);
  for (const a of preview.actions) {
    assert.ok(a.command.length <= 80);
    assert.ok(refineCommand(a.command));
  }
  assert.throws(() => decodeRefine({ ...plan, mode: 'batch', count: 1, cost: 1000 }));
  assert.throws(() => decodeRefine({ ...plan, items: [{ ...x, limit: 0 }] }));
});
test('暴击提前圆满按实际扣费并隐藏操作', () => {
  const result = bubble({
    ...plan,
    mode: 'promote',
    count: 1,
    cost: 1000,
    material: 11,
    stone: 19000,
    rolls: [0, 0, 0, 1],
    gain: 100,
    result: { ...x, name: '星盘', quality: 100, progress: 0, limit: 0, maxCount: 0, skip: '已臻圆满' }
  });
  assert.equal(result.title, '星盘');
  assert.equal(result.id, 8127);
  assert.match(result.lines.map(l => typeof l === 'string' ? l : l.bold).join(' '), /绝品 → 圆满.*天工造化 ×1.*生命 \+84.*精炼石 1 · 灵石 1,000.*最高品质/);
  assert.equal(result.actions.length, 0);
});
test('主页和概率不要求选中装备', () => {
  assert.match(bubble({ ...plan, mode: 'home', items: [] }).lines.join(' '), /未穿戴/);
  assert.match(bubble({ ...plan, mode: 'rates', items: [] }).lines.join(' '), /1% · 进度 \+100/);
});
test('服务端剩余次数限制按钮，单件概率返回原装备', () => {
  for (const [maxCount, counts] of [
    [1, [1]],
    [9, [1]],
    [10, [1, 10]],
    [49, [1, 10]],
    [50, [1, 10, 50]]
  ]) {
    const row = bubble({ ...plan, items: [{ ...x, progress: 1600 - maxCount * 10, maxCount }] });
    assert.deepEqual(
      row.actions.map(a => refineCommand(a.command).count),
      counts
    );
  }
  const source = refineBubble(plan).footer.find(a => a.label === '精炼概率');
  const req = refineCommand(source.command);
  assert.equal(refineBubble({ ...plan, mode: 'rates', items: [] }, req.id).footer[0].command, '/精炼装备 8127');
  assert.equal(refineCommand('精炼概率 0'), null);
  assert.equal(refineCommand('精炼概率 8127 1'), null);
});
test('预览有下一品收益，一次精炼不承诺晋品，晋品溢出准确', () => {
  const item = { ...x, name: '「极品」星盘', quality: 98, progress: 760, limit: 800, maxCount: 164 };
  const p = { ...plan, items: [item], mode: 'batch', count: 1, cost: 1000 };
  assert.match(bubble({ ...p, reference }).lines.join(' '), /生命 \+84.*最多精炼：1 次/);
  const result = { ...p, rolls: [0, 0, 0, 1], gain: 100, result: { ...x, progress: 60, maxCount: 154 } };
  assert.match(bubble(result).lines.join(' '), /760\/800 → 60\/1600/);
  assert.equal(refineBubble(result).title, '装备精炼 · 晋品成功');
  const regular = { ...p, rolls: [1, 0, 0, 0], gain: 10, result: { ...item, progress: 770, maxCount: 163 } };
  assert.match(bubble(regular).lines.join(' '), /760 → 770\/800/);
  assert.doesNotMatch(bubble(regular).lines.join(' '), /生命/);
});
