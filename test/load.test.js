import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAG, Registry } from '../src/index.js';

const product = ({ graph }) => graph.resolve('a') * graph.resolve('b');

test('a compute modifier reads other nodes; explain() names what it read', () => {
  const dag = new DAG();
  dag.addNode('a', { base: 3 });
  dag.addNode('b', { base: 4 });
  dag.addNode('total', { base: 1 });
  dag.addModifier({ source: 's', target: 'total', compute: product, module: 'cmp:ab' });
  const e = dag.explain('total');
  assert.equal(e.resolved, 13);
  assert.deepEqual(e.modifiers, [{ source: 's', bonus_type: 'untyped', value: 12, module: 'cmp:ab', reads: ['a', 'b'], kept: true }]);
  dag.addModifier({ source: 'x', target: 'a', value: 1 });
  assert.equal(dag.resolve('total'), 17);
});

test('a compute modifier is exactly one of value, from and compute, and must return a finite number', () => {
  const dag = new DAG();
  dag.addNode('t');
  assert.throws(() => dag.addModifier({ source: 's', target: 't', compute: product, value: 1 }), /needs a finite number value, a from node or a compute function/);
  assert.throws(() => dag.addModifier({ source: 's', target: 't', compute: 'cmp:ab' }), /needs a finite number value, a from node or a compute function/);
  dag.addModifier({ source: 's', target: 't', compute: () => 'x' });
  assert.throws(() => dag.resolve('t'), /compute for t from s returned x, not a finite number/);
});

test('a compute modifier that reads its own target is a cycle', () => {
  const dag = new DAG();
  dag.addNode('t');
  dag.addModifier({ source: 's', target: 't', compute: ({ graph }) => graph.resolve('t') });
  assert.throws(() => dag.resolve('t'), /cycle: t -> t/);
});

test('load() adds a game object\'s nodes and effects; effects take the object id as source', () => {
  const reg = new Registry();
  reg.addModule('cmp:ab', product);
  const dag = new DAG();
  dag.load({
    id: 'thing', name: 'Thing', type: 'creature',
    nodes: { a: { base: 2, pointer: '/a' }, b: { base: 5 }, total: { base: 0 } },
    effects: [
      { target: 'total', compute: 'cmp:ab', bonus_type: 'x' },
      { target: 'total', from: 'a' },
      { target: 'a', value: 1, bonus_type: 'y' },
    ],
  }, reg);
  const e = dag.explain('total');
  assert.equal(e.resolved, 18);
  assert.deepEqual(e.modifiers.map((m) => [m.source, m.bonus_type, m.value]), [['thing', 'x', 15], ['thing', 'untyped', 3]]);
  assert.deepEqual(dag.applyTo({ a: 0 }), { a: 3 });
});

test('load() registers an object\'s stacking rules', () => {
  const dag = new DAG();
  dag.load({ id: 'rules', name: 'Rules', type: 'rule', stacking: { status: 'highest' } });
  dag.addNode('t');
  dag.addModifier({ source: 'a', target: 't', value: 1, bonus_type: 'status' });
  dag.addModifier({ source: 'b', target: 't', value: 2, bonus_type: 'status' });
  assert.equal(dag.resolve('t'), 2);
});

test('load() refuses what it cannot do yet: other ops, conditions, unknown modules', () => {
  const base = { id: 'o', name: 'o', type: 't', nodes: { t: {} } };
  for (const [effect, re] of [
    [{ target: 't', op: 'set', value: 1 }, /o: op set is not supported yet/],
    [{ target: 't', value: 1, condition: 'cmp:ab' }, /o: conditions are not supported yet/],
    [{ target: 't', compute: 'cmp:ab' }, /unknown module: cmp:ab/],
  ]) {
    assert.throws(() => new DAG().load({ ...base, effects: [effect] }, new Registry()), re);
  }
  assert.throws(() => new DAG().load({ ...base, effects: [{ target: 't', compute: 'cmp:ab' }] }), /o: compute needs a registry/);
});
