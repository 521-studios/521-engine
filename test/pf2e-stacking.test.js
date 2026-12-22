import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAG } from '../src/index.js';
import { PF2E_STACKING } from '../pf2e/rules.js';

function total(mods) {
  const dag = new DAG();
  dag.load(PF2E_STACKING);
  dag.addNode('t');
  mods.forEach(([value, bonus_type], i) => dag.addModifier({ source: `s${i}`, target: 't', value, bonus_type }));
  return dag.resolve('t');
}

test('status, circumstance and item: only the highest bonus of each type counts', () => {
  for (const type of ['status', 'circumstance', 'item']) assert.equal(total([[1, type], [3, type], [2, type]]), 3, type);
});

test('different types all apply', () => {
  assert.equal(total([[1, 'status'], [2, 'circumstance'], [3, 'item']]), 6);
});

test('a bonus and a penalty of the same type both apply; only the worst penalty of a type counts', () => {
  assert.equal(total([[2, 'status'], [-1, 'status'], [-3, 'status']]), -1);
});

test('untyped bonuses and penalties all stack', () => {
  assert.equal(total([[1], [2], [-1], [-2]]), 0);
});
