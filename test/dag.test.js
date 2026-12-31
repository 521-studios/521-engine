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

test('against: a situational modifier never counts in resolve(); explain() lists each situation, stacked with the rest (sfc6.3)', () => {
  const dag = new DAG();
  dag.registerStackingRule('status', 'highest');
  dag.addNode('saving_throws.will', { base: 12, pointer: '/will' });
  dag.addNode('saving_throws.fortitude', { base: 10 });
  dag.addModifier({ source: 'printed', target: 'saving_throws.*', value: 1, bonus_type: 'status', against: 'magic' });
  dag.addModifier({ source: 'printed', target: 'saving_throws.will', value: 4, bonus_type: 'status', against: 'mental' });
  assert.equal(dag.resolve('saving_throws.will'), 12);
  assert.deepEqual(dag.applyTo({ will: 12 }), { will: 12 });
  const will = () => dag.explain('saving_throws.will').situational.map((x) => [x.against, x.resolved]);
  assert.deepEqual(will(), [['magic', 13], ['mental', 16]]);
  assert.deepEqual(dag.explain('saving_throws.fortitude').situational.map((x) => [x.against, x.resolved]), [['magic', 11]], 'a pattern target');
  dag.addModifier({ source: 'heroism', target: 'saving_throws.*', value: 1, bonus_type: 'status' });
  assert.equal(dag.resolve('saving_throws.will'), 13);
  assert.deepEqual(will(), [['magic', 13], ['mental', 16]], 'status bonuses don\'t stack: heroism and vs. magic count once, and the +4 vs. mental is higher');
  const magic = dag.explain('saving_throws.will').situational[0].modifiers;
  assert.deepEqual(magic.map((m) => [m.source, m.against, m.kept]), [['heroism', undefined, true], ['printed', 'magic', false]]);
  assert.equal(dag.explain('saving_throws.will').modifiers.length, 1, 'the node\'s own lines leave the situational ones out');
  dag.addModifier({ source: 'frightened', target: 'saving_throws.*', value: -1, bonus_type: 'status' });
  assert.deepEqual(will(), [['magic', 12], ['mental', 15]], 'a status penalty and a status bonus both count');
  dag.removeModifiersBySource('printed');
  assert.equal(dag.explain('saving_throws.will').situational, undefined);
  for (const bad of [{ against: '' }, { against: 3 }, { against: 'x', op: 'set' }]) {
    assert.throws(() => dag.addModifier({ source: 's', target: 'saving_throws.will', value: 1, ...bad }), /against must be a non-empty string, on an add/);
  }
  // An append takes a key since fc82.21, but not an empty one.
  assert.throws(() => dag.addModifier({ source: 's', target: 'd', op: 'append', value: { count: 1, die: 6, type: 'fire' }, against: ' ' }), /against must be a non-empty string/);
});

test('against: a node read by another reads its value, not a situation', () => {
  const dag = new DAG();
  dag.addNode('a', { base: 10 });
  dag.addNode('b', { base: 0 });
  dag.addModifier({ source: 's', target: 'a', value: 5, against: 'x' });
  dag.addModifier({ source: 't', target: 'b', from: 'a' });
  assert.equal(dag.resolve('b'), 10);
});

test('resolve() shares its results until the graph changes: a new stacking rule or a replaced node is seen at once', () => {
  const dag = new DAG();
  dag.addNode('b', { base: 1 });
  dag.addNode('a');
  dag.addModifier({ source: 'x', target: 'a', from: 'b' });
  dag.addModifier({ source: 's1', target: 'a', value: 1, bonus_type: 'status' });
  dag.addModifier({ source: 's2', target: 'a', value: 1, bonus_type: 'status' });
  assert.equal(dag.resolve('a'), 3);
  assert.deepEqual(dag.resolveAll(), { b: 1, a: 3 });
  dag.registerStackingRule('status', 'highest');
  assert.equal(dag.resolve('a'), 2);
  dag.removeNode('b');
  dag.addNode('b', { base: 5 });
  assert.equal(dag.resolve('a'), 6);
  dag.load({ id: 'o', effects: [{ target: 'b', value: 1 }] });
  assert.deepEqual(dag.resolveAll(), { b: 6, a: 7 });
});

test('on one node, a modifier with no where always applies, and one with where only when the data matches (fc82.5)', () => {
  const g = new DAG();
  g.addNode('a', { data: { kind: 'x' } });
  g.addNode('b', { data: { kind: 'y' } });
  for (const t of ['a', 'b']) {
    g.addModifier({ source: 'plain', target: t, value: 1 });
    g.addModifier({ source: 'only-x', target: t, value: 10, where: { kind: 'x' } });
    g.addModifier({ source: 'empty', target: t, value: 100, where: {} });
  }
  assert.deepEqual([g.resolve('a'), g.resolve('b')], [111, 101]);
});

test('pointer() reads a node\'s pointer without resolving; situational() matches explain() and is a copy (fc82.19)', () => {
  const dag = new DAG();
  dag.addNode('ac', { base: 10, pointer: '/ac' });
  dag.addNode('x', { base: 1 });
  dag.addModifier({ source: 's', target: 'ac', value: 2, bonus_type: 'status', against: 'fear' });
  assert.deepEqual([dag.pointer('ac'), dag.pointer('x'), dag.pointer('nope')], ['/ac', undefined, undefined]);
  assert.deepEqual(dag.situational('ac'), dag.explain('ac').situational);
  assert.equal(dag.situational('x'), undefined);
  dag.situational('ac')[0].resolved = 99;
  assert.equal(dag.situational('ac')[0].resolved, 12);
});

test('limits: a bad one fails at load, and a failed load leaves none behind', () => {
  const g = new DAG();
  g.addNode('a', { base: 1 });
  const item = { on: ['a'], max: { a: 3 }, reason: 'r' };
  assert.throws(() => g.load({ id: 'r', limits: { item }, nodes: { a: { base: 1 } } }), /already exists/);
  for (const bad of [{}, { on: 'a', reason: 'r' }, { on: ['a'] }, { on: ['a'], reason: 'r', max: { a: 'x' } }]) assert.throws(() => g.load({ id: 'r', limits: { item: bad } }), /a limit on item needs/);
  g.load({ id: 'r', limits: { item }, effects: [{ target: 'a', value: 5, bonus_type: 'item' }] });
  assert.equal(g.resolve('a'), 4);
});
