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
    [{ target: 't', op: 'prefix', value: 'Big ' }, /o: op prefix is not supported yet/],
    [{ target: 't', value: 1, condition: 'cmp:ab' }, /o: conditions are not supported yet/],
    [{ target: 't', compute: 'cmp:ab' }, /unknown module: cmp:ab/],
  ]) {
    assert.throws(() => new DAG().load({ ...base, effects: [effect] }, new Registry()), re);
  }
  assert.throws(() => new DAG().load({ ...base, effects: [{ target: 't', compute: 'cmp:ab' }] }), /o: compute needs a registry/);
});

test('a compute modifier without a module id lists what it read, and no module', () => {
  const dag = new DAG();
  dag.addNode('a', { base: 2 });
  dag.addNode('t');
  dag.addModifier({ source: 's', target: 't', compute: ({ graph }) => graph.resolve('a') });
  assert.deepEqual(dag.explain('t').modifiers, [{ source: 's', bonus_type: 'untyped', value: 2, reads: ['a'], kept: true }]);
});

test('compute modifiers that differ only by module list the same way whatever order they were added', () => {
  const order = (ids) => {
    const dag = new DAG();
    dag.addNode('t');
    for (const id of ids) dag.addModifier({ source: 's', target: 't', compute: () => 1, module: id });
    return dag.explain('t').modifiers.map((m) => m.module);
  };
  assert.deepEqual(order(['cmp:b', 'cmp:a']), ['cmp:a', 'cmp:b']);
  assert.deepEqual(order(['cmp:a', 'cmp:b']), ['cmp:a', 'cmp:b']);
});

test('load() refuses a stacking rule that conflicts with one already registered; the same rule again is fine', () => {
  const dag = new DAG();
  dag.load({ id: 'a', name: 'a', type: 'rule', stacking: { item: 'highest' } });
  dag.load({ id: 'b', name: 'b', type: 'rule', stacking: { item: 'highest' } });
  assert.throws(() => dag.load({ id: 'c', name: 'c', type: 'rule', stacking: { item: 'sum' } }), /c: stacking rule for item conflicts/);
  dag.addNode('t');
  dag.addModifier({ source: 'x', target: 't', value: 1, bonus_type: 'item' });
  dag.addModifier({ source: 'y', target: 't', value: 2, bonus_type: 'item' });
  assert.equal(dag.resolve('t'), 2);
  for (const rule of [{ bonus: 'highest', penalty: 'sum' }, { bonus: 'sum', penalty: 'lowest' }]) {
    assert.throws(() => dag.load({ id: 'd', name: 'd', type: 'rule', stacking: { item: rule } }), /d: stacking rule for item conflicts/, JSON.stringify(rule));
  }
});

test('load() refuses a node another object already defined', () => {
  const dag = new DAG();
  dag.load({ id: 'a', name: 'a', type: 't', nodes: { x: { base: 1 } } });
  assert.throws(() => dag.load({ id: 'b', name: 'b', type: 't', nodes: { x: { base: 2 } } }), /b: node x already exists/);
  assert.equal(dag.resolve('x'), 1);
});

test('load() is all or nothing: a bad effect leaves no nodes, modifiers or rules behind', () => {
  const dag = new DAG();
  dag.addNode('t', { base: 1 });
  assert.throws(() => dag.load({
    id: 'o', name: 'o', type: 't', stacking: { status: 'highest' },
    nodes: { y: { base: 5 } },
    effects: [{ target: 't', value: 1, bonus_type: 'status' }, { target: 't', value: 1, bonus_type: 'status' }, { target: 't', op: 'mul', value: 2 }],
  }), /op mul is not supported yet/);
  assert.equal(dag.hasNode('y'), false);
  assert.deepEqual(dag.explain('t').modifiers, []);
  dag.addModifier({ source: 'a', target: 't', value: 1, bonus_type: 'status' });
  dag.addModifier({ source: 'b', target: 't', value: 1, bonus_type: 'status' });
  assert.equal(dag.resolve('t'), 3, 'status should still sum: the rule was rolled back');
});

test('a failed load keeps the nodes that were there before it, and the next resolve sees the rolled-back modifiers', () => {
  const dag = new DAG();
  dag.addNode('t', { base: 1 });
  dag.addModifier({ source: 'a', target: 't', value: 2 });
  assert.equal(dag.resolve('t'), 3);
  assert.throws(() => dag.load({ id: 'o', nodes: { u: { base: 0 }, t: { base: 9 } }, effects: [{ target: 't', value: 5 }] }), /node t already exists/);
  assert.equal(dag.hasNode('t'), true);
  assert.equal(dag.hasNode('u'), false);
  assert.equal(dag.resolve('t'), 3);
});
