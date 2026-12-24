import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DAG, Registry } from '../src/index.js';
import { PF2E_STACKING } from '../pf2e/rules.js';
import { MODULES } from '../pf2e/modules.js';
import { convertCreature } from '../pf2e/convert.js';
import { condition } from '../pf2e/conditions.js';
import { applyStep } from '../pf2e/apply.js';
import { applyTemplate, templateObject } from '../pf2e/templates.js';

// Creatures and templates as pfsrd2-data publishes them, from the parity fixtures.
const data = (path) => JSON.parse(readFileSync(new URL(`fixtures/template-parity/data/${path}`, import.meta.url), 'utf8'));
const goblin = () => data('monsters/bestiary/goblin_warrior.json');
const ELITE = data('monster_templates/monster_core/elite.json');
const WEAK = data('monster_templates/monster_core/weak.json');

const registry = new Registry();
for (const [id, fn] of Object.entries(MODULES)) registry.addModule(id, fn);
const load = (...objs) => {
  const dag = new DAG();
  dag.load(PF2E_STACKING);
  for (const o of objs) dag.load(o, registry);
  return dag;
};

test('Elite on the Goblin Warrior: +2 to the checks and DCs, +10 HP at level -1, and level -1 goes up 2', () => {
  const doc = goblin();
  const out = applyTemplate(doc, ELITE);
  const sb = out.stat_block;
  assert.equal(sb.defense.ac.value, 18);
  assert.deepEqual(['fort', 'ref', 'will'].map((s) => sb.defense.saves[s].value), [7, 9, 5]);
  assert.equal(sb.defense.hitpoints[0].hp, 16);
  assert.equal(sb.creature_type.level, 1);
  assert.deepEqual(sb.offense.offensive_actions[0].attack.bonus.bonuses, [10, 6, 2]);
  assert.deepEqual(sb.offense.offensive_actions[0].attack.damage.at(-1), { formula: '+2', notes: 'Elite', subtype: 'attack_damage', type: 'stat_block_section' });
  assert.equal(doc.stat_block.defense.ac.value, 16, 'the input is left alone');
  const weak = applyTemplate(doc, WEAK).stat_block;
  assert.deepEqual([weak.defense.ac.value, weak.creature_type.level, weak.defense.hitpoints[0].hp], [14, -2, 6], 'Weak below level 1: no HP change');
});

test('explain names the template on each number it changes; a computed number gets only its own share', () => {
  const doc = goblin();
  const elite = templateObject(doc, ELITE);
  assert.equal(elite.name, 'Elite');
  assert.equal(elite.id, `pf2e:template:${ELITE['game-id']}`);
  const dag = load(convertCreature(doc), elite);
  const after = applyTemplate(doc, ELITE);
  assert.equal(dag.resolve('ac'), 18);
  assert.deepEqual(dag.explain('ac').modifiers.filter((m) => m.source === elite.id).map((m) => m.value), [2]);
  assert.equal(dag.resolve('rules_level'), 1);
  // HP: Con x level follows the level change (+2 levels x Con 1), so Elite's own line is the other 8 of its +10.
  assert.equal(dag.resolve('hp_max'), after.stat_block.defense.hitpoints[0].hp);
  assert.deepEqual(dag.explain('hp_max').modifiers.filter((m) => m.source === elite.id).map((m) => m.value), [8]);
  // The 2nd and 3rd attacks follow the 1st, so they carry no Elite line of their own.
  const strike = Object.keys(dag.resolveAll()).find((n) => n.endsWith('.bonus_2nd'));
  assert.equal(dag.resolve(strike), 6);
  assert.equal(dag.explain(strike).modifiers.some((m) => m.source === elite.id), false);
  assert.deepEqual(load(convertCreature(doc), templateObject(doc, { ...ELITE, monster_template: { changes: [] } })).resolveAll(), load(convertCreature(doc)).resolveAll(), 'no changes, no modifiers');
});

test('Elite stacks with a condition: its untyped +2 and Frightened\'s status -2 both count', () => {
  const doc = goblin();
  const dag = load(convertCreature(doc), templateObject(doc, ELITE), condition('frightened', 2));
  assert.equal(dag.resolve('ac'), 16);
  const lines = dag.explain('ac').modifiers.filter((m) => /^pf2e:(condition|template):/.test(m.source));
  assert.deepEqual(lines.map((m) => [m.source.split(':')[1], m.value, m.kept]).sort(), [['condition', -2, true], ['template', 2, true]]);
  assert.equal(dag.resolve('perception'), applyTemplate(doc, ELITE).stat_block.senses.perception.value - 2);
});

test('a Strike equipped after Elite carries Elite\'s +2 damage entry (7vw2)', () => {
  const longsword = {
    name: 'Longsword', aonid: 31, 'game-obj': 'Weapons',
    stat_block: { traits: [{ name: 'Versatile', type: 'trait' }], offense: { weapon_modes: [{ subtype: 'melee', damage: [{ formula: '1d8', damage_type: 'slashing' }] }] } },
  };
  const elite = applyTemplate(goblin(), ELITE);
  const r = applyStep(elite, { kind: 'equip', id: '01EQ', on: true, v: 1, params: { item: longsword } });
  assert.equal(r.status, 'applied', r.reason);
  const sword = r.doc.stat_block.offense.offensive_actions.find((a) => a.attack?.weapon === 'longsword').attack;
  // Built on the Goblin's Elite Dogslicer (+10, Dex, finesse), less its Dex and plus its Str: +7.
  assert.deepEqual(sword.bonus.bonuses, [7, 2, -3]);
  assert.deepEqual(sword.damage.at(-1), { formula: '+2', notes: 'Elite', subtype: 'attack_damage', type: 'stat_block_section' });
});

test('an operation not built yet throws, and so does a creature without a stat block', () => {
  const later = { monster_template: { changes: [{ change_category: 'x', effects: [{ operation: 'set_reach', target: '$.offense' }] }] } };
  assert.throws(() => applyTemplate(goblin(), later), /set_reach is not supported yet/);
  assert.throws(() => applyTemplate({ name: 'x' }, ELITE), /no stat_block/);
});
