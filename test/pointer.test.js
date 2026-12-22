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

test('a pointer must start with / (an empty one too)', () => {
  for (const pointer of ['stat/x', '', 3]) {
    assert.throws(() => new DAG().addNode('x', { pointer }), /pointer must start with \//);
  }
});

test('identical or nested pointers are rejected whichever node comes first', () => {
  for (const [p, q] of [['/v', '/v'], ['/a', '/a/b'], ['/a/b', '/a']]) {
    const dag = new DAG();
    dag.addNode('x', { pointer: p });
    assert.throws(() => dag.addNode('y', { pointer: q }), /overlaps node x/);
  }
  const dag = new DAG();
  dag.addNode('x', { pointer: '/ab' });
  dag.addNode('y', { pointer: '/a' });
  dag.addNode('x', { base: 2, pointer: '/ab' });
});

test('applyTo follows only keys the document owns', () => {
  const dag = new DAG();
  dag.addNode('x', { base: 5, pointer: '/__proto__/toString' });
  assert.throws(() => dag.applyTo({}), /pointer not found/);
  assert.equal(typeof {}.toString, 'function');
  const leaf = new DAG();
  leaf.addNode('x', { pointer: '/a/missing' });
  assert.throws(() => leaf.applyTo({ a: {} }), /pointer not found: \/a\/missing/);
  assert.throws(() => leaf.applyTo({ a: null }), /pointer not found: \/a\/missing/);
});

test('applyTo unescapes ~1 and ~0 and indexes arrays', () => {
  const dag = new DAG();
  dag.addNode('x', { base: 1, pointer: '/a~1b/c~0d/0' });
  dag.addNode('y', { base: 2, pointer: '/a/a' });
  dag.addNode('z', { base: 3, pointer: '/~01' });
  assert.deepEqual(dag.applyTo({ 'a/b': { 'c~d': [0, 9] }, a: { a: 0 }, '~1': 0 }), { 'a/b': { 'c~d': [1, 9] }, a: { a: 2 }, '~1': 3 });
});
