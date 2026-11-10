import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAG, diff } from '../src/index.js';

function creature() {
  const dag = new DAG();
  dag.registerStackingRule('status', 'highest');
  dag.addNode('dex_mod', { base: 3 });
  dag.addNode('ac', { base: 10, pointer: '/stat_block/defense/ac/value' });
  dag.addModifier({ source: 'rules', target: 'ac', from: 'dex_mod' });
  return dag;
}

test('explain carries the node pointer when set', () => {
  assert.equal(creature().explain('ac').pointer, '/stat_block/defense/ac/value');
  assert.equal('pointer' in creature().explain('dex_mod'), false);
});

test('applyTo writes resolved values at pointers without mutating the input', () => {
  const doc = { stat_block: { defense: { ac: { value: 13, note: 'kept' } } } };
  const out = creature().applyTo(doc);
  assert.deepEqual(out, doc);
  assert.notEqual(out, doc);
  const dag = creature();
  dag.addModifier({ source: 'frightened', target: 'ac', value: -2, bonus_type: 'status' });
  assert.deepEqual(dag.applyTo(doc), { stat_block: { defense: { ac: { value: 11, note: 'kept' } } } });
  assert.equal(doc.stat_block.defense.ac.value, 13);
});

test('applyTo throws when a pointer path is missing from the document', () => {
  assert.throws(() => creature().applyTo({ stat_block: {} }), /pointer not found: \/stat_block\/defense\/ac\/value/);
});

test('diff of before/after applyTo gives the per-change patch', () => {
  const doc = { stat_block: { defense: { ac: { value: 13 } } } };
  const dag = creature();
  const before = dag.applyTo(doc);
  dag.addModifier({ source: 'frightened', target: 'ac', value: -2, bonus_type: 'status' });
  assert.deepEqual(diff(before, dag.applyTo(doc)), [
    { op: 'replace', path: '/stat_block/defense/ac/value', value: 11 },
  ]);
});
