// The transparency promise: removing a modifier changes resolve() only if explain() showed it kept.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAG } from '../src/index.js';

const MODIFIERS = [
  { source: 'plate', target: 'ac', value: 6, bonus_type: 'item' },
  { source: 'ring', target: 'ac', value: 1, bonus_type: 'item' },
  { source: 'shield', target: 'ac', value: 2, bonus_type: 'circumstance' },
  { source: 'cover', target: 'ac', value: 2, bonus_type: 'circumstance' },
  { source: 'dex', target: 'ac', from: 'dex', bonus_type: 'ability' },
  { source: 'fear', target: 'ac', value: -2, bonus_type: 'status' },
  { source: 'sick', target: 'ac', value: -1, bonus_type: 'status' },
  { source: 'gm', target: 'ac', value: 1 },
];

function build(mods) {
  const dag = new DAG();
  dag.addNode('dex', { base: 3 });
  dag.addNode('ac', { base: 10 });
  dag.registerStackingRule('item', 'highest');
  dag.registerStackingRule('circumstance', 'highest');
  dag.registerStackingRule('status', 'highest');
  mods.forEach((m) => dag.addModifier(m));
  return dag;
}

test('resolved equals base plus kept modifiers, and suppressed ones carry a reason', () => {
  const e = build(MODIFIERS).explain('ac');
  assert.equal(e.resolved, e.modifiers.reduce((s, m) => (m.kept ? s + m.value : s), e.base));
  for (const m of e.modifiers.filter((m) => !m.kept)) assert.ok(m.reason, `${m.source} suppressed without reason`);
});

test('removing a modifier changes resolve() only if explain() listed it as kept', () => {
  const full = build(MODIFIERS);
  const before = full.resolve('ac');
  const kept = new Set(full.explain('ac').modifiers.filter((m) => m.kept && m.value !== 0).map((m) => m.source));
  for (const m of MODIFIERS) {
    const changed = build(MODIFIERS.filter((x) => x !== m)).resolve('ac') !== before;
    if (changed) assert.ok(kept.has(m.source), `${m.source} changed resolve() but explain() didn't show it kept`);
  }
});
