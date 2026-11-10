import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAG } from '../src/dag.js';

function ac(rules, mods) {
  const dag = new DAG();
  for (const [type, rule] of Object.entries(rules)) dag.registerStackingRule(type, rule);
  dag.addNode('ac', { base: 10 });
  mods.forEach(([value, bonus_type], i) => dag.addModifier({ source: `s${i}`, target: 'ac', value, bonus_type }));
  return dag.resolve('ac');
}

test('untyped modifiers sum', () => {
  assert.equal(ac({}, [[2], [3], [-1]]), 14);
});

test('unknown bonus types fall back to sum for bonuses and penalties', () => {
  assert.equal(ac({}, [[2, 'bobs_house_rule'], [3, 'bobs_house_rule'], [-1, 'bobs_house_rule'], [-1, 'bobs_house_rule']]), 13);
});

test('"highest" keeps the largest bonus and the worst penalty of a type', () => {
  assert.equal(ac({ status: 'highest' }, [[1, 'status'], [3, 'status'], [-2, 'status'], [-1, 'status']]), 11);
});

test('different types resolve independently, then sum', () => {
  assert.equal(ac({ status: 'highest', item: 'highest' }, [[2, 'status'], [1, 'status'], [3, 'item'], [1, 'circumstance'], [1, 'circumstance']]), 17);
});

test('bonus and penalty strategies can differ per type', () => {
  // e.g. a system where same-type penalties stack but bonuses don't
  assert.equal(ac({ status: { bonus: 'highest', penalty: 'sum' } }, [[1, 'status'], [3, 'status'], [-2, 'status'], [-1, 'status']]), 10);
});

test('registering an unknown strategy throws', () => {
  assert.throws(() => new DAG().registerStackingRule('status', 'median'), /unknown stacking strategy: median/);
});

test('explain reports suppressed penalties', () => {
  const dag = new DAG();
  dag.registerStackingRule('status', 'highest');
  dag.addNode('will', { base: 8 });
  dag.addModifier({ source: 'frightened', target: 'will', value: -2, bonus_type: 'status' });
  dag.addModifier({ source: 'sickened', target: 'will', value: -1, bonus_type: 'status' });
  const { modifiers, resolved } = dag.explain('will');
  assert.equal(resolved, 6);
  assert.deepEqual(modifiers[1], {
    source: 'sickened', bonus_type: 'status', value: -1, kept: false, reason: 'status penalty: frightened is worse',
  });
});
