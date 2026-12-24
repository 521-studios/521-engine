import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAG } from '../src/dag.js';

test('a node with no modifiers resolves to its base', () => {
  const dag = new DAG();
  dag.addNode('ac', { base: 16 });
  assert.equal(dag.resolve('ac'), 16);
});

test('a modifier changes the resolved value', () => {
  const dag = new DAG();
  dag.addNode('ac', { base: 16 });
  dag.addModifier({ source: 'gm', target: 'ac', value: 2 });
  assert.equal(dag.resolve('ac'), 18);
});

test('a modifier can read another node, which resolves first', () => {
  const dag = new DAG();
  dag.addNode('dex_mod', { base: 3 });
  dag.addNode('ac', { base: 10 });
  dag.addModifier({ source: 'rules', target: 'ac', from: 'dex_mod', bonus_type: 'ability' });
  dag.addModifier({ source: 'gm', target: 'dex_mod', value: -1 });
  assert.equal(dag.resolve('ac'), 12);
});

test('circular dependencies throw', () => {
  const dag = new DAG();
  dag.addNode('a', { base: 0 });
  dag.addNode('b', { base: 0 });
  dag.addModifier({ source: 'x', target: 'a', from: 'b' });
  dag.addModifier({ source: 'x', target: 'b', from: 'a' });
  assert.throws(() => dag.resolve('a'), /cycle: a -> b -> a/);
});

test('resolving a missing node throws', () => {
  const dag = new DAG();
  assert.throws(() => dag.resolve('nope'), /unknown node: nope/);
});

test('a modifier reading a missing node throws', () => {
  const dag = new DAG();
  dag.addNode('ac', { base: 10 });
  dag.addModifier({ source: 'x', target: 'ac', from: 'nope' });
  assert.throws(() => dag.resolve('ac'), /unknown node: nope/);
});

test('removing a node removes the modifiers that target it', () => {
  const dag = new DAG();
  dag.addNode('ac', { base: 10 });
  dag.addModifier({ source: 'gm', target: 'ac', value: 2 });
  dag.removeNode('ac');
  dag.addNode('ac', { base: 10 });
  assert.equal(dag.resolve('ac'), 10);
});

test('removing modifiers by source restores the original value', () => {
  const dag = new DAG();
  dag.addNode('ac', { base: 10 });
  dag.addModifier({ source: 'frightened', target: 'ac', value: -2, bonus_type: 'status' });
  assert.equal(dag.resolve('ac'), 8);
  dag.removeModifiersBySource('frightened');
  assert.equal(dag.resolve('ac'), 10);
});

test('resolveAll returns every node', () => {
  const dag = new DAG();
  dag.addNode('dex_mod', { base: 3 });
  dag.addNode('ac', { base: 10 });
  dag.addModifier({ source: 'rules', target: 'ac', from: 'dex_mod' });
  assert.deepEqual(dag.resolveAll(), { dex_mod: 3, ac: 13 });
});

test('explain on a flat node shows base and resolved only', () => {
  const dag = new DAG();
  dag.addNode('ac', { base: 42 });
  assert.deepEqual(dag.explain('ac'), { node: 'ac', base: 42, modifiers: [], resolved: 42 });
});

test('explain shows each modifier with source, type, value and kept', () => {
  const dag = new DAG();
  dag.registerStackingRule('item', 'highest');
  dag.addNode('dex_mod', { base: 3 });
  dag.addNode('ac', { base: 10 });
  dag.addModifier({ source: 'rules', target: 'ac', from: 'dex_mod', bonus_type: 'ability' });
  dag.addModifier({ source: 'chain-mail', target: 'ac', value: 6, bonus_type: 'item' });
  dag.addModifier({ source: 'ring', target: 'ac', value: 1, bonus_type: 'item' });
  assert.deepEqual(dag.explain('ac'), {
    node: 'ac',
    base: 10,
    modifiers: [
      { source: 'chain-mail', bonus_type: 'item', value: 6, kept: true },
      { source: 'ring', bonus_type: 'item', value: 1, kept: false, reason: 'item bonus: chain-mail is higher' },
      { source: 'rules', bonus_type: 'ability', value: 3, from: 'dex_mod', kept: true },
    ],
    resolved: 19,
  });
});

test('hasNode reports which nodes exist', () => {
  const dag = new DAG();
  dag.addNode('ac');
  assert.equal(dag.hasNode('ac'), true);
  assert.equal(dag.hasNode('nope'), false);
});

test('addNode defaults base to 0', () => {
  const dag = new DAG();
  dag.addNode('x');
  assert.equal(dag.resolve('x'), 0);
});

test('addModifier needs exactly one of a finite number value or a from node', () => {
  const dag = new DAG();
  dag.addNode('ac');
  for (const bad of [{}, { value: '3' }, { value: NaN }, { value: 1, from: 'ac' }, { from: 3 }]) {
    assert.throws(() => dag.addModifier({ source: 's', target: 'ac', ...bad }), /modifier s on ac needs/);
  }
});

test('resolving a modifier whose from node was removed throws', () => {
  const dag = new DAG();
  dag.addNode('dex');
  dag.addNode('ac');
  dag.addModifier({ source: 'dex', target: 'ac', from: 'dex' });
  dag.removeNode('dex');
  assert.throws(() => dag.resolve('ac'), /unknown node: dex/);
});

test('a node reading itself is a cycle', () => {
  const dag = new DAG();
  dag.addNode('a');
  dag.addModifier({ source: 's', target: 'a', from: 'a' });
  assert.throws(() => dag.resolve('a'), /cycle: a -> a/);
});

test('resolveAll on an empty DAG is empty', () => {
  assert.deepEqual(new DAG().resolveAll(), {});
});

test('shared dependencies resolve once (deep diamond stays fast)', () => {
  const dag = new DAG();
  dag.addNode('n0', { base: 1 });
  for (let i = 1; i <= 40; i++) {
    dag.addNode(`n${i}`);
    dag.addModifier({ source: 'l', target: `n${i}`, from: `n${i - 1}` });
    dag.addModifier({ source: 'r', target: `n${i}`, from: `n${i - 1}` });
  }
  assert.equal(dag.resolve('n40'), 2 ** 40);
  assert.equal(dag.resolveAll().n40, 2 ** 40);
});

test('addNode needs a finite number base', () => {
  const dag = new DAG();
  for (const base of [NaN, Infinity, -Infinity, '3']) assert.throws(() => dag.addNode('x', { base }), /node x needs a finite number base/);
});

test('addModifier rejects infinite values and non-string sources', () => {
  const dag = new DAG();
  dag.addNode('ac');
  for (const value of [Infinity, -Infinity]) assert.throws(() => dag.addModifier({ source: 's', target: 'ac', value }), /needs/);
  assert.throws(() => dag.addModifier({ source: 1, target: 'ac', value: 1 }), /source must be a string/);
});

test('modifiers without a bonus type are listed as untyped', () => {
  const dag = new DAG();
  dag.addNode('ac');
  dag.addModifier({ source: 'gm', target: 'ac', value: 1 });
  assert.equal(dag.explain('ac').modifiers[0].bonus_type, 'untyped');
});

test('explain lists modifiers in the same order whatever order they were added, and resolved is their listed sum', () => {
  const build = (values) => {
    const dag = new DAG();
    dag.addNode('x');
    values.forEach((value) => dag.addModifier({ source: `s${value}`, target: 'x', value }));
    return dag.explain('x');
  };
  const a = build([0.3, 0.2, 0.1]);
  assert.deepEqual(a, build([0.1, 0.3, 0.2]));
  assert.equal(a.resolved, a.modifiers.reduce((s, m) => s + m.value, a.base));
});

test('data.min: penalties stop at min, never below a value that started lower, and explain() shows the clamp', () => {
  const dag = new DAG();
  dag.addNode('fast', { base: 25, data: { min: 5 } });
  dag.addNode('slow', { base: 10, data: { min: 5 } });
  dag.addNode('crawl', { base: 5, data: { min: 5 } });
  dag.addNode('still', { base: 0, data: { min: 5 } });
  dag.addNode('boosted', { base: 0, data: { min: 5 } });
  dag.addModifier({ source: 'load', target: '*', value: -10 });
  dag.addModifier({ source: 'haste', target: 'boosted', value: 10 });
  assert.deepEqual(['fast', 'slow', 'crawl', 'still', 'boosted'].map((n) => dag.resolve(n)), [15, 5, 5, 0, 5]);
  const e = dag.explain('slow');
  assert.deepEqual(e.modifiers.at(-1), { source: 'data.min', op: 'floor', value: 5, kept: true, reason: "penalties can't take it below 5" });
  assert.equal(e.resolved, e.modifiers.reduce((s, m) => (m.kept ? s + m.value : s), e.base), 'resolved is still base plus kept lines');
  assert.equal(dag.explain('fast').modifiers.some((m) => m.op === 'floor'), false, 'no line when nothing is clamped');
  // A set value is the start: set to 3 under a floor of 5, penalties still can't take it below 3.
  dag.addNode('shaped', { base: 25, data: { min: 5 } });
  dag.addModifier({ source: 'form', target: 'shaped', op: 'set', value: 3 });
  assert.equal(dag.resolve('shaped'), 3);
  assert.throws(() => dag.addNode('bad', { base: 1, data: { min: 'five' } }), /data\.min must be a finite number/);
});
