// fc82.21 (a): switch keys, read-only views and keyed appends (521-Architect's design on the bead).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAG, switchKey } from '../src/index.js';

const saves = () => {
  const dag = new DAG();
  dag.registerStackingRule('status', 'highest');
  dag.addNode('will', { base: 10 });
  dag.addModifier({ source: 'always', target: 'will', value: 1, bonus_type: 'status' });
  dag.addModifier({ source: 'rune', target: 'will', value: 2, bonus_type: 'status', against: 'undead' });
  dag.addModifier({ source: 'ranger', target: 'will', value: 1, bonus_type: 'status', situation: 'in forests' });
  return dag;
};

test('several switches on at once stack through one total: +2 vs. undead and +1 in forests over an always-on +1 status is +2', () => {
  const dag = saves();
  assert.equal(dag.resolve('will'), 11);
  const both = dag.view([{ against: 'undead' }, { situation: 'in forests' }]);
  assert.equal(both.resolve('will'), 12, 'one status bonus, the highest: never the sum of per-label differences');
  assert.equal(both.situational('will'), undefined, 'every key is on');
  assert.deepEqual(both.parts('will'), [{ source: 'rune', value: 2, against: 'undead' }], 'parts in a view include a line that is on, and kept, with its switch');
  assert.deepEqual(both.explain('will').modifiers.map((m) => [m.source, m.kept]), [['always', false], ['ranger', false], ['rune', true]]);
  assert.deepEqual(dag.parts('will'), [{ source: 'always', value: 1 }]);
  const forests = dag.view([{ situation: 'in forests' }]);
  assert.equal(forests.resolve('will'), 11, '+1 in forests is outstacked by the always-on +1');
  assert.deepEqual(forests.situational('will').map((x) => [x.against, x.resolved]), [['undead', 12]], 'only the keys that are off, on top of what is on');
  assert.equal(dag.resolve('will'), 11, 'the graph itself is unchanged');
});

test('with nothing on, a view equals the graph exactly', () => {
  const dag = saves();
  const none = dag.view();
  for (const n of ['will']) {
    assert.deepEqual(none.explain(n), dag.explain(n));
    assert.deepEqual(none.situational(n), dag.situational(n));
    assert.deepEqual(none.parts(n), dag.parts(n));
  }
  assert.deepEqual(none.resolveAll(), dag.resolveAll());
  assert.deepEqual(dag.view([]).on, []);
});

test('keys: labels compare trimmed and ignoring case; against and situation with one label are two switches', () => {
  const dag = new DAG();
  dag.addNode('ac', { base: 10 });
  dag.addModifier({ source: 'b-rune', target: 'ac', value: 1, against: 'undead' });
  dag.addModifier({ source: 'a-person', target: 'ac', value: 2, against: ' Undead ' });
  dag.addModifier({ source: 'c', target: 'ac', value: 3, situation: 'undead' });
  assert.deepEqual(dag.situational('ac').map((x) => [x.against, !!x.situation, x.resolved]), [[' Undead ', false, 13], ['undead', true, 13]],
    'one vs. switch spelled as the first source in sorted order writes it, and the situation apart');
  assert.equal(dag.view([{ against: 'UNDEAD' }]).resolve('ac'), 13);
  assert.equal(dag.view([{ situation: 'Undead' }]).resolve('ac'), 13);
  assert.equal(dag.view([{ against: 'undead' }, { situation: 'undead' }]).resolve('ac'), 16);
  assert.equal(switchKey({ against: ' Undead' }), switchKey({ against: 'undead ' }));
  assert.notEqual(switchKey({ against: 'undead' }), switchKey({ situation: 'undead' }));
  for (const bad of [{}, { against: '' }, { against: 'a', situation: 'b' }, { other: 'x' }, 'undead', null]) {
    assert.throws(() => dag.view([bad]), /a switch is \{ against: label \} or \{ situation: label \}/);
  }
});

test('a situation on a number reaches everything that reads it, by from and by compute, in the view', () => {
  const dag = new DAG();
  dag.addNode('dex', { base: 3 });
  dag.addNode('ac', { base: 10 });
  dag.addNode('reflex', { base: 5 });
  dag.addModifier({ source: 'dex-ac', target: 'ac', from: 'dex' });
  dag.addModifier({ source: 'dex-reflex', target: 'reflex', compute: ({ graph }) => graph.resolve('dex'), module: 'read-dex' });
  dag.addModifier({ source: 'cat', target: 'dex', value: 1, situation: 'in dim light' });
  const dim = dag.view([{ situation: 'in dim light' }]);
  assert.deepEqual([dim.resolve('dex'), dim.resolve('ac'), dim.resolve('reflex')], [4, 14, 9]);
  assert.deepEqual([dag.resolve('ac'), dag.resolve('reflex')], [13, 8]);
  assert.deepEqual(dim.parts('ac'), [{ source: 'dex-ac', value: 4, from: 'dex' }], 'the change came through another number: no keyed part on AC');
  assert.equal(dag.situational('ac'), undefined, 'the graph lists a situation only on the number its line is on');
});

test('a keyed append: its numbers always exist; off it is listed with its key and left out of the formula, parts and applyTo', () => {
  const dag = new DAG();
  dag.addDamage('d', { pointer: '/damage', components: [{ count: 1, die: 8, flat: 4, type: 'slashing' }] });
  dag.addModifier({ source: 'vitalizing', target: 'd', op: 'append', value: { count: 1, die: 6, type: 'vitality', persistent: true }, against: 'undead' });
  assert.equal(dag.resolve('d.vitalizing.count'), 1, 'other effects can target its count, die and flat');
  const off = dag.explain('d');
  assert.equal(off.formula, '1d8+4 slashing');
  assert.deepEqual([off.components[1].against, off.components[1].off, off.components[1].formula], ['undead', true, '1d6']);
  assert.deepEqual(dag.parts('d'), []);
  assert.deepEqual(dag.applyTo({ damage: [{ formula: '', damage_type: 'slashing' }] }).damage, [{ formula: '1d8+4', damage_type: 'slashing' }]);
  const on = dag.view([{ against: 'undead' }]).explain('d');
  assert.equal(on.formula, '1d8+4 slashing plus 1d6 vitality');
  assert.equal(on.components[1].off, undefined);
  assert.deepEqual(dag.view([{ against: 'undead' }]).parts('d'), [{ source: 'vitalizing', component: 1, against: 'undead' }]);
  // A line with a key on such a component needs both keys on.
  dag.addModifier({ source: 'blessed', target: 'd.vitalizing.count', value: 1, against: 'fiends' });
  assert.equal(dag.view([{ against: 'undead' }]).explain('d').components[1].formula, '1d6');
  assert.equal(dag.view([{ against: 'undead' }, { against: 'fiends' }]).explain('d').components[1].formula, '2d6');
  assert.equal(dag.view([{ against: 'fiends' }]).explain('d').formula, '1d8+4 slashing');
  assert.throws(() => dag.addModifier({ source: 'x', target: 'd', op: 'append', value: { count: 1, die: 6, type: 'fire' }, against: 'a', situation: 'b' }), /against or situation, not both/);
});

test('holy: an append of 1d4 plus a keyed +1 on its count is 2d4 in one component, in the situation', () => {
  const dag = new DAG();
  dag.addDamage('d', { components: [{ count: 1, die: 8, flat: 0, type: 'slashing' }] });
  dag.addModifier({ source: 'holy', target: 'd', op: 'append', value: { count: 1, die: 4, type: 'spirit' } });
  dag.addModifier({ source: 'holy', target: 'd.holy.count', value: 1, against: 'unholy targets' });
  assert.equal(dag.explain('d').formula, '1d8 slashing plus 1d4 spirit');
  assert.equal(dag.view([{ against: 'unholy targets' }]).explain('d').formula, '1d8 slashing plus 2d4 spirit');
});

test('a view is stale-proof: a change to the graph is seen by a view made after it', () => {
  const dag = saves();
  assert.equal(dag.view([{ against: 'undead' }]).resolve('will'), 12);
  dag.addModifier({ source: 'more', target: 'will', value: 3, bonus_type: 'status', against: 'undead' });
  assert.equal(dag.view([{ against: 'undead' }]).resolve('will'), 13);
  dag.removeModifiersBySource('more');
  assert.equal(dag.view([{ against: 'undead' }]).resolve('will'), 12);
});

test('switches(): the switches that reach these numbers, through what they read, and damage; where keeps a line off (fc82.21 b)', () => {
  const dag = new DAG();
  dag.addNode('dex', { base: 3, pointer: '/dex' });
  dag.addNode('ac', { base: 10, pointer: '/ac' });
  dag.addNode('hammer.attack', { base: 5, data: { group: 'hammer' } });
  dag.addNode('sword.attack', { base: 5, data: { group: 'sword' } });
  dag.addDamage('sword.damage', { components: [{ count: 1, die: 8, flat: 0, type: 'slashing' }] });
  dag.addModifier({ source: 'dex-ac', target: 'ac', from: 'dex' });
  dag.addModifier({ source: 'cat', target: 'dex', value: 1, situation: 'In dim light' });
  dag.addModifier({ source: 'a-cat', target: 'dex', value: 1, situation: 'in dim light' });
  dag.addModifier({ source: 'hunter', target: '*.attack', where: { group: 'hammer' }, value: 2, against: 'undead' });
  dag.addModifier({ source: 'rune', target: 'sword.damage', op: 'append', against: 'fiends', value: { count: 1, die: 6, type: 'spirit' } });
  dag.addModifier({ source: 'holy', target: 'sword.damage.0.count', value: 1, against: 'unholy' });
  assert.deepEqual(dag.switches(['ac', 'sword.attack', 'sword.damage']), [
    { against: 'fiends', sources: ['rune'] }, { against: 'unholy', sources: ['holy'] }, { situation: 'in dim light', sources: ['a-cat', 'cat'] }]);
  assert.deepEqual(dag.switches(['hammer.attack']), [{ against: 'undead', sources: ['hunter'] }]);
  assert.deepEqual(dag.switches([]), []);
  // A view writes its numbers, and its damage leaves off what is off (applyTo).
  assert.deepEqual(dag.view([{ situation: 'in dim light' }]).applyTo({ dex: 0, ac: 0 }), { dex: 5, ac: 15 });
  assert.deepEqual(dag.applyTo({ dex: 0, ac: 0 }), { dex: 3, ac: 13 });
  assert.deepEqual(dag.view([{ against: 'unholy' }]).parts('sword.damage'), [{ source: 'holy', value: 1, component: 0, against: 'unholy' }]);
});
