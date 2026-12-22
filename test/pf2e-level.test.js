import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAG, Registry } from '../src/index.js';
import { TABLES, LEVEL_WEIGHTS } from '../pf2e/tables.js';
import { MODULES } from '../pf2e/modules.js';
import { convertCreature } from '../pf2e/convert.js';
import { averageDamage, impliedLevel, rate, levelInputs, calculatedLevel } from '../pf2e/level.js';

const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-4, `${msg ?? ''} ${a} vs ${b}`);

test('every table has a row for each level from -1 to 24, one value per column', () => {
  for (const [name, t] of Object.entries(TABLES)) {
    assert.equal(t.rows.length, 26, name);
    for (const row of t.rows) assert.equal(row.length, t.columns.length, name);
    if (t.reference !== undefined) assert.ok(t.columns.includes(t.reference), name);
  }
  // Spot checks against GM Core: AC High at 5, HP Moderate at 1 (21-19), Strike damage High at 4 (2d8+5, avg 14).
  assert.equal(TABLES.ac.rows[6][1], 22);
  assert.equal(TABLES.hp.rows[2][1], 20);
  assert.equal(TABLES.strike_damage.rows[5][1], 14);
  assert.equal(TABLES.attribute.rows[0][0], null);
});

test('averageDamage reads dice, flats and several terms', () => {
  assert.equal(averageDamage('2d8+9'), 18);
  assert.equal(averageDamage('1d4-1'), 1.5);
  assert.equal(averageDamage('6'), 6);
  assert.equal(averageDamage('1d6+1d4−1'), 5);
  assert.equal(averageDamage('1d4–1'), 1.5, 'en dash');
});

test('impliedLevel: exact at a reference value, linear between, extrapolated past the ends', () => {
  near(impliedLevel('ac', 22), 5);
  near(impliedLevel('ac', 23), 5.5);
  near(impliedLevel('ac', 16), 0);
  near(impliedLevel('ac', 13), -3);
  near(impliedLevel('ac', 54), 25.5);
  near(impliedLevel('strike_attack', 6), -3, 'the first two rows are equal: extrapolate one level per point');
});

test('rate picks the nearest column at the level; missing cells are skipped', () => {
  assert.equal(rate('ac', 5, 22), 'high');
  assert.equal(rate('ac', 5, 26), 'extreme');
  assert.equal(rate('ac', 5, 20), 'moderate');
  assert.equal(rate('attribute', -1, 9), 'high');
  assert.equal(rate('attribute', -1, -5), 'low', 'no Extreme at level -1');
  assert.equal(rate('ac', 30, 51), 'high');
  assert.equal(rate('ac', -5, 18), 'extreme', 'below -1 reads the -1 row');
  assert.equal(rate('ac', 4.6, 23), 'high', 'a fractional level rounds to the nearest row');
});

const strike = (bonuses, damage) => ({ attack: { bonus: { bonuses }, damage } });

test('levelInputs: mean save, best Strike, damage without persistent components, best spell DC', () => {
  const inputs = levelInputs({ stat_block: {
    defense: { ac: { value: 20 }, hitpoints: [{ hp: 60 }, { hp: 999 }], saves: { fort: { value: 10 }, ref: { value: 8 }, will: { value: 12 } } },
    senses: { perception: { value: 11 } },
    offense: { offensive_actions: [
      strike([12, 7, 2], [{ formula: '2d8+5' }, { formula: '1d6', persistent: true }, { effect: 'Grab' }]),
      strike([14], [{ formula: '1d6+2' }, { formula: '1d6' }]),
      { spells: { saving_throw: { dc: 22 } } }, { spells: { saving_throw: { dc: 25 } } }, { ability: { name: 'x' } },
    ] },
  } });
  assert.deepEqual(inputs, { ac: 20, hp: 60, save: 10, perception: 11, strike_attack: 14, strike_damage: 14, spell_dc: 25 });
  const riderOnly = levelInputs({ stat_block: { offense: { offensive_actions: [strike([5], [{ effect: 'Grab' }])] } } });
  assert.equal(riderOnly.strike_damage, undefined, 'a Strike with no damage formula is not damage 0');
  const odd = levelInputs({ stat_block: { offense: { offensive_actions: [
    strike([5]), strike([6], [{ formula: null }, { formula: '1d4' }]), strike([7], [{ formula: '2d6' }]), { spells: { saving_throw: { dc: 0 } } },
  ] } } });
  assert.deepEqual([odd.strike_damage, odd.spell_dc], [7, undefined], 'best Strike, not the first; a DC of 0 is no DC');
  assert.deepEqual(Object.values(levelInputs({})).filter((v) => v !== undefined), [], 'no stat block, no inputs');
});

test('calculatedLevel: weighted implied levels plus the constant; a missing stat counts as the mean', () => {
  const doc = { name: 'x', stat_block: { defense: { ac: { value: 22 }, saves: { fort: { value: 12 } } } } };
  const r = calculatedLevel(doc);
  const ac = impliedLevel('ac', 22);
  const save = impliedLevel('save', 12);
  const mean = (ac + save) / 2;
  const others = ['hp', 'perception', 'strike_attack', 'strike_damage', 'spell_dc'].reduce((s, k) => s + LEVEL_WEIGHTS[k], 0);
  near(r.exact, LEVEL_WEIGHTS.const + LEVEL_WEIGHTS.ac * ac + LEVEL_WEIGHTS.save * save + others * mean);
  assert.equal(r.level, Math.round(r.exact));
  assert.deepEqual(Object.keys(r.inputs), ['ac', 'save']);
  assert.deepEqual(r.inputs.ac, { value: 22, implied_level: ac, weight: LEVEL_WEIGHTS.ac });
  assert.throws(() => calculatedLevel({ name: 'empty', stat_block: {} }), /empty: no stats to calculate a level from/);
  const zero = Object.fromEntries(Object.keys(LEVEL_WEIGHTS).map((k) => [k, 0]));
  const custom = calculatedLevel(doc, { ...zero, const: 2.6 });
  assert.deepEqual([custom.level, custom.exact, custom.inputs.ac.weight], [3, 2.6, 0], 'custom weights; the level rounds');
});

test('calculatedLevel reads an edited creature through applyTo()', () => {
  const doc = { name: 'x', 'game-id': 'g', stat_block: { creature_type: { level: 3 }, statistics: { dex: 2 }, defense: { ac: { value: 19 } } } };
  const reg = new Registry();
  for (const [id, fn] of Object.entries(MODULES)) reg.addModule(id, fn);
  const dag = new DAG();
  dag.load(convertCreature(doc), reg);
  dag.addModifier({ source: 'edit', target: 'ac', value: 3 });
  assert.equal(calculatedLevel(dag.applyTo(doc)).inputs.ac.value, 22);
});
