import assert from 'node:assert/strict';
import test from 'node:test';
import { parseSkillBookMaximum } from '../src/api/schemas/skill-book-maximum';
import { skillBookLearnConfirmation } from '../src/api/bot/skill-book-learn-presentation';

test('功法上限兼容旧响应，替换预览显示命中、闪避和速度加成', () => {
  const base = Object.fromEntries('physicalAttack magicAttack physicalDefense magicDefense hp physicalAttackPercent magicAttackPercent physicalDefensePercent magicDefensePercent hpPercent speed critRate critDamage'.split(' ').map(key => [key, 0]));
  const oldMaximum = parseSkillBookMaximum(base);
  const targetMaximum = parseSkillBookMaximum({ ...base, hitRate: 5.95, dodgeRate: 6.12, speedPercent: 10.2 });
  assert.ok(oldMaximum && targetMaximum);
  assert.equal(parseSkillBookMaximum({ ...base, dodgeRate: NaN }), undefined);
  const book = { skillType: '战技', grade: '上品', gradeLevel: 3, realm: '炼气', proficiency: 50 } as const;
  const text = skillBookLearnConfirmation({
    outcome: 'confirmation_required',
    oldMaximum,
    targetMaximum,
    oldSkillBook: { ...book, id: 1, name: '旧破军' },
    skillBook: { ...book, id: 2, name: '新破军' }
  });
  assert.match(text, /命中率: 0% -> 5.95%（↑）/);
  assert.match(text, /闪避率: 0% -> 6.12%（↑）/);
  assert.match(text, /速度加成: 0% -> 10.2%（↑）/);
});
