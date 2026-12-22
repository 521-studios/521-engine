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
