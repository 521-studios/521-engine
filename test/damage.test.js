import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAG } from '../src/index.js';

const host = () => ({ attack: { damage: [
  { formula: '2d8+4', damage_type: 'piercing' },
  { effect: 'Grab' },
  { formula: '1d6', damage_type: 'fire', persistent: true },
] } });
const jaws = () => ({
  pointer: '/attack/damage',
  components: [
    { count: 2, die: 8, flat: 4, type: 'piercing' },
    { passthrough: true },
    { count: 1, die: 6, flat: 0, type: 'fire', persistent: true },
  ],
});

test('a damage node makes count, die and flat number nodes for each component', () => {
  const dag = new DAG();
  dag.addDamage('jaws.damage', jaws());
  assert.deepEqual(['count', 'die', 'flat'].map((k) => dag.resolve(`jaws.damage.0.${k}`)), [2, 8, 4]);
  assert.deepEqual(['count', 'die', 'flat'].map((k) => dag.resolve(`jaws.damage.2.${k}`)), [1, 6, 0]);
  assert.equal(dag.hasNode('jaws.damage.1.count'), false, 'a passthrough has no numbers');
});

test('explain() of a damage node lists each component with its own number explains', () => {
  const dag = new DAG();
  dag.addDamage('jaws.damage', jaws());
  dag.addModifier({ source: 'elite', target: 'jaws.damage.0.flat', value: 2 });
  const e = dag.explain('jaws.damage');
  assert.equal(e.node, 'jaws.damage');
  assert.equal(e.pointer, '/attack/damage');
  assert.equal(e.formula, '2d8+6 piercing plus 1d6 fire');
  assert.deepEqual(e.components[1], { passthrough: true });
  const [first, , third] = e.components;
  assert.deepEqual([first.type, first.formula, third.type, third.formula, third.persistent], ['piercing', '2d8+6', 'fire', '1d6', true]);
  assert.deepEqual(first.flat, dag.explain('jaws.damage.0.flat'));
  assert.deepEqual(first.count, dag.explain('jaws.damage.0.count'));
  assert.deepEqual(first.die, dag.explain('jaws.damage.0.die'));
  assert.equal(dag.resolve('jaws.damage.0.flat'), 6);
  assert.throws(() => dag.resolve('jaws.damage'), /jaws.damage is damage, not a number/);
});

test('applyTo() writes each component\'s formula and leaves riders and other fields alone', () => {
  const dag = new DAG();
  dag.addDamage('jaws.damage', jaws());
  const doc = host();
  assert.deepEqual(dag.applyTo(doc), doc, 'unmodified damage renders the published formulas');
  dag.addModifier({ source: 'enfeebled', target: 'jaws.damage.0.flat', value: -6, bonus_type: 'status' });
  dag.addModifier({ source: 'ember', target: 'jaws.damage.2.flat', value: 2 });
  const out = dag.applyTo(doc);
  assert.deepEqual(out.attack.damage.map((c) => c.formula), ['2d8-2', undefined, '1d6+2']);
  assert.deepEqual(out.attack.damage[1], { effect: 'Grab' });
  assert.equal(out.attack.damage[2].persistent, true);
  assert.equal(doc.attack.damage[0].formula, '2d8+4', 'the input is not changed');
});

test('rendering: a zero flat is omitted, a count of 0 renders the flat alone', () => {
  const dag = new DAG();
  dag.addDamage('d', { pointer: '/d', components: [{ count: 0, die: 0, flat: 5, type: 'bludgeoning' }, { count: 3, die: 4, flat: 0, type: 'acid' }, { count: 0, die: 6, flat: 0, type: 'cold' }] });
  assert.equal(dag.explain('d').formula, '5 bludgeoning plus 3d4 acid plus 0 cold');
  dag.addModifier({ source: 'x', target: 'd.1.flat', value: -1 });
  assert.deepEqual(dag.applyTo({ d: [{ formula: '5' }, { formula: '3d4' }, { formula: '0' }] }).d.map((c) => c.formula), ['5', '3d4-1', '0']);
});

test('addDamage refuses a bad pointer, a bad component, a taken name or an overlapping pointer', () => {
  const dag = new DAG();
  assert.throws(() => dag.addDamage('d', { pointer: 'd', components: [] }), /damage d pointer must start with \//);
  assert.throws(() => dag.addDamage('d', { pointer: '/d', components: [{ count: 1, die: 6, flat: 'x', type: 'fire' }] }), /node d\.0\.flat needs a finite number base/);
  assert.throws(() => dag.addDamage('d', { pointer: '/d', components: [{ count: 1, die: 6, flat: 0 }] }), /damage d component 0 needs a type/);
  assert.equal(dag.hasNode('d.0.count'), false, 'a refused damage node leaves nothing behind');
  dag.addNode('n', { pointer: '/d/0/formula' });
  assert.throws(() => dag.addDamage('d', { pointer: '/d', components: [] }), /damage d pointer \/d overlaps node n pointer \/d\/0\/formula/);
  dag.addDamage('e', { pointer: '/e', components: [] });
  assert.throws(() => dag.addDamage('e', { pointer: '/f', components: [] }), /damage e already exists/);
  assert.throws(() => dag.addNode('x', { pointer: '/e/0' }), /node x pointer \/e\/0 overlaps damage e pointer \/e/);
});

test('removeNode removes a damage node with its numbers, and refuses one of its numbers alone', () => {
  const dag = new DAG();
  dag.addDamage('jaws.damage', jaws());
  dag.addModifier({ source: 'elite', target: 'jaws.damage.0.flat', value: 2 });
  assert.throws(() => dag.removeNode('jaws.damage.0.flat'), /node jaws.damage.0.flat belongs to damage jaws.damage; remove the damage/);
  dag.removeNode('jaws.damage');
  assert.deepEqual(['jaws.damage', 'jaws.damage.0.count', 'jaws.damage.2.flat'].map((n) => dag.hasNode(n)), [false, false, false]);
  assert.throws(() => dag.explain('jaws.damage'), /unknown node: jaws.damage/);
  dag.addDamage('jaws.damage', jaws());
  assert.equal(dag.resolve('jaws.damage.0.flat'), 4, 'the old modifier went with the old node');
});

test('a damage node copies its data in and out', () => {
  const dag = new DAG();
  const input = jaws();
  input.components[0].notes = { text: 'barbed' };
  dag.addDamage('jaws.damage', input);
  input.components[0].notes.text = 'changed';
  dag.explain('jaws.damage').components[0].notes.text = 'also changed';
  assert.equal(dag.explain('jaws.damage').components[0].notes.text, 'barbed');
});

test('addDamage refuses a name a number node has and a pointer equal to one taken; addNode refuses a damage name', () => {
  const dag = new DAG();
  dag.addDamage('e', { pointer: '/e', components: [] });
  assert.throws(() => dag.addNode('e'), /node e already exists as damage/);
  assert.equal(dag.explain('e').node, 'e', 'the damage node is untouched');
  assert.equal(dag.hasNode('e'), false, 'and no number node was written');
  dag.addNode('n', { pointer: '/p' });
  assert.throws(() => dag.addDamage('n', { pointer: '/q', components: [] }), /damage n already exists/);
  assert.throws(() => dag.addDamage('d', { pointer: '/p', components: [] }), /damage d pointer \/p overlaps node n pointer \/p/);
});

test('set replaces the base, the last set wins, and add modifiers stack on top', () => {
  const dag = new DAG();
  dag.addNode('dice', { base: 1 });
  dag.addModifier({ source: 'striking', target: 'dice', op: 'set', value: 2 });
  dag.addModifier({ source: 'bonus', target: 'dice', value: 1 });
  dag.addModifier({ source: 'greater-striking', target: 'dice', op: 'set', value: 3 });
  const e = dag.explain('dice');
  assert.equal(e.resolved, 4);
  assert.deepEqual(e.modifiers.map((m) => [m.source, m.op ?? 'add', m.value, m.kept, m.reason]), [
    ['bonus', 'add', 1, true, undefined],
    ['greater-striking', 'set', 3, true, undefined],
    ['striking', 'set', 2, false, 'set: greater-striking was set later'],
  ]);
});

test('a later set wins even when it is lower; set reads from nodes too', () => {
  const dag = new DAG();
  dag.addNode('die', { base: 8 });
  dag.addNode('size', { base: 4 });
  dag.addModifier({ source: 'a', target: 'die', op: 'set', value: 12 });
  dag.addModifier({ source: 'b', target: 'die', op: 'set', from: 'size' });
  assert.equal(dag.resolve('die'), 4);
  assert.throws(() => dag.addModifier({ source: 'c', target: 'die', op: 'double', value: 2 }), /modifier c on die: op double is not supported/);
});

test('load() takes damage nodes and set effects; unknown ops are refused', () => {
  const dag = new DAG();
  dag.load({ id: 'beast', damage: { 'jaws.damage': jaws() } });
  dag.load({ id: 'striking', effects: [{ target: 'jaws.damage.0.count', op: 'set', value: 3 }] });
  assert.equal(dag.explain('jaws.damage').components[0].formula, '3d8+4');
  assert.throws(() => dag.load({ id: 'x', effects: [{ target: 'jaws.damage', op: 'prefix', value: 'Big ' }] }), /x: op prefix is not supported yet/);
  assert.throws(() => dag.load({ id: 'beast2', damage: { 'jaws.damage': jaws() } }), /damage jaws.damage already exists/);
  assert.throws(() => dag.load({ id: 'y', nodes: { z: {} }, damage: { 'bad': { pointer: 'bad', components: [] } } }), /pointer must start/);
  assert.equal(dag.hasNode('z'), false, 'load stays all or nothing');
  assert.throws(() => dag.load({ id: 'w', damage: { 'claw.damage': { ...jaws(), pointer: '/claw' } }, effects: [{ target: 'x', op: 'prefix' }] }), /op prefix/);
  assert.throws(() => dag.explain('claw.damage'), /unknown node: claw\.damage$/, 'a refused load leaves no damage node');
});

test('a declared damage component may carry a switch (fc82.23): off until it is on; never with a pointer, never both labels', () => {
  const g = new DAG();
  g.addDamage('d', { components: [{ count: 1, die: 8, flat: 0, type: 'slashing' }, { count: 1, die: 6, flat: 0, type: 'vitality', persistent: true, against: 'undead' }] });
  assert.equal(g.explain('d').formula, '1d8 slashing');
  assert.equal(g.explain('d').components[1].off, true);
  assert.equal(g.view([{ against: 'undead' }]).explain('d').formula, '1d8 slashing plus 1d6 vitality');
  const loaded = new DAG();
  loaded.load({ id: 'rune', damage: { d: { components: [{ count: 1, die: 6, flat: 0, type: 'vitality', against: 'undead' }] } } });
  assert.deepEqual(loaded.switches(['d']), [{ against: 'undead', sources: ['rune'] }]);
  assert.throws(() => new DAG().addDamage('p', { pointer: '/x', components: [{ count: 1, die: 6, flat: 0, type: 'fire', against: 'undead' }] }), /needs a damage with no pointer/);
  assert.throws(() => new DAG().addDamage('q', { components: [{ count: 1, die: 6, flat: 0, type: 'fire', against: 'a', situation: 'b' }] }), /one non-empty label/);
});

test('append ids (fc82.25): one source appends twice with distinct ids; the same id twice is an error; an id is a plain name, on an append only', () => {
  const g = new DAG();
  g.addDamage('d', { components: [{ count: 1, die: 8, flat: 0, type: 'slashing' }] });
  g.load({ id: 'r', effects: [{ target: 'd', op: 'append', value: { count: 1, die: 6, type: 'fire' } }, { target: 'd', op: 'append', id: 'cold', value: { count: 1, die: 6, type: 'cold' } }] });
  assert.equal(g.explain('d').formula, '1d8 slashing plus 1d6 fire plus 1d6 cold');
  assert.ok(g.names().includes('d.r#cold.count') && g.names().includes('d.r.count'));
  const h = new DAG();
  h.addDamage('d', { components: [{ count: 1, die: 8, flat: 0, type: 'slashing' }] });
  assert.throws(() => h.load({ id: 'r', effects: [{ target: 'd', op: 'append', id: 'a', value: { count: 1, die: 6, type: 'fire' } }, { target: 'd', op: 'append', id: 'a', value: { count: 1, die: 6, type: 'cold' } }] }), /r#a appends to it twice/);
  assert.throws(() => h.addModifier({ source: 's', target: 'd', op: 'append', id: 'A-1', value: { count: 1, die: 6, type: 'fire' } }), /plain name/);
  assert.throws(() => h.addModifier({ source: 's', target: 'd.0.flat', value: 1, id: 'a' }), /only an append takes an id/);
  // A removed source takes both its appends.
  g.removeModifiersBySource('r');
  assert.equal(g.explain('d').formula, '1d8 slashing');
});
