import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAG } from '../src/index.js';

const MODIFIERS = [
  { source: 'plate', target: 'ac', value: 6, bonus_type: 'item' },
  { source: 'ring', target: 'ac', value: 1, bonus_type: 'item' },
  { source: 'shield', target: 'ac', value: 2, bonus_type: 'circumstance' },
  { source: 'cover', target: 'ac', value: 2, bonus_type: 'circumstance' },
  { source: 'dex', target: 'ac', from: 'dex', bonus_type: 'ability' },
  { source: 'fear', target: 'ac', value: -2, bonus_type: 'status' },
  { source: 'sick', target: 'ac', value: -1, bonus_type: 'status' },
  { source: 'gm', target: 'ac', value: 1 },
  { source: 'aura', target: '*', value: 4, bonus_type: 'item' },
  { source: 'gloom', target: '*', value: -1, bonus_type: 'status' },
  { source: 'training', target: 'ac', compute: ({ graph }) => graph.resolve('rank') * 2, module: 'cmp:01' },
  { source: 'mentor', target: 'rank', value: 1 },
  { source: 'clumsy', target: '*', where: { attribute: 'dex' }, value: -1 },
  { source: 'enfeebled', target: '*', where: { attribute: 'str' }, value: -2 },
];

// The last set added wins; adds stack on it.
const SETS = [
  { source: 'bracers', target: 'ac', op: 'set', value: 15 },
  { source: 'form', target: 'ac', op: 'set', from: 'dex' },
];

// Net negative from a base of 0, so a hidden floor or clamp would show.
const NEGATIVE = [
  { source: 'drained', target: 'ac', value: -3, bonus_type: 'status' },
  { source: 'cursed', target: 'ac', value: -2 },
];

function graphOf(mods, base = 10, min = undefined) {
  const dag = new DAG();
  dag.addNode('dex', { base: 3 });
  dag.addNode('rank', { base: 1 });
  dag.addNode('ac', { base, data: min === undefined ? { attribute: 'dex' } : { attribute: 'dex', min } });
  dag.registerStackingRule('item', 'highest');
  dag.registerStackingRule('circumstance', 'highest');
  dag.registerStackingRule('status', 'highest');
  mods.forEach((m) => dag.addModifier(m));
  return dag;
}

test('resolved equals the kept set (or the base) plus kept modifiers, and each suppressed one names its winner', () => {
  // With a data.min the floor clamps: from below the start (NEGATIVE) and up to the start plus bonuses (MODIFIERS).
  for (const [mods, base, min] of [[MODIFIERS, 10], [NEGATIVE, 0], [[...MODIFIERS, ...SETS], 10], [NEGATIVE, 0, -1], [MODIFIERS, 10, 100], [[...MODIFIERS, ...SETS], 10, 100]]) {
    const e = graphOf(mods, base, min).explain('ac');
    if (min !== undefined) assert.ok(e.modifiers.some((m) => m.op === 'floor' && m.kept), `the floor at ${min} clamps`);
    const set = e.modifiers.find((m) => m.op === 'set' && m.kept);
    assert.equal(e.resolved, e.modifiers.reduce((s, m) => (m.kept && m.op !== 'set' ? s + m.value : s), set ? set.value : e.base));
    const side = (m) => `${m.op}/${m.bonus_type}/${m.value < 0}`;
    for (const m of e.modifiers.filter((m) => !m.kept)) {
      const winner = m.op === 'set' ? set : e.modifiers.find((k) => k.kept && side(k) === side(m));
      assert.ok(winner && m.reason?.includes(` ${winner.source} `), `${m.source}: reason ${m.reason} doesn't name ${winner?.source}`);
    }
  }
});

test('removing a modifier changes resolve() only if explain() listed it as kept', () => {
  const ALL = [...MODIFIERS, ...SETS];
  for (const min of [undefined, 100]) {
    const full = graphOf(ALL, 10, min);
    const before = full.resolve('ac');
    // Kept sources on ac and on every node it reads through from or a compute: a wildcard can reach ac via dex.
    const kept = new Set();
    const walk = (name) => {
      for (const m of full.explain(name).modifiers.filter((m) => m.kept && m.value !== 0)) {
        kept.add(m.source);
        for (const n of m.from !== undefined ? [m.from] : m.reads ?? []) walk(n);
      }
    };
    walk('ac');
    for (const m of ALL) {
      const changed = graphOf(ALL.filter((x) => x !== m), 10, min).resolve('ac') !== before;
      if (changed) assert.ok(kept.has(m.source), `${m.source} changed resolve() but explain() didn't show it kept`);
    }
  }
});

test('applyTo writes, at the pointer explain() reports, the value explain() resolves', () => {
  const dag = graphOf(MODIFIERS);
  dag.addNode('hp', { base: 20, pointer: '/hp/max' });
  dag.addNode('ac_ptr', { base: 0, pointer: '/defense/ac' });
  dag.addModifier({ source: 'ac', target: 'ac_ptr', from: 'ac' });
  dag.addDamage('bite', { pointer: '/bite', components: [{ count: 1, die: 6, flat: 0, type: 'piercing' }, { passthrough: true }] });
  dag.addModifier({ source: 'dex', target: 'bite.0.flat', from: 'dex' });
  dag.addModifier({ source: 'venom', target: 'bite', op: 'append', value: { count: 1, die: 4, type: 'poison' } });
  dag.addModifier({ source: 'gm', target: 'bite.venom.flat', value: 1 });
  const out = dag.applyTo({ hp: { max: 0 }, defense: { ac: 0 }, bite: [{ formula: '' }, { effect: 'Grab' }] });
  for (const name of ['hp', 'ac_ptr']) {
    const e = dag.explain(name);
    const at = e.pointer.split('/').slice(1).reduce((o, k) => o[k], out);
    assert.equal(at, e.resolved, `${name} at ${e.pointer}`);
  }
  const bite = dag.explain('bite');
  const venom = bite.components[2];
  assert.deepEqual(out.bite, [{ formula: bite.components[0].formula }, { effect: 'Grab' }, { formula: venom.formula, damage_type: venom.type }]);
  assert.equal(bite.components[0].formula, `1d6+${bite.components[0].flat.resolved}`);
  assert.deepEqual([venom.source, venom.formula, venom.flat.modifiers.map((m) => m.source)], ['venom', '1d4+1', ['gm']], 'explain() names what appended the component and what changed it');
});

test('a where modifier shows in explain() exactly where it applies', () => {
  const e = graphOf(MODIFIERS).explain('ac');
  assert.deepEqual(e.data, { attribute: 'dex' });
  const clumsy = e.modifiers.find((m) => m.source === 'clumsy');
  assert.deepEqual([clumsy.where, clumsy.kept], [{ attribute: 'dex' }, true]);
  assert.equal(e.modifiers.some((m) => m.source === 'enfeebled'), false);
  assert.equal(graphOf(MODIFIERS).explain('dex').modifiers.some((m) => m.source === 'clumsy'), false, 'dex has no data, so clumsy skips it');
});
