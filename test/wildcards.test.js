import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAG } from '../src/index.js';

function saves() {
  const dag = new DAG();
  for (const s of ['fortitude', 'reflex', 'will']) dag.addNode(`saving_throws.${s}`, { base: 10 });
  dag.addNode('saving_throws_note', { base: 0 });
  dag.addNode('saving_throws', { base: 0 });
  dag.addNode('saving_throws.will.dc', { base: 0 });
  return dag;
}

test('saving_throws.* matches each save and nothing else', () => {
  const dag = saves();
  dag.addModifier({ source: 'heroism', target: 'saving_throws.*', value: 1, bonus_type: 'status' });
  assert.deepEqual(dag.resolveAll(), {
    'saving_throws.fortitude': 11, 'saving_throws.reflex': 11, 'saving_throws.will': 11,
    saving_throws_note: 0, saving_throws: 0, 'saving_throws.will.dc': 0,
  });
});

test('* matches exactly one name segment', () => {
  const dag = new DAG();
  for (const n of ['attacks.jaws.bonus', 'attacks.claw.bonus', 'attacks.jaws.damage.0.flat', 'attacks.bonus', 'attacks..bonus']) {
    dag.addNode(n, { base: 0 });
  }
  dag.addModifier({ source: 'elite', target: 'attacks.*.bonus', value: 2 });
  assert.deepEqual(dag.resolveAll(), {
    'attacks.jaws.bonus': 2, 'attacks.claw.bonus': 2, 'attacks.jaws.damage.0.flat': 0, 'attacks.bonus': 0, 'attacks..bonus': 0,
  });
});

test('a wildcard modifier reaches nodes added after it', () => {
  const dag = saves();
  dag.addModifier({ source: 'heroism', target: 'saving_throws.*', value: 1, bonus_type: 'status' });
  dag.addNode('saving_throws.sanity', { base: 5 });
  assert.equal(dag.resolve('saving_throws.sanity'), 6);
});

test('a wildcard that matches nothing adds nothing and is not an error', () => {
  const dag = saves();
  dag.addModifier({ source: 'x', target: 'skills.*', value: 1 });
  assert.equal(dag.resolve('saving_throws.will'), 10);
});

test('regex characters in a target are literal', () => {
  const dag = new DAG();
  dag.addNode('a.b', { base: 0 });
  dag.addNode('axb', { base: 0 });
  dag.addModifier({ source: 'x', target: 'a.b', value: 1 });
  dag.addModifier({ source: 'y', target: '(a|axb)', value: 1 });
  assert.deepEqual(dag.resolveAll(), { 'a.b': 1, axb: 0 });
});

test('explain() names the pattern a wildcard modifier came from', () => {
  const dag = saves();
  dag.addModifier({ source: 'heroism', target: 'saving_throws.*', value: 1, bonus_type: 'status' });
  dag.addModifier({ source: 'ring', target: 'saving_throws.will', value: 2, bonus_type: 'item' });
  assert.deepEqual(dag.explain('saving_throws.will').modifiers, [
    { source: 'heroism', bonus_type: 'status', value: 1, target: 'saving_throws.*', kept: true },
    { source: 'ring', bonus_type: 'item', value: 2, kept: true },
  ]);
});

test('wildcard and direct modifiers stack together by type', () => {
  const dag = saves();
  dag.registerStackingRule('status', 'highest');
  dag.addModifier({ source: 'heroism', target: 'saving_throws.*', value: 1, bonus_type: 'status' });
  dag.addModifier({ source: 'bless', target: 'saving_throws.will', value: 2, bonus_type: 'status' });
  const e = dag.explain('saving_throws.will');
  assert.equal(e.resolved, 12);
  assert.equal(e.modifiers.find((m) => m.source === 'heroism').reason, 'status bonus: bless is higher');
});

test('removeNode keeps wildcard modifiers for the nodes that remain', () => {
  const dag = saves();
  dag.addModifier({ source: 'heroism', target: 'saving_throws.*', value: 1 });
  dag.removeNode('saving_throws.will');
  assert.equal(dag.resolve('saving_throws.reflex'), 11);
});

test('modifier target must be a non-empty string; a bad one is rejected, not left to break every resolve', () => {
  const dag = saves();
  for (const target of [undefined, null, 3, '']) {
    assert.throws(() => dag.addModifier({ source: 'x', target, value: 1 }), /modifier x target must be a non-empty string/);
  }
  assert.equal(dag.resolve('saving_throws.will'), 10);
});

test('explain() lists a source\'s wildcard and direct modifiers the same whatever order they were added', () => {
  const build = (order) => {
    const dag = saves();
    for (const target of order) dag.addModifier({ source: 'aura', target, value: 1, bonus_type: 'status' });
    return dag.explain('saving_throws.will');
  };
  const e = build(['saving_throws.*', 'saving_throws.will']);
  assert.deepEqual(e, build(['saving_throws.will', 'saving_throws.*']));
  assert.deepEqual(e.modifiers.map((m) => m.target), [undefined, 'saving_throws.*']);
});

test('a suppressed modifier\'s reason names the winning pattern when the winner is a wildcard', () => {
  const dag = saves();
  dag.registerStackingRule('status', 'highest');
  dag.addModifier({ source: 'aura', target: 'saving_throws.*', value: 3, bonus_type: 'status' });
  dag.addModifier({ source: 'aura', target: 'saving_throws.will', value: 1, bonus_type: 'status' });
  const loser = dag.explain('saving_throws.will').modifiers.find((m) => !m.kept);
  assert.equal(loser.reason, 'status bonus: aura (saving_throws.*) is higher');
});

test('a wildcard modifier can read another node with from', () => {
  const dag = saves();
  dag.addNode('wis_mod', { base: 3 });
  dag.addModifier({ source: 'ability', target: 'saving_throws.*', from: 'wis_mod' });
  assert.equal(dag.resolve('saving_throws.will'), 13);
  assert.deepEqual(dag.explain('saving_throws.will').modifiers, [
    { source: 'ability', bonus_type: 'untyped', value: 3, from: 'wis_mod', target: 'saving_throws.*', kept: true },
  ]);
});

test('a wildcard that also matches its own from node is a cycle', () => {
  const dag = new DAG();
  dag.addNode('a.x', { base: 1 });
  dag.addNode('a.y', { base: 0 });
  dag.addModifier({ source: 's', target: 'a.*', from: 'a.x' });
  assert.throws(() => dag.resolveAll(), /cycle: a.x -> a.x/);
});

test('removeNode drops exact-target modifiers; a re-added node gets only the pattern ones', () => {
  const dag = new DAG();
  dag.addNode('a.b.c', { base: 0 });
  dag.addModifier({ source: 'direct', target: 'a.b.c', value: 2 });
  dag.addModifier({ source: 'pattern', target: 'a.*.c', value: 5 });
  dag.removeNode('a.b.c');
  dag.addNode('a.b.c', { base: 0 });
  assert.equal(dag.resolve('a.b.c'), 5);
});

test('the target index follows every change: a modifier added, removed by source, or dropped with its node, after a resolve', () => {
  const dag = new DAG();
  ['s.a', 's.b'].forEach((n) => dag.addNode(n, { base: 1 }));
  assert.equal(dag.resolve('s.a'), 1);
  dag.addModifier({ source: 'w', target: 's.*', value: 2 });
  dag.addModifier({ source: 'x', target: 's.a', op: 'set', value: 10 });
  dag.addModifier({ source: 'y', target: 's.a', op: 'set', value: 7 });
  assert.equal(dag.resolve('s.a'), 9, 'the last set added wins, wildcard after it in order');
  assert.equal(dag.resolve('s.b'), 3);
  dag.removeModifiersBySource('w');
  assert.equal(dag.resolve('s.b'), 1);
  dag.removeNode('s.a');
  dag.addNode('s.a', { base: 4 });
  assert.equal(dag.resolve('s.a'), 4);
});

test('the index matches as matches() did on odd names: a damage named with a leading dot owns its nodes; a node named *.x counts its modifier once', () => {
  const dag = new DAG();
  dag.addDamage('.d', { pointer: '/d', components: [{ count: 1, die: 6, flat: 0, type: 'fire' }] });
  assert.throws(() => dag.removeNode('.d.0.count'), /belongs to damage \.d/);
  dag.addNode('*.x', { base: 1 });
  dag.addModifier({ source: 's', target: '*.x', value: 1 });
  assert.equal(dag.explain('*.x').modifiers.length, 1);
  assert.equal(dag.resolve('*.x'), 2);
});
