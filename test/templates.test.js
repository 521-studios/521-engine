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
  // Built on the Goblin's Elite Dogslicer, an agile finesse Strike at +10 using Dex +3. The longsword isn't finesse, so
  // it uses Str +0: 10 - 3 + 0 = 7, and its multiple attack penalty is -5 (not agile): [7, 2, -3].
  assert.deepEqual(sword.bonus.bonuses, [7, 2, -3]);
  assert.deepEqual(sword.damage.at(-1), { formula: '+2', notes: 'Elite', subtype: 'attack_damage', type: 'stat_block_section' });
});

// Small templates for what Elite and Weak's data doesn't reach.
const T = (...effects) => ({ name: 'T', monster_template: { name: 'T', changes: [{ change_category: 'test', effects }] } });
const tiny = () => ({
  schema_version: 1.4,
  stat_block: {
    creature_type: { level: 3 },
    defense: { ac: { value: 15, text: '15 (25 with shield)' }, hitpoints: [{ hp: 40 }] },
    offense: {
      offensive_actions: [
        { name: 'Jaws', attack: { bonus: { bonuses: [9, 4] }, damage: [{ formula: '1d6' }] } },
        { name: 'Claw', attack: { bonus: { bonuses: [] } } },
      ],
    },
  },
});

test('effects on one target: an adjustment takes the first conditional that holds there, add_item every one', () => {
  const hp = (level) => applyTemplate({ ...tiny(), stat_block: { ...tiny().stat_block, creature_type: { level } } },
    T({ operation: 'adjustment', target: '$.defense.hitpoints[*].hp', conditional: '$.creature_type.level <= 3', value: 5 },
      { operation: 'adjustment', target: '$.defense.hitpoints[*].hp', conditional: 'default', value: 10 })).stat_block.defense.hitpoints[0].hp;
  assert.deepEqual([hp(3), hp(4)], [45, 50]);
  const notes = applyTemplate(tiny(), T(
    { operation: 'add_item', target: '$.offense.offensive_actions[*].attack.notes', conditional: '$.offense.offensive_actions[*].attack.damage != null', item: 'a' },
    { operation: 'add_item', target: '$.offense.offensive_actions[*].attack.notes', conditional: '$.offense.offensive_actions[*].attack.damage != null', item: 'b' },
  )).stat_block.offense.offensive_actions.map((a) => a.attack.notes);
  assert.deepEqual(notes, [['a', 'b'], undefined], 'both on the Strike with damage, no list made on the other');
  assert.equal(applyTemplate(tiny(), T({ operation: 'adjustment', target: '$.defense.ac.value', conditional: null, value: 1 })).stat_block.defense.ac.value, 16, 'a null conditional holds');
});

test('a changed number is changed in its ancestors\' text too, and an empty list a wildcard reaches goes (as in Go)', () => {
  const out = applyTemplate(tiny(), T(
    { operation: 'adjustment', target: '$.defense.ac.value', value: 2 },
    { operation: 'adjustment', target: '$.offense.offensive_actions[*].attack.bonus.bonuses', value: 2 },
  )).stat_block;
  assert.equal(out.defense.ac.text, '17 (25 with shield)', '15 is the AC; 25 is not');
  assert.deepEqual(out.offense.offensive_actions[0].attack.bonus.bonuses, [11, 6]);
  assert.equal('bonuses' in out.offense.offensive_actions[1].attack.bonus, false, 'Go drops the empty bonuses list it resolved');
});

test('from schema 1.4 a special sense takes the ability shape, as Go does after every template', () => {
  const sense = () => ({ name: 'darkvision', subtype: 'special_sense', ability_category: 'senses' });
  const withSenses = (schema, special) => ({ ...tiny(), schema_version: schema, stat_block: { ...tiny().stat_block, senses: { special_senses: special } } });
  const shaped = { name: 'darkvision', subtype: 'ability', ability_type: 'special_sense' };
  assert.deepEqual(applyTemplate(withSenses(1.4, [sense()]), T()).stat_block.senses.special_senses, [shaped]);
  assert.deepEqual(applyTemplate(withSenses('1.5', sense()), T()).stat_block.senses.special_senses, shaped, 'one sense, not a list');
  assert.deepEqual(applyTemplate(withSenses(1.3, [sense()]), T()).stat_block.senses.special_senses, [sense()], 'schema 1.3 keeps its shape');
});

test('a family\'s rules are under monster_family', () => {
  const family = { name: 'F', monster_family: T({ operation: 'adjustment', target: '$.defense.ac.value', value: 3 }).monster_template,
    monster_template: T({ operation: 'adjustment', target: '$.defense.ac.value', value: 100 }).monster_template };
  assert.equal(applyTemplate(tiny(), family).stat_block.defense.ac.value, 18);
});

test('what is not built yet throws, and so do bad values', () => {
  const cases = [
    [T({ operation: 'set_reach', target: '$.offense' }), /set_reach is not supported yet/],
    [T({ operation: 'add_items', target: '$.offense' }), /add_items is not supported yet/],
    [T({ operation: 'select', target: '$.offense', selection: {} }), /selections are not supported yet/],
    [T({ operation: 'adjustment', target: '$.defense.ac.value', value_from: '$.x' }), /value_from is not supported yet/],
    [T({ operation: 'adjustment', target: '$.defense.hitpoints[*].hp', value_from: '$.x' }), /value_from is not supported yet/],
    [T({ operation: 'add_item', target: '$.offense.offensive_actions', item: { name: 'Bite' } }), /named item, a name or a movement is not supported yet/],
    [T({ operation: 'add_item', target: '$.offense.offensive_actions', name: 'Bite' }), /not supported yet/],
    [T({ operation: 'add_item', target: '$.offense.speed', item: { movement_type: 'fly', value: 30 } }), /not supported yet/],
    [T({ operation: 'adjustment', target: '$.offense.offensive_actions[?(@.name == "Jaws")].attack.bonus.bonuses', value: 1 }), /filter .* is not supported yet/],
    [{ monster_template: { abilities: [{ name: 'Grab' }] } }, /ability-only templates are not supported yet/],
    [T({ operation: 'adjustment', target: '$.defense.ac.value', value: '2' }), /adjustment value is not numeric/],
    [T({ operation: 'adjustment', target: '$.defense.ac', value: 2 }), /cannot adjust a non-number/],
  ];
  for (const [template, error] of cases) assert.throws(() => applyTemplate(tiny(), template), error, String(error));
  assert.throws(() => applyTemplate(tiny(), T(), [{ id: 'c0/e0' }]), /selections are not supported yet/);
  assert.throws(() => applyTemplate({ name: 'x' }, ELITE), /no stat_block/);
});

test('templateObject lists where the template changed what explain() can\'t show', () => {
  const elite = templateObject(goblin(), ELITE);
  assert.deepEqual(elite.elsewhere, ['/stat_block/offense/offensive_actions/0/attack/damage/1', '/stat_block/offense/offensive_actions/1/attack/damage/1']);
});

test('explain with a template, a typed bonus and a condition on one number: resolved is the base plus what is kept', () => {
  const doc = goblin();
  const dag = load(convertCreature(doc), templateObject(doc, ELITE), condition('frightened', 2), condition('clumsy', 1),
    { id: 'shield', name: 'Raised shield', type: 'item', effects: [{ target: 'ac', value: 2, bonus_type: 'circumstance' }] },
    { id: 'cover', name: 'Cover', type: 'item', effects: [{ target: 'ac', value: 1, bonus_type: 'circumstance' }] });
  for (const name of Object.keys(dag.resolveAll())) {
    const e = dag.explain(name);
    if (e.modifiers === undefined) continue;
    const set = e.modifiers.find((m) => m.op === 'set' && m.kept);
    assert.equal(e.resolved, e.modifiers.reduce((sum, m) => (m.kept && m.op !== 'set' ? sum + m.value : sum), set ? set.value : e.base), name);
  }
  const ac = dag.explain('ac').modifiers;
  // Circumstance: the shield's +2 beats cover's +1. Status: Frightened's -2 beats Clumsy's -1. Elite's +2 is untyped.
  assert.deepEqual(ac.filter((m) => !m.kept).map((m) => m.source), ['cover', 'pf2e:condition:clumsy']);
  assert.equal(dag.resolve('ac'), 16 + 2 + 2 - 2);
});
