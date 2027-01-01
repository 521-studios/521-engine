import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DAG, Registry } from '../src/index.js';
import { PF2E_STACKING } from '../pf2e/rules.js';
import { MODULES } from '../pf2e/modules.js';
import { convertCreature } from '../pf2e/convert.js';
import { condition } from '../pf2e/conditions.js';
import { applyStep } from '../pf2e/apply.js';
import { applyTemplate, applyTemplateResult, goDiff, templateObject, unitRecorder } from '../pf2e/templates.js';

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
  // rmj3: the Recall Knowledge DC moves with the level (DC 13 at -1, 15 at 1); -2 is off the level-DC table, so it stays.
  assert.equal(sb.creature_type.knowledge[0].dc, 15);
  assert.equal(weak.creature_type.knowledge[0].dc, 13);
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

test('bad values throw', () => {
  const cases = [
    [T({ operation: 'add_item', target: '$.languages' }), /add_item requires item or name/],
    [T({ operation: 'add_items', target: '$.defense.automatic_abilities' }), /neither item nor source/],
    [T({ operation: 'add_items', target: '$.defense.automatic_abilities', source: "$.abilities[?(@.name=='Nope')]" }), /add_items \(\$.abilities.*no template ability matches filter "Nope"/],
    [T({ operation: 'add_items', target: '$.defense.automatic_abilities', source: '$.sections[*].abilities' }), /no name filter/],
    [T({ operation: 'remove_all_except', target: '$.offense.offensive_actions' }), /movement_type required/],
    [T({ operation: 'add_strike', target: '$.offense.offensive_actions', item: {} }), /item.weapon is required/],
    [T({ operation: 'adjustment', target: '$.defense.ac.value', value: '2' }), /adjustment value is not numeric/],
    [T({ operation: 'adjustment', target: '$.defense.ac', value: 2 }), /cannot adjust a non-number/],
  ];
  for (const [template, error] of cases) assert.throws(() => applyTemplate(tiny(), template), error, String(error));
  assert.throws(() => applyTemplate(tiny(), T(), [{ id: 'c0/e0' }]), /bad selection: selection "c0\/e0" does not exist/);
  assert.throws(() => applyTemplate({ name: 'x' }, ELITE), /no stat_block/);
});

test('templateObject lists where the template changed what explain() can\'t show', () => {
  const elite = templateObject(goblin(), ELITE);
  assert.deepEqual(elite.elsewhere, ['/stat_block/creature_type/knowledge/0/dc', '/stat_block/offense/offensive_actions/0/attack/damage/1', '/stat_block/offense/offensive_actions/1/attack/damage/1']);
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

// hgv6.3's operations, on hand-built creatures: every branch, including those no published template reaches.
const sb = (doc) => doc.stat_block;
const run = (doc, ...effects) => sb(applyTemplate(doc, T(...effects)));

test('replace and raise_to: replace sets the value (and a number in its text); raise_to only goes up', () => {
  assert.deepEqual(run(tiny(), { operation: 'replace', target: '$.defense.ac.value', value: 20 }).defense.ac, { value: 20, text: '20 (25 with shield)' });
  assert.equal(run(tiny(), { operation: 'replace', target: '$.creature_type.level', value: 'x' }).creature_type.level, 'x');
  const trait = T({ operation: 'replace', target: '$.creature_type.level', value: { name: 'Uncommon' } });
  const once = applyTemplate(tiny(), trait);
  once.stat_block.creature_type.level.name = 'changed';
  assert.equal(trait.monster_template.changes[0].effects[0].value.name, 'Uncommon', 'the document gets a copy, not the template\'s own object');
  assert.equal(run(tiny(), { operation: 'raise_to', target: '$.defense.ac.value', value: 18 }).defense.ac.value, 18);
  assert.equal(run(tiny(), { operation: 'raise_to', target: '$.defense.ac.value', value: 12 }).defense.ac.value, 15, 'never down');
  assert.equal(run(tiny(), { operation: 'raise_to', target: '$.defense.ac.value', value: 15 }).defense.ac.text, '15 (25 with shield)', 'equal: untouched');
  assert.throws(() => run(tiny(), { operation: 'raise_to', target: '$.defense.ac.value', value: 'x' }), /raise_to needs a numeric value/);
  assert.deepEqual(run(tiny(), { operation: 'no_op', target: '$.defense.ac.value' }), tiny().stat_block, 'no_op changes nothing');
});

test('size_increment steps the size (clamped) and renames the size trait; bad values throw', () => {
  const doc = () => ({ stat_block: { creature_type: { size: 'Medium', traits: [{ name: 'Medium' }, { name: 'Humanoid' }, 'plain'] } } });
  const grown = run(doc(), { operation: 'size_increment', target: '$.creature_type.size', value: 1 }).creature_type;
  assert.equal(grown.size, 'Large');
  assert.deepEqual(grown.traits, [{ name: 'Large' }, { name: 'Humanoid' }, 'plain']);
  assert.equal(run(doc(), { operation: 'size_increment', target: '$.creature_type.size', value: 9 }).creature_type.size, 'Gargantuan');
  assert.equal(run(doc(), { operation: 'size_increment', target: '$.creature_type.size', value: -9 }).creature_type.size, 'Tiny');
  const top = { stat_block: { creature_type: { size: 'Gargantuan', traits: [{ name: 'Gargantuan' }] } } };
  assert.deepEqual(run(top, { operation: 'size_increment', target: '$.creature_type.size', value: 1 }).creature_type, top.stat_block.creature_type, 'already at the end: unchanged');
  const lower = { stat_block: { creature_type: { size: 'gargantuan', traits: [{ name: 'gargantuan' }] } } };
  assert.deepEqual(run(lower, { operation: 'size_increment', target: '$.creature_type.size', value: 1 }).creature_type, { size: 'Gargantuan', traits: [{ name: 'Gargantuan' }] }, 'as Go: a size in other case is written in the ladder\'s');
  assert.equal(run({ stat_block: { creature_type: { size: 'Small' } } }, { operation: 'size_increment', target: '$.creature_type.size', value: 1 }).creature_type.size, 'Medium', 'no traits list');
  for (const [value, size, err] of [['x', 'Medium', /not numeric/], [1.5, 'Medium', /not a whole number/], [1, 7, /not a string/], [1, 'Colossal', /unknown size/]]) {
    assert.throws(() => run({ stat_block: { creature_type: { size } } }, { operation: 'size_increment', target: '$.creature_type.size', value }), err);
  }
});

test('replace_highest_with: the fastest speed becomes the item, at that speed, unless it already is that kind', () => {
  const speeds = (...m) => ({ stat_block: { offense: { speed: { movement: m } } } });
  const fly = { movement_type: 'fly', name: 'fly', value: 0 };
  const op = (item) => ({ operation: 'replace_highest_with', target: '$.offense.speed.movement', item });
  assert.deepEqual(run(speeds({ value: 25, name: '25 feet' }, { movement_type: 'swim', value: 40 }), op(fly)).offense.speed.movement,
    [{ value: 25, name: '25 feet' }, { movement_type: 'fly', name: 'fly 40 feet', value: 40 }]);
  const flying = speeds({ movement_type: 'FLY', value: 60 });
  assert.deepEqual(run(flying, op(fly)).offense.speed.movement, flying.stat_block.offense.speed.movement, 'already the fastest');
  assert.deepEqual(run(speeds({ value: 'x' }), op(fly)).offense.speed.movement, [{ value: 'x' }], 'no numeric speed');
  assert.deepEqual(run(speeds({ value: 25 }), op({ value: 0 })).offense.speed.movement, [{ value: 25 }], 'an item without movement_type keeps its name');
  assert.deepEqual(run(speeds({ value: 25 }), op('fly')).offense.speed.movement, [{ value: 25 }], 'no item map: nothing');
  assert.deepEqual(run({ stat_block: { offense: { speed: { movement: 5 } } } }, op(fly)).offense.speed.movement, 5, 'not a list');
});

test('replace_one_die: one die of the damage becomes the new type', () => {
  const dmg = (...d) => ({ stat_block: { offense: { offensive_actions: [{ attack: { damage: d } }] } } });
  const op = { operation: 'replace_one_die', target: '$.offense.offensive_actions[*].attack.damage', value: 'fire' };
  const out = (doc) => run(doc, op).offense.offensive_actions[0].attack.damage;
  const fire = (formula) => ({ damage_type: 'fire', formula, subtype: 'attack_damage', type: 'stat_block_section' });
  assert.deepEqual(out(dmg({ formula: '2d8+4', damage_type: 'slashing' }, { formula: '1d6', damage_type: 'acid', persistent: true })),
    [{ formula: '1d8+4', damage_type: 'slashing' }, fire('1d8'), { formula: '1d6', damage_type: 'acid', persistent: true }], 'split off the first 2+ dice entry');
  assert.deepEqual(out(dmg({ formula: '1d6', damage_type: 'piercing' })), [{ formula: '1d6', damage_type: 'piercing' }, fire('1')], 'one die in all: a flat 1');
  assert.deepEqual(out(dmg({ formula: '1d6', damage_type: 'piercing' }, { formula: '1d4', damage_type: 'cold' })),
    [{ formula: '1d6', damage_type: 'piercing' }, { formula: '1d4', damage_type: 'fire' }], 'no entry has 2 dice: the last one changes type');
  assert.deepEqual(out(dmg({ formula: '2d6', damage_type: 'fire' })), [{ formula: '2d6', damage_type: 'fire' }], 'already all fire');
  assert.deepEqual(out(dmg({ formula: '5', damage_type: 'bludgeoning' }, { formula: '1d4', damage_type: 'fire', splash: true })),
    [{ formula: '5', damage_type: 'bludgeoning' }, { formula: '1d4', damage_type: 'fire', splash: true }], 'no dice outside riders');
  assert.equal(out(dmg()), undefined, 'as Go, a wildcard target left an empty list is dropped');
  assert.deepEqual(out(dmg({ formula: '1d6', damage_type: 'piercing' }, { formula: '1d6', damage_type: 'acid', persistent: true })),
    [{ formula: '1d6', damage_type: 'piercing' }, { formula: '1d6', damage_type: 'acid', persistent: true }, fire('1')], 'a persistent die is not counted: one die in all');
  assert.throws(() => run(dmg({ formula: '1d6' }), { ...op, value: 3 }), /value must be a string/);
});

test('set_reach: a number lowers Reach above it; {baseline, notable} also gives melee Strikes without Reach one', () => {
  const strikes = () => ({ stat_block: { offense: { offensive_actions: [
    { attack: { attack_type: 'melee', traits: [{ name: 'Reach', value: '15 feet' }, { name: 'Agile' }] } },
    { attack: { attack_type: 'melee', traits: [{ name: 'Reach', value: '5 feet' }] } },
    { attack: { attack_type: 'melee' } },
    { attack: { attack_type: 'ranged', traits: [{ name: 'Reach', value: 'far' }] } },
  ] } } });
  const target = '$.offense.offensive_actions[*].attack';
  const traits = (out) => out.offense.offensive_actions.map((a) => a.attack.traits);
  assert.deepEqual(traits(run(strikes(), { operation: 'set_reach', target, value: 10 })),
    [[{ name: 'Reach', value: '10 feet' }, { name: 'Agile' }], [{ name: 'Reach', value: '5 feet' }], undefined, [{ name: 'Reach', value: '10 feet' }]]);
  const reach = { name: 'Reach', type: 'trait' };
  assert.deepEqual(traits(run(strikes(), { operation: 'set_reach', target, value: { baseline: 5, notable: 10 }, item: reach })),
    [[{ name: 'Reach', value: '10 feet' }, { name: 'Agile' }], [{ name: 'Reach', value: '5 feet' }], [{ name: 'Reach', type: 'trait', value: '5 feet' }], [{ name: 'Reach', value: 'far' }]]);
  assert.throws(() => run(strikes(), { operation: 'set_reach', target, value: 'x' }), /value must be numeric/);
  assert.throws(() => run(strikes(), { operation: 'set_reach', target, value: { baseline: 5 } }), /value must be numeric/);
  assert.throws(() => run(strikes(), { operation: 'set_reach', target, value: { baseline: 5, notable: 10 } }), /requires item/);
});

test('value_from: a path, a divisor rounded down to 5 feet, max/min, the level tables, and a minimum', () => {
  const doc = () => ({ stat_block: {
    creature_type: { level: 5 },
    statistics: { skills: [{ value: 9 }, { value: 14 }, { value: 'x' }] },
    offense: { speed: { movement: [{ movement_type: 'walk', value: 35 }] } },
    defense: { ac: { value: 20 } },
  } });
  const set = (value_from, extra = {}) => run(doc(), { operation: 'replace', target: '$.defense.ac.value', value_from, ...extra }).defense.ac.value;
  assert.equal(set('$.creature_type.level'), 5);
  assert.equal(set('$.offense.speed.movement[?(@.movement_type == "walk")].value / 2'), 15);
  assert.equal(set('$.statistics.skills[*].value | max'), 14);
  assert.equal(set('$.statistics.skills[*].value | min'), 9);
  assert.equal(set('$.statistics.skills[*].value | max / 2'), 5);
  assert.deepEqual(['high_for_level', 'extreme_for_level', 'high_spell_dc_for_level', 'extreme_spell_dc_for_level', 'high_spell_attack_for_level', 'extreme_spell_attack_for_level']
    .map((op) => set(`$.creature_type.level | ${op}`)), [13, 16, 22, 26, 14, 18]);
  assert.equal(set('$.creature_type.level', { minimum: 8 }), 8);
  assert.equal(set('$.missing', { minimum: 3 }), 3, 'missing, with a minimum: the minimum');
  assert.equal(set('$.missing'), 20, 'missing: skipped');
  assert.equal(set('$.statistics.skills[?(@.value == "x")].value / 2'), 20, 'not a number: skipped');
  assert.equal(set('$.statistics.skills[*].name | max'), 20, 'no numbers: skipped');
  assert.deepEqual(set('$.creature_type'), { level: 5 }, 'a plain path to a non-number gives it as it is');
  const each = run(doc(), { operation: 'replace', target: '$.statistics.skills[*].value', value_from: '$.creature_type.level | high_for_level' }).statistics.skills;
  assert.deepEqual(each.map((x) => x.value), [13, 13, 13], 'on a wildcard target, every element');
  const skipped = run(doc(), { operation: 'replace', target: '$.statistics.skills[*].value', value_from: '$.missing' }).statistics.skills;
  assert.deepEqual(skipped.map((x) => x.value), [9, 14, 'x'], 'on a wildcard target, a missing source skips each element');
  assert.throws(() => set('$.creature_type.level / 0'), /invalid divisor/);
  assert.throws(() => set('$.missing | max / 0'), /invalid divisor/, 'checked before the path, as Go');
  assert.throws(() => set('$.creature_type.level | median'), /unknown value_from operator/);
  const low = { stat_block: { ...doc().stat_block, creature_type: { level: 40 } } };
  assert.equal(run(low, { operation: 'replace', target: '$.defense.ac.value', value_from: '$.creature_type.level | high_for_level' }).defense.ac.value, 45, 'past 24: the level 24 row');
  const speed = { stat_block: { ...doc().stat_block, speed: { movement: [{ movement_type: 'walk', name: '25 feet', value: 25 }] } } };
  assert.deepEqual(run(speed, { operation: 'add_item', target: '$.speed.movement', value_from: '$.speed.movement[*].value | max / 2', minimum: 15, item: { movement_type: 'swim' } }).speed.movement[1],
    { movement_type: 'swim', name: 'swim 15 feet', value: 15 }, 'into an item: its value, and a speed named for it');
});

test('filters on a field: == != > < >= <=, numbers or strings, quoted with escapes', () => {
  const doc = () => ({ stat_block: { statistics: { skills: [{ name: "Lore 'x'", value: 9 }, { name: 'Stealth', value: 14 }, { name: 'Odd' }] } } });
  const bumped = (filter) => run(doc(), { operation: 'adjustment', target: `$.statistics.skills[?(${filter})].value`, value: 1 })
    .statistics.skills.map((x) => x.value);
  assert.deepEqual(bumped('@.value == 9'), [10, 14, undefined]);
  assert.deepEqual(bumped('@.value == x'), [9, 14, undefined], 'not a number: no match');
  assert.deepEqual(bumped('@.name != "Stealth"'), [10, 14, undefined], 'Odd has no value to adjust');
  assert.deepEqual(bumped('@.value > 9'), [9, 15, undefined]);
  assert.deepEqual(bumped('@.value < 14'), [10, 14, undefined]);
  assert.deepEqual(bumped('@.value >= 9'), [10, 15, undefined]);
  assert.deepEqual(bumped('@.value <= 9'), [10, 14, undefined]);
  assert.deepEqual(bumped("@.name == 'Lore \\'x\\''"), [10, 14, undefined], 'a backslash escape in quotes');
  assert.deepEqual(bumped('@.name > 3'), [9, 14, undefined], 'a string never compares');
  assert.deepEqual(bumped('@.name.first == 3'), [9, 14, undefined], 'a path through a non-map');
  assert.deepEqual(bumped('@.value'), [9, 14, undefined], 'no operator');
  assert.deepEqual(bumped('@ == 3'), [9, 14, undefined], 'a plain value filter on maps');
});

test('templateObject sets a Speed the template takes below the 5-foot penalty floor, so explain resolves to it', () => {
  const doc = goblin();
  doc.stat_block.offense.speed.movement = [{ movement_type: 'walk', name: '10 feet', value: 10 }, { movement_type: 'swim', name: 'swim 40 feet', value: 40 }];
  const slow = (value) => T({ operation: 'adjustment', target: "$.offense.speed.movement[?(@.movement_type=='walk')].value", value });
  const speedEffects = (t) => templateObject(doc, t).effects.filter((e) => e.target.startsWith('speed.'));
  assert.deepEqual(speedEffects(slow(-10)), [{ target: 'speed.walk', op: 'set', value: 0 }], 'as Go: 10 - 10 is 0, below the floor');
  assert.deepEqual(speedEffects(slow(-5)), [{ target: 'speed.walk', value: -5 }], 'at the floor: an ordinary modifier');
  const crawl = goblin();
  crawl.stat_block.offense.speed.movement = [{ movement_type: 'walk', name: '3 feet', value: 3 }];
  const crawlEffects = (value) => templateObject(crawl, slow(value)).effects.filter((e) => e.target.startsWith('speed.'));
  assert.deepEqual(crawlEffects(-1), [{ target: 'speed.walk', op: 'set', value: 2 }], 'already under 5 feet: its floor is its own 3');
  assert.deepEqual(crawlEffects(5), [{ target: 'speed.walk', value: 5 }], 'raised: an ordinary modifier');
  assert.equal(load(convertCreature(doc), templateObject(doc, slow(-10))).resolve('speed.walk'), 0);
  assert.equal(load(convertCreature(doc), templateObject(doc, slow(-10)), condition('encumbered')).resolve('speed.walk'), 0, 'a later penalty: the floor is now 0');
  assert.equal(load(convertCreature(doc), templateObject(doc, slow(-5)), condition('encumbered')).resolve('speed.walk'), 5, 'unset: still floored at 5');
});

// hgv6.4's list operations and the undead strip.
test('add_item: a speed of a type already there only raises it; a name already there only raises its value', () => {
  const doc = () => ({ stat_block: { speed: [{ movement_type: 'swim', name: 'swim 20 feet', value: 20 }], skills: [{ name: 'Athletics', value: 5 }], languages: ['Common'], abilities: [] } });
  const add = (target, eff) => run(doc(), { operation: 'add_item', target, ...eff });
  assert.deepEqual(add('$.speed', { item: { movement_type: 'Swim', value: 30 } }).speed, [{ movement_type: 'swim', name: 'swim 30 feet', value: 30 }]);
  assert.deepEqual(add('$.speed', { item: { movement_type: 'swim', value: 10 } }).speed, doc().stat_block.speed, 'a slower one: nothing');
  assert.equal(add('$.speed', { item: { movement_type: 'fly', value: 10, name: 'fly 10 feet' } }).speed.length, 2);
  assert.deepEqual(add('$.skills', { item: { name: 'athletics', value: 7 } }).skills, [{ name: 'Athletics', value: 7 }]);
  assert.deepEqual(add('$.skills', { item: { name: 'Athletics', value: 3 } }).skills, [{ name: 'Athletics', value: 5 }]);
  assert.deepEqual(add('$.languages', { name: 'common' }).languages, ['Common'], 'a name already there: nothing');
  assert.deepEqual(add('$.languages', { name: 'Necril' }).languages, ['Common', 'Necril'], 'a name joins a list of strings as one');
  assert.deepEqual(add('$.skills', { name: 'Stealth' }).skills.at(-1), { name: 'Stealth' }, 'or a list of items as an item');
  assert.deepEqual(add('$.abilities', { name: 'Grab' }).abilities, ['Grab'], 'an empty list takes a string');
});

test('add_item and add_items: a Strike is already there only if name and weapon match; every Strike is Melee or Ranged (ph0y)', () => {
  const strike = (name, weapon) => ({ name, attack: { name, attack_type: name.toLowerCase(), ...(weapon ? { weapon } : {}) } });
  const ability = (name) => ({ name, ability: { name } });
  const cases = [
    [[strike('Melee', 'jaws')], strike('Melee', 'stinger'), 2],
    [[strike('Melee', 'jaws')], strike('Melee', 'jaws'), 1],
    [[strike('Melee', 'jaws')], strike('melee', 'Jaws'), 1],
    [[strike('Ranged', 'stinger')], strike('Melee', 'stinger'), 2],
    [[ability('Melee')], strike('Melee', 'stinger'), 2],
    [[strike('Melee', 'jaws')], ability('Melee'), 1],
    [[strike('Melee')], strike('Melee', ''), 1],
  ];
  for (const operation of ['add_item', 'add_items']) {
    for (const [have, item, n] of cases) {
      const got = run({ stat_block: { offense: { offensive_actions: JSON.parse(JSON.stringify(have)) } } }, { operation, target: '$.offense.offensive_actions', item });
      assert.equal(got.offense.offensive_actions.length, n, `${operation}: ${JSON.stringify(have)} + ${JSON.stringify(item)}`);
    }
  }
});

test('add_item: a resistance keeps its own exceptions; only the highest counts (ovqs)', () => {
  const r = (value, ...except) => ({ name: 'physical', subtype: 'resistance', value, ...(except.length ? { modifiers: except.map((name) => ({ name })) } : {}) });
  const add = (have, item) => run({ stat_block: { res: have } }, { operation: 'add_item', target: '$.res', item }).res;
  assert.deepEqual(add([r(3, 'except silver')], r(5)), [r(5)], 'unconditional and higher: replaces it, exceptions and all');
  assert.deepEqual(add([r(5, 'except silver')], r(3)), [r(5, 'except silver'), r(3)], 'unconditional but lower: both');
  assert.deepEqual(add([r(3, 'except silver')], r(5, 'Except Silver')), [r(5, 'except silver')], 'the same exceptions: raised');
  assert.deepEqual(add([r(3, 'except adamantine')], r(5, 'except silver')), [r(3, 'except adamantine'), r(5, 'except silver')], 'different exceptions: both');
  assert.deepEqual(add([r(5)], r(5, 'except silver')), [r(5)], 'an unconditional one already as high: nothing');
  assert.deepEqual(add([r(5)], r(3)), [r(5)], 'lower: nothing');
  assert.deepEqual(add([r(2, 'except silver'), r(4, 'except fire')], r(3)), [r(4, 'except fire'), r(3)]);
  const ghost = r(15, 'except force, ghost touch, or spirit; double resistance vs. non-magical');
  assert.deepEqual(add([ghost], r(15)), [ghost, r(15)], 'not a plain exception: it stays beside the new one');
  assert.deepEqual(add([r(5, 'see Energy Ward')], r(10)), [r(5, 'see Energy Ward'), r(10)], 'nor a pointer to an ability');
  assert.deepEqual(add([r(3), r(5, 'except silver')], r(7)), [r(7)], 'raised, then it drops what it now covers (stacked templates)');
  assert.deepEqual(add([r(5), r(3, 'except silver')], r(4, 'except silver')), [r(5), r(3, 'except silver')], 'covered before any raise');
  assert.deepEqual(add([r(3, 'except adamantine'), r(7, 'except silver')], r(5)), [r(7, 'except silver'), r(5)]);
  assert.deepEqual(add([r(5, 'except silver')], r(5)), [r(5)], 'an equal value covers');
  const fire = { name: 'fire', subtype: 'resistance', value: 5 };
  assert.deepEqual(add([r(3), fire], r(7)), [r(7), fire], 'other names untouched');
  assert.deepEqual(add(['physical'], r(5)), ['physical'], 'a string of that name: nothing, as before');
  const w = (value, ...except) => ({ ...r(value, ...except), name: 'silver', subtype: 'weakness' });
  assert.deepEqual(add([w(5, 'except fire')], w(10)), [w(10)], 'a weakness alike');
  const bare = (have, value) => run({ stat_block: { res: have } }, { operation: 'add_item', target: '$.res', name: 'physical', item: { subtype: 'resistance', value } }).res;
  assert.deepEqual(bare([r(3, 'except silver')], 5), [{ subtype: 'resistance', value: 5 }], 'named by eff.name: covers under that name (as Go)');
  assert.deepEqual(bare([r(5)], 3), [r(5)], 'and is covered under it');
  assert.deepEqual(add([r(3, 'except b', 'except a')], r(5, 'except a', 'except b')), [r(5, 'except b', 'except a')], 'modifier order: one set');
  const noValue = { name: 'physical', subtype: 'resistance', modifiers: [{ name: 'except silver' }] };
  assert.deepEqual(add([noValue], r(7)), [noValue, r(7)], 'an excepted entry with no value stays beside it (as Go)');
  assert.deepEqual(add([{ name: 'physical', subtype: 'resistance' }], r(7)), [{ name: 'physical', subtype: 'resistance' }], 'no value to raise: as before');
});

test('remove_item, remove_all_except and add_modifier', () => {
  const doc = () => ({ stat_block: { list: ['Grab', { name: 'Grab' }, { name: 'grab' }, 3, {}], speed: [{ movement_type: 'walk' }, { movement_type: 'Fly' }, 'x'] } });
  assert.deepEqual(run(doc(), { operation: 'remove_item', target: '$.list', name: 'Grab' }).list, [{ name: 'grab' }, 3, {}], 'by exact name');
  assert.deepEqual(run(doc(), { operation: 'remove_all_except', target: '$.speed', movement_type: 'fly' }).speed, [{ movement_type: 'Fly' }]);
  assert.deepEqual(run(doc(), { operation: 'add_modifier', target: '$.mods', modifier: { name: 'x' } }).mods, undefined, 'a missing list: nothing to resolve');
  assert.deepEqual(run(doc(), { operation: 'add_modifier', target: '$.list', modifier: { name: 'x' } }).list.at(-1), { name: 'x' });
});

test('add_strike: copies the weakest melee Strike, its first damage only, unless the weapon is already there', () => {
  const strike = (weapon, formula, type = 'melee') => ({ attack: { attack_type: type, weapon, traits: [{ name: 'agile' }], damage: [{ formula, damage_type: 'slashing', persistent: true }, { formula: '1d6', damage_type: 'fire' }] } });
  const doc = (...s) => ({ stat_block: { offense: { offensive_actions: s } } });
  const add = (d, item) => run(d, { operation: 'add_strike', target: '$.offense.offensive_actions', item }).offense.offensive_actions;
  const out = add(doc(strike('greataxe', '2d12+4'), strike('claw', '2d6+4'), strike('bow', '1d4', 'ranged')), { weapon: 'jaws', damage_type: 'piercing', traits: ['unarmed', { name: 'reach', value: '10 feet' }] });
  assert.deepEqual(out.at(-1).attack, { attack_type: 'melee', weapon: 'jaws', traits: [{ name: 'unarmed', type: 'stat_block_section' }, { name: 'reach', value: '10 feet', type: 'stat_block_section' }],
    damage: [{ damage_type: 'piercing', formula: '2d6+4', persistent: true, subtype: 'attack_damage', type: 'stat_block_section' }] });
  assert.equal(add(doc(strike('snake fangs', '1d6')), { weapon: 'fangs' }).length, 1, 'fangs: already there as a word');
  assert.equal(add(doc(strike('clan dagger', '1d6')), { weapon: 'fangs', skip_if_weapons: ['clan dagger'] }).length, 1);
  assert.equal(add(doc(strike('fangsword', '1d6')), { weapon: 'fangs' }).length, 2, 'not part of a word');
  assert.equal(add(doc(strike('bow', '1d6', 'ranged')), { weapon: 'fangs' }).length, 1, 'no melee Strike: nothing');
});

// e9zx7: Mana Wastes Mutant (Impossible Lands p. 332-333; the rules as pm-masterwork-tools read them, PFSRD2-Parser-03mm).
const REACH = { name: 'Reach', type: 'trait' };
const melee = (weapon, formula, traits = [], b = 20) => {
  const step = traits.some((t) => t.name === 'Agile') ? 4 : 5;
  const shown = `+${b - step}/+${b - 2 * step}`;
  return { attack: { attack_type: 'melee', weapon, traits, bonus: { bonuses: [b, b - step, b - 2 * step], link: { name: shown, alt: shown } }, damage: [{ formula, damage_type: 'slashing' }, { formula: '1d6', damage_type: 'fire' }] } };
};
const AGILE = { name: 'Agile' };
const withStrikes = (...s) => ({ stat_block: { defense: { hitpoints: [{ hp: 305 }] }, offense: { offensive_actions: s } } });
const strikeOp = (item) => ({ operation: 'add_strike', target: '$.offense.offensive_actions', item });
const MAW = strikeOp({ weapon: 'maw', damage_type: 'piercing', traits: ['Unarmed'], copy: 'highest' });
const GRAB = { effect: 'Grab', subtype: 'attack_damage', type: 'stat_block_section' };
const TENTACLE = strikeOp({ weapon: 'tentacle', damage_type: 'bludgeoning', traits: ['Agile', 'Unarmed'], copy: 'agile', extra_damage: [GRAB] });
const LONGER = { operation: 'increase_reach', target: '$.offense.offensive_actions[*].attack', value: 5, item: REACH };
const lastStrike = (doc, ...effects) => run(doc, ...effects).offense.offensive_actions.at(-1).attack;

test('add_strike copy: the most damaging melee Strike or the most damaging agile one, first of equals, with its own multiple attack penalty', () => {
  const doc = () => withStrikes(melee('claw', '2d6+6', [AGILE], 21), melee('axe', '2d12+6', [], 20), melee('pick', '2d12+6', [], 17), melee('tail', '2d8+6', [AGILE], 19),
    { attack: { ...melee('bow', '9d12').attack, attack_type: 'ranged' } });
  const maw = lastStrike(doc(), MAW);
  assert.deepEqual([maw.weapon, maw.damage, maw.bonus], ['maw', [{ damage_type: 'piercing', formula: '2d12+6', subtype: 'attack_damage', type: 'stat_block_section' }], { bonuses: [20, 15, 10], link: { name: '+15/+10', alt: '+15/+10' } }], 'the axe, before the pick');
  const tentacle = lastStrike(doc(), TENTACLE);
  assert.deepEqual([tentacle.damage.map((d) => d.formula ?? d.effect), tentacle.damage[0].damage_type, tentacle.bonus.bonuses], [['2d8+6', 'Grab'], 'bludgeoning', [19, 15, 11]], 'the tail in full, then Grab');
  // From agile to not, and from not to agile, below 0 too.
  assert.deepEqual(lastStrike(withStrikes(melee('claw', '1d6', [AGILE], 12)), MAW).bonus, { bonuses: [12, 7, 2], link: { name: '+7/+2', alt: '+7/+2' } });
  const cut = lastStrike(withStrikes(melee('axe', '2d8+9', [], 5)), TENTACLE);
  assert.deepEqual([cut.damage[0].formula, cut.bonus], ['2d8+4', { bonuses: [5, 1, -3], link: { name: '+1/-3', alt: '+1/-3' } }]);
  for (const op of [MAW, TENTACLE]) {
    assert.equal(run(withStrikes({ attack: { ...melee('bow', '1d8').attack, attack_type: 'ranged' } }), op).offense.offensive_actions.length, 1, 'no melee Strike: nothing');
    assert.equal(run(withStrikes(melee('maw', '1d8'), melee('tentacle', '1d8')), op).offense.offensive_actions.length, 2, 'there already');
  }
  assert.equal(TENTACLE.item.extra_damage[0], GRAB);
  assert.deepEqual(lastStrike(withStrikes(melee('claw', '1d6', [AGILE])), strikeOp({ weapon: 'fist' })).bonus.bonuses, [20, 16, 12], 'no copy: the source\'s penalties, as before');
  assert.throws(() => run(withStrikes(melee('maw', '1d8')), strikeOp({ weapon: 'maw', copy: 'lowest' })), /item.copy is not/, 'even where the Strike is there already');
  assert.throws(() => run(doc(), strikeOp({ weapon: 'maw', copy: 'lowest' })), /item.copy is not highest or agile/);
  assert.throws(() => run(doc(), strikeOp({ weapon: 'maw', extra_damage: ['Grab'] })), /item.extra_damage is not a list/);
});

test('add_strike copy agile, with no agile Strike: three-quarters of the most damaging one', () => {
  const cut = (formula) => lastStrike(withStrikes(melee('axe', formula)), TENTACLE).damage[0].formula;
  const cases = { '2d8+9': '2d8+4', '2d12': '2d8', '3d4': '2d4', '1d4': '1d4', '1d12': '1d8', '1d6+1': '1d4', '2d12+12': '2d12+5', '3d10+15': '3d10+7', '1d20': '1d12+1', '4d4': '3d4', '1d6-1': '1d4', '1d4-1': '1d4-1', '1d6-3': '1d6-3', '1d6-2': '1d6-2', 10: '7', 1: '1', 0: '0' };
  assert.deepEqual(Object.fromEntries(Object.keys(cases).map((f) => [f, cut(f)])), Object.fromEntries(Object.entries(cases)));
});

test('increase_reach: every melee Strike; no number is 10 feet, no Reach trait 5; text after the number stays', () => {
  const values = [{ ...REACH, value: '10 feet' }, { ...REACH, value: '0 feet' }, REACH, { ...REACH, value: null }, { ...REACH, value: '10' }, { ...REACH, value: '10 feet [with wild morph]' }];
  const doc = withStrikes(...values.map((t, i) => melee(`arm ${i}`, '1d8', [AGILE, t])), melee('fist', '1d4', [AGILE]), { attack: { attack_type: 'melee', weapon: 'horn' } },
    { attack: { attack_type: 'ranged', weapon: 'bow', traits: [] } }, { ability: { name: 'Grab', text: 'a foe within its reach' } });
  const out = run(doc, LONGER).offense.offensive_actions;
  assert.deepEqual(out.slice(0, 8).map((w) => w.attack.traits.find((t) => t.name === 'Reach').value), ['15 feet', '5 feet', '15 feet', '15 feet', '15 feet', '15 feet [with wild morph]', '10 feet', '10 feet']);
  assert.deepEqual(out.slice(8), doc.stat_block.offense.offensive_actions.slice(8), 'ranged Strikes and abilities stay');
  assert.equal(REACH.value, undefined, 'the template\'s own trait is not written to');
  for (const [more, error] of [[{ value: 'far' }, /not a whole number of feet/], [{ value: 0 }, /not a whole number of feet/], [{ item: undefined }, /requires item/]]) assert.throws(() => run(doc, { ...LONGER, ...more }), error);
  const heard = [];
  applyTemplate(withStrikes(melee('arm', '1d8', [{ ...REACH, value: 'long' }])), T(LONGER), [], { warn: (m) => heard.push(m) });
  assert.match(heard.join(), /a Reach of "long" has no number/);
});

test('a Strike picked after a longer reach gets it too: the picks\' order changes nothing but the Strikes\' own', () => {
  const doc = () => withStrikes(melee('battle axe', '2d12+12', [{ ...REACH, value: '5 feet' }]));
  const sorted = (sb0) => sb0.offense.offensive_actions.map((w) => w.attack).sort((a, b) => (a.weapon < b.weapon ? -1 : 1));
  // In one choice, and in two, in every order; the patch document's creature too.
  const option = (e) => ({ name: e.item.weapon ?? 'Hulking Form', effects: [e] });
  const select = (...es) => ({ operation: 'select', target: '$.offense.offensive_actions', selection: { options: es.map(option) } });
  const one = T(select(MAW, TENTACLE, LONGER));
  const want = sorted(applyTemplate(doc(), one, [{ id: 'c0/e0', option_indices: [0, 1, 2] }]).stat_block);
  assert.deepEqual(want.map((a) => [a.weapon, a.traits.find((t) => t.name === 'Reach').value, a.damage[0].formula]), [['battle axe', '10 feet', '2d12+12'], ['maw', '10 feet', '2d12+12'], ['tentacle', '10 feet', '2d12+5']]);
  for (const order of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) {
    assert.deepEqual(sorted(applyTemplateResult(doc(), one, [{ id: 'c0/e0', option_indices: order }]).creature.stat_block), want, String(order));
  }
  const two = T(select(MAW, LONGER), select(TENTACLE));
  for (const ids of [['c0/e0', 'c0/e1'], ['c0/e1', 'c0/e0']]) {
    assert.deepEqual(sorted(applyTemplate(doc(), two, ids.map((id) => ({ id, option_indices: id === 'c0/e0' ? [1, 0] : [0] }))).stat_block), want, String(ids));
  }
  const only = run(doc(), { ...LONGER, target: "$.offense.offensive_actions[?(@.attack.weapon=='battle axe')].attack" }, MAW).offense.offensive_actions.at(-1).attack;
  assert.equal(only.traits.some((t) => t.name === 'Reach'), false, 'a longer reach on one Strike is that Strike\'s');
});

test('a tentacle cut from a very weak Strike never beats it, so the maw is the same in either order; HP on hitpoints[0] leaves other entries alone', () => {
  for (const effects of [[MAW, TENTACLE], [TENTACLE, MAW]]) {
    const template = T(...effects.map((e) => ({ operation: 'select', target: e.target, selection: { options: [{ name: e.item.weapon, effects: [e] }] } })));
    const strikes = applyTemplate(withStrikes(melee('mandibles', '1d4-1')), template, [0, 1].map((i) => ({ id: `c0/e${i}`, option_indices: [0] }))).stat_block.offense.offensive_actions;
    assert.deepEqual(Object.fromEntries(strikes.map((w) => [w.attack.weapon, w.attack.damage[0].formula])), { mandibles: '1d4-1', maw: '1d4-1', tentacle: '1d4-1' }, effects[0].item.weapon);
  }
  const hydra = { stat_block: { defense: { hitpoints: [{ hp: 90 }, { name: 'head', hp: 15 }] } } };
  assert.deepEqual(run(hydra, { operation: 'adjustment', target: '$.defense.hitpoints[0].hp', value_from: '$.defense.hitpoints[0].hp | max * 0.1' }).defense.hitpoints.map((h) => h.hp), [99, 15]);
});

test('value_from "| max * N": an exact fraction, rounded down, at least 1', () => {
  const hp = (now, factor = '0.1') => { const d = withStrikes(); d.stat_block.defense.hitpoints[0].hp = now; return run(d, { operation: 'adjustment', target: '$.defense.hitpoints[*].hp', value_from: `$.defense.hitpoints[*].hp | max * ${factor}` }).defense.hitpoints[0].hp - now; };
  assert.deepEqual([305, 45, 30, 9, 1].map((n) => hp(n)), [30, 4, 3, 1, 1]);
  assert.equal(hp(100, '0.29'), 29);
  for (const bad of ['x', '0', '0.1 + 2']) assert.throws(() => hp(10, bad), /invalid (factor|offset) in value_from/);
});

// kgnp (Devon, 2026-12-27): an undead template keeps the base's creature types; it adds undead and drops none.
test('the undead strip: a living base keeps its creature types and loses its living-body abilities, not what the template adds', () => {
  const trait = (name, classes = []) => ({ name, classes });
  const base = (traits, extra = {}) => ({ stat_block: {
    creature_type: { traits, creature_types: traits.map((t) => t.name) },
    defense: { automatic_abilities: [{ name: 'Stench', traits: [{ name: 'aura' }, { name: 'olfactory' }] }, { name: 'Ferocity' }] },
    offense: { offensive_actions: [{ ability: { name: 'Swallow Whole' } }, { ability: { name: 'Putrid Plague', traits: ['disease'] } }] },
    interaction_abilities: [{ name: 'Hold Breath' }, 'odd'],
    ...extra } });
  const undead = (name) => ({ operation: 'add_item', target: '$.creature_type.traits', item: { name } });
  const human = base([trait('Humanoid', ['creature_type']), trait('Human')]);
  const ghoul = run(human, undead('Undead'));
  assert.deepEqual(ghoul.creature_type.traits.map((t) => t.name), ['Humanoid', 'Human', 'Undead'], 'creature type and ancestry stay');
  assert.deepEqual(ghoul.creature_type.creature_types, ['Humanoid', 'Human']);
  assert.deepEqual(ghoul.defense.automatic_abilities.map((a) => a.name), ['Ferocity']);
  assert.deepEqual(ghoul.offense.offensive_actions.map((a) => a.ability.name), ['Swallow Whole'], 'only a skeleton loses Swallow Whole');
  assert.deepEqual(ghoul.interaction_abilities, ['odd']);
  const bones = run(human, undead('Undead'), { operation: 'add_item', target: '$.creature_type.traits', item: { name: 'Skeleton' } });
  assert.deepEqual(bones.offense.offensive_actions, []);
  const already = base([trait('Undead', ['creature_type']), trait('Humanoid', ['creature_type'])]);
  assert.deepEqual(run(already, { operation: 'no_op', target: '$.x' }).creature_type.traits.length, 2, 'an undead base: no strip');
});

test('add_items: by name, the whole pool (senses, by category only, to special_senses), a section, or an ability-only template by category', () => {
  const pool = [{ name: 'Darkvision' }, { name: 'Grab', ability_category: 'offensive' }, { name: 'Ferocity' }, { name: 'Spiritsense', ability_category: 'special_sense' }];
  const tpl = (effects, extra = {}) => ({ name: 'T', monster_template: { changes: [{ effects, abilities: pool }] }, ...extra });
  const sensed = () => ({ ...tiny(), stat_block: { ...tiny().stat_block, senses: {} } });
  const go = (effects, extra) => sb(applyTemplate(sensed(), tpl(effects, extra)));
  assert.throws(() => applyTemplate(tiny(), tpl([{ operation: 'add_items', target: '$.defense.automatic_abilities', source: '$.abilities' }])), /special_senses" does not resolve/, 'no senses at all: as Go, an error');
  const auto = (source) => ({ operation: 'add_items', target: '$.defense.automatic_abilities', source });
  assert.deepEqual(go([auto("$.abilities[?(@.name=='ferocity')]")]).defense.automatic_abilities, [{ name: 'Ferocity' }]);
  const all = go([auto('$.abilities')]);
  assert.deepEqual(all.defense.automatic_abilities.map((a) => a.name), ['Darkvision', 'Grab', 'Ferocity'], 'u07x: a sense\'s name without its category is no sense');
  assert.deepEqual(all.senses.special_senses.map((a) => [a.name, a.subtype, a.ability_type]), [['Spiritsense', 'ability', 'special_sense']], 'shaped as schema 1.4 abilities at the end');
  const twice = go([auto('$.abilities'), auto("$.abilities[?(@.name=='FEROCITY')]")]);
  assert.equal(twice.defense.automatic_abilities.length, 3, 'a name already there is not added again');
  const off = go([{ operation: 'add_items', target: '$.offense.offensive_actions', source: "$.abilities[?(@.name=='Grab')]" }]).offense.offensive_actions.at(-1);
  assert.deepEqual(off, { name: 'Grab', ability: { name: 'Grab', ability_category: 'offensive' }, offensive_action_type: 'ability', subtype: 'offensive_action', type: 'stat_block_section' });
  const sections = [{ name: 'Family', sections: [{ name: 'Basic Abilities', abilities: [{ name: 'Slow' }] }] }];
  assert.deepEqual(go([auto("$.sections[?(@.name=='Family')].sections[?(@.name=='Basic Abilities')].abilities")], { sections }).defense.automatic_abilities, [{ name: 'Slow' }]);
  assert.throws(() => go([auto("$.sections[?(@.name=='Other')].abilities")], { sections }), /matched no abilities/);
  const hp = { ...tiny(), stat_block: { ...tiny().stat_block, senses: {}, defense: { hitpoints: [{ hp: 1 }, { hp: 2 }] } } };
  const only = sb(applyTemplate(hp, { name: 'A', monster_template: { abilities: [{ name: 'Negative Healing', ability_category: 'hp_automatic' }, { name: 'Scent' }, { name: 'Odd', ability_category: 'unknown' }] } }));
  assert.deepEqual(only.defense.hitpoints.map((h) => h.automatic_abilities), [[{ name: 'Negative Healing', ability_category: 'hp_automatic' }], [{ name: 'Negative Healing', ability_category: 'hp_automatic' }]]);
  assert.notEqual(only.defense.hitpoints[0].automatic_abilities[0], only.defense.hitpoints[1].automatic_abilities[0], 'each place its own copy');
  assert.equal(only.senses.special_senses, undefined, 'u07x: Scent with no category is no sense');
  assert.deepEqual(only.defense.automatic_abilities.map((a) => a.name), ['Scent', 'Odd'], 'no category or an unknown one: automatic');
});

test('set_tradition_skill: each spell tradition\'s skill takes the value, added if missing', () => {
  const caster = (...traditions) => ({ stat_block: { offense: { offensive_actions: traditions.map((t) => ({ spells: { spell_tradition: t } })) }, statistics: { skills: [{ name: 'arcana', value: 3 }] } } });
  const set = (doc, target = '$.statistics.skills') => run(doc, { operation: 'set_tradition_skill', target, value: 20 }).statistics;
  assert.deepEqual(set(caster('Arcane', 'primal', 'elemental')).skills, [{ name: 'arcana', value: 20 }, { name: 'Nature', value: 20, subtype: 'skill', type: 'stat_block_section' }]);
  assert.deepEqual(set(caster(), '$.statistics.more'), caster().stat_block.statistics, 'no tradition: the list made for it goes');
});

test('selections: options by index, a default, max, a bundle, a bare named option, choose_skill, and spell swaps', () => {
  const sel = (selection, target = '$.defense.automatic_abilities') => ({ operation: 'select', target, selection });
  const tpl = (...effects) => ({ name: 'S', monster_template: { changes: [{ change_category: 'c', effects, abilities: [{ name: 'Official Bully', text: 'Gains the chosen skill.' }] }] } });
  const doc = () => ({ stat_block: { defense: { automatic_abilities: [] }, offense: { offensive_actions: [{ spells: { spell_list: [{ level: 1, spells: [{ name: 'fear', count: 2 }] }, { level: 1, cantrips: true, spells: [{ name: 'daze' }] }] } }] } } });
  const auto = (t, s, x) => applyTemplate(doc(), t, s, x).stat_block.defense.automatic_abilities.map((a) => a.name);
  const opts = { options: [{ name: 'Grab' }, { effects: [{ operation: 'add_item', target: '$.defense.automatic_abilities', item: { name: 'Push' } }, { operation: 'add_item', target: '$.defense.automatic_abilities', item: { name: 'Trip' } }] }, { name: 'Knockdown', default: true }], max: 2 };
  assert.deepEqual(auto(tpl(sel(opts)), []), ['Knockdown'], 'unanswered: the default');
  assert.deepEqual(auto(tpl(sel(opts)), [{ id: 'c0/e0', option_indices: [1, 0] }]), ['Push', 'Trip', 'Grab']);
  for (const [s, re] of [[[{ id: 'c0/e0', option_indices: [0, 1, 2] }], /at most 2/], [[{ id: 'c0/e0', option_indices: [0, 0] }], /chosen twice/],
    [[{ id: 'c0/e0', option_indices: [3] }], /out of range/], [[{ id: 'c0/e0' }, { id: 'c0/e0' }], /answered twice/], [[{ id: 'c0/e0', skill: 'Lore' }], /does not take a skill/]]) {
    assert.throws(() => applyTemplate(doc(), tpl(sel(opts)), s), re);
  }
  const bully = tpl(sel({ action: 'choose_skill', options: [{ operation: 'add_items', target: '$.defense.automatic_abilities', source: "$.abilities[?(@.name=='Official Bully')]" }] }));
  const [got] = applyTemplate(doc(), bully, [{ id: 'c0/e0', skill: " O'Brien Lore " }]).stat_block.defense.automatic_abilities;
  assert.deepEqual(got, { name: "Official Bully (O'Brien Lore)", text: "Gains O'Brien Lore." });
  assert.throws(() => applyTemplate(doc(), bully, [{ id: 'c0/e0', skill: 'Lore; drop' }]), /invalid skill name/);
  const swap = tpl(sel({ action: 'replace', constraint: 'mental', options: [] }, '$.offense.offensive_actions[*].spells.spell_list[*].spells'));
  const spells = { 'g-dread': { name: 'Dread', aonid: 7, spell: { rank: 1, traits: [{ name: 'Mental' }] } }, 'g-ray': { name: 'Ray', spell: { rank: 1, traits: [{ name: 'fire' }] } } };
  const resolveSpell = (id) => spells[id];
  const out = applyTemplate(doc(), swap, [{ id: 'c0/e0', spell_swaps: [{ from: 'Fear', replacement_game_id: 'g-dread' }] }], { resolveSpell });
  assert.deepEqual(out.stat_block.offense.offensive_actions[0].spells.spell_list[0].spells[0],
    { name: 'dread', subtype: 'spell', type: 'stat_block_section', links: [{ name: 'dread', alt: 'dread', aonid: 7, 'game-obj': 'Spells', type: 'link' }], count: 2 });
  for (const [sw, re] of [[{ from: 'fear', replacement_game_id: 'g-ray' }, /lacks the mental trait/], [{ from: 'daze', replacement_game_id: 'g-dread' }, /not a cantrip/],
    [{ from: 'nope', replacement_game_id: 'g-dread' }, /no spell "nope"/], [{ from: 'fear', replacement_game_id: 'g-none' }, /not found/]]) {
    assert.throws(() => applyTemplate(doc(), swap, [{ id: 'c0/e0', spell_swaps: [sw] }], { resolveSpell }), re);
  }
  assert.throws(() => applyTemplate(doc(), swap, [{ id: 'c0/e0', spell_swaps: [{ from: 'fear', replacement_game_id: 'g-dread' }] }]), /no spell resolver/);

  // quck: replacement_entry_id is read first, then replacement_game_id; either is enough.
  const byEntry = { ...spells, 'e-dread': spells['g-dread'] };
  const swapped = (sw) => applyTemplate(doc(), swap, [{ id: 'c0/e0', spell_swaps: [{ from: 'Fear', ...sw }] }], { resolveSpell: (id) => byEntry[id] })
    .stat_block.offense.offensive_actions[0].spells.spell_list[0].spells[0].name;
  assert.equal(swapped({ replacement_entry_id: 'e-dread' }), 'dread', 'the entry id alone');
  assert.equal(swapped({ replacement_entry_id: 'e-dread', replacement_game_id: 'g-ray' }), 'dread', 'the entry id first');
  assert.equal(swapped({ replacement_entry_id: 'e-none', replacement_game_id: 'g-dread' }), 'dread', 'then the game id');
  assert.throws(() => swapped({ replacement_entry_id: 'e-none' }), /replacement spell "e-none" not found/);
  assert.throws(() => swapped({}), /requires from and replacement_entry_id or replacement_game_id/);
});

test('dlgs: chained spell swaps replace the original spells all at once; a spell swapped twice is a bad selection', () => {
  const doc = () => ({ stat_block: { offense: { offensive_actions: [{ spells: { spell_list: [{ level: 1, spells: [{ name: 'fear', count: 2 }, { name: 'dread' }] }] } }] } } });
  const tpl = { name: 'S', monster_template: { changes: [{ change_category: 'spells', effects: [{ operation: 'select', target: '$.offense.offensive_actions[*].spells.spell_list[*].spells', selection: { action: 'replace', constraint: 'mental' } }] }] } };
  const mental = (name) => ({ name, spell: { rank: 1, traits: [{ name: 'mental' }] } });
  const resolveSpell = (id) => ({ fear: mental('Fear'), dread: mental('Dread'), terror: mental('Terror') })[id];
  const run = (...swaps) => applyTemplateResult(doc(), tpl, [{ id: 'c0/e0', spell_swaps: swaps.map(([from, to]) => ({ from, replacement_game_id: to })) }], { resolveSpell });
  const names = (r) => r.creature.stat_block.offense.offensive_actions[0].spells.spell_list[0].spells.map((x) => [x.name, x.count]);
  assert.deepEqual(names(run(['fear', 'dread'], ['dread', 'terror'])), [['dread', 2], ['terror', undefined]], 'A→B, B→C: B and C, each keeping its own slot\'s count');
  assert.deepEqual(names(run(['fear', 'dread'], ['dread', 'fear'])), [['dread', 2], ['fear', undefined]], 'A→B, B→A: a true swap');
  assert.deepEqual(names(run(['Fear', 'terror'])), [['terror', 2], ['dread', undefined]], 'one swap as before');
  const { patch_doc: pd } = run(['fear', 'dread'], ['dread', 'terror']);
  assert.equal(pd.applied_patches.length, 1, 'one patch group');
  assert.ok(!JSON.stringify(pd).includes('\\u0000'), 'no placeholder shows');
  assert.throws(() => run(['fear', 'dread'], ['Fear', 'terror']), (e) => e.code === 'bad_selection' && /"Fear" is swapped twice/.test(e.message));
  assert.throws(() => run(['fear', 'dread'], ['', 'terror']), /requires from/, 'missing fields first');
});

test('wsn5, pwzz: a swapped spell keeps each slot\'s own count, whatever case the creature spells it in', () => {
  const list = (...spells) => ({ spells: { spell_list: [{ level: 1, spells }] } });
  const doc = () => ({ stat_block: { offense: { offensive_actions: [
    list({ name: 'Fear', count: 2 }, { name: 'dread' }), list({ name: 'fear', count: 3 }), list({ name: 'fear', count_text: 'at will' }) ] } } });
  const tpl = { name: 'S', monster_template: { changes: [{ change_category: 'spells', effects: [{ operation: 'select', target: '$.offense.offensive_actions[*].spells.spell_list[*].spells', selection: { action: 'replace', constraint: 'mental' } }] }] } };
  const mental = (name) => ({ name, spell: { rank: 1, traits: [{ name: 'mental' }] } });
  const resolveSpell = (id) => ({ dread: mental('Dread'), terror: mental('Terror') })[id];
  const run = (...swaps) => applyTemplate(doc(), tpl, [{ id: 'c0/e0', spell_swaps: swaps.map(([from, to]) => ({ from, replacement_game_id: to })) }], { resolveSpell })
    .stat_block.offense.offensive_actions.map((oa) => oa.spells.spell_list[0].spells.map((x) => [x.name, x.count ?? x.count_text]));
  assert.deepEqual(run(['fear', 'terror']), [[['terror', 2], ['dread', undefined]], [['terror', 3]], [['terror', 'at will']]], 'one swap');
  assert.deepEqual(run(['FEAR', 'dread'], ['dread', 'terror']), [[['dread', 2], ['terror', undefined]], [['dread', 3]], [['dread', 'at will']]], 'chained');
});

test('055m: a caller mistake is code bad_selection (a 400); a resolver that fails goes on as it is (a 500)', () => {
  const doc = () => ({ stat_block: { defense: { automatic_abilities: [] }, offense: { offensive_actions: [{ spells: { spell_list: [{ level: 1, spells: [{ name: 'fear' }] }] } }] } } });
  const tpl = (selection, target) => ({ name: 'S', monster_template: { changes: [{ change_category: 'c', effects: [{ operation: 'select', target, selection }] }] } });
  const code = (fn) => { try { fn(); } catch (e) { return [e.code, e.message]; } return 'no error'; };
  const swap = tpl({ action: 'replace', constraint: 'mental', options: [] }, '$.offense.offensive_actions[*].spells.spell_list[*].spells');
  const answer = [{ id: 'c0/e0', spell_swaps: [{ from: 'fear', replacement_game_id: 'g' }] }];
  const [noSpell, message] = code(() => applyTemplate(doc(), swap, answer, { resolveSpell: () => undefined }));
  assert.equal(noSpell, 'bad_selection', 'no such spell');
  assert.match(message, /^selection "c0\/e0": /, 'names the selection');
  const down = new Error('S3 timed out');
  let thrown;
  try { applyTemplate(doc(), swap, answer, { resolveSpell: () => { throw down; } }); } catch (e) { thrown = e; }
  assert.equal(thrown, down, 'the resolver\'s own error, unchanged');
  assert.equal(code(() => applyTemplate(doc(), tpl({ options: [{ text: 'no name, no operation' }] }, '$.defense.automatic_abilities'), [{ id: 'c0/e0', option_indices: [0] }]))[0], 'bad_selection', 'an option that is no effect');
  assert.equal(code(() => applyTemplate(doc(), tpl({ options: [] }, '$.x'), [{ id: 'c9/e0' }]))[0], 'bad_selection');
  assert.equal(code(() => applyTemplate({}, ELITE))[0], undefined, 'not the caller\'s selections');
});

test('055m: applyTemplateResult gives Go\'s patch document: a group per change, per answered selection, and the selections', () => {
  const doc = () => ({ stat_block: { creature_type: { level: 1 }, defense: { automatic_abilities: [] } } });
  const tpl = { name: 'S', monster_template: { changes: [
    { change_category: 'level', text: '- Up one.', effects: [{ operation: 'adjustment', target: '$.creature_type.level', value: 1 }] },
    { change_category: 'pick', text: '- Pick one.', effects: [{ operation: 'select', target: '$.defense.automatic_abilities', conditional: '$.creature_type.level >= 2', selection: { options: [{ name: 'Grab' }, { name: 'Push' }] } }] },
  ] } };
  const { creature, patch_doc: pd } = applyTemplateResult(doc(), tpl, [{ id: 'c1/e0', option_indices: [1] }]);
  assert.equal(creature.stat_block.creature_type.level, 2);
  assert.deepEqual(pd.applied_patches, [
    { change_category: 'level', description: '- Up one.', operations: [{ op: 'replace', path: '/stat_block/creature_type/level', value: 2 }] },
    { change_category: 'pick', description: '- Pick one.', selection_id: 'c1/e0', operations: [{ op: 'add', path: '/stat_block/defense/automatic_abilities/-', value: { name: 'Push' } }] },
  ]);
  assert.deepEqual(pd.selections, [{ id: 'c1/e0', change_category: 'pick', target: '$.defense.automatic_abilities', conditional: '$.creature_type.level >= 2', selection: tpl.monster_template.changes[1].effects[0].selection }]);
  assert.deepEqual(pd.applied_selections, ['c1/e0']);
  assert.deepEqual(applyTemplateResult(doc(), { name: 'N', monster_template: { changes: [] } }).patch_doc, { applied_patches: null, selections: [], applied_selections: [], missing_removals: null }, 'Go\'s nil and empty lists');
  assert.deepEqual(applyTemplateResult(doc(), tpl).creature, applyTemplate(doc(), tpl), 'the same creature as applyTemplate');
});

test('4dqj: a selection is offered only when its conditional holds on the creature as the changes left it; only then its default, but an answer always', () => {
  const fly = { options: [{ name: 'fly Speed 25 feet', effects: [{ operation: 'add_item', target: '$.offense.speed.movement', item: { movement_type: 'fly', name: 'fly 25 feet', value: 25 } }] }], min: 0, max: 1 };
  const tpl = (raise) => ({ name: 'Air', monster_template: { changes: [
    { change_category: 'level', effects: [{ operation: 'adjustment', target: '$.creature_type.level', value: raise }] },
    { change_category: 'speed', effects: [{ operation: 'select', target: '$.offense.speed.movement', conditional: '$.creature_type.level <= 7', selection: fly }] },
    { change_category: 'spells', effects: [{ operation: 'select', target: '$.x', selection: { description: 'always' } }] },
  ] } });
  const doc = (level) => ({ stat_block: { creature_type: { level }, offense: { speed: { movement: [{ movement_type: 'walk', name: '25 feet', value: 25 }] } } } });
  const ids = (level, raise = 0) => applyTemplateResult(doc(level), tpl(raise)).patch_doc.selections.map((x) => x.id);
  assert.deepEqual(ids(7), ['c1/e0', 'c2/e0'], 'level 7: offered, with its conditional');
  assert.deepEqual(ids(9), ['c2/e0'], 'level 9: not offered');
  assert.deepEqual(ids(6, 2), ['c2/e0'], 'judged after the changes: 6 raised to 8 is past it');
  const { creature, patch_doc: pd } = applyTemplateResult(doc(9), tpl(0), [{ id: 'c1/e0', option_indices: [0] }]);
  assert.deepEqual(pd.applied_selections, ['c1/e0'], 'a saved answer to one no longer offered still applies, never a bad selection');
  assert.equal(creature.stat_block.offense.speed.movement.at(-1).name, 'fly 25 feet');
  // qrc8p: listed with unmet: true, in template order; an empty answer picks nothing, so it isn't.
  assert.deepEqual(pd.selections.map((s) => [s.id, s.conditional, s.unmet]), [['c1/e0', '$.creature_type.level <= 7', true], ['c2/e0', undefined, undefined]]);
  const listed = (level, answer) => applyTemplateResult(doc(level), tpl(0), [{ id: 'c1/e0', ...answer }]).patch_doc.selections.map((s) => [s.id, 'unmet' in s]);
  assert.deepEqual(listed(7, { option_indices: [0] }), [['c1/e0', false], ['c2/e0', false]], 'met: no unmet key');
  for (const empty of [{}, { option_indices: [] }, { effects: [], spell_swaps: [], skill: '' }]) assert.deepEqual(listed(9, empty), [['c2/e0', false]], 'cleared');
  // Shared with pfsrd2-data-api's test (dguta): 6 raised to 8, and an answer by effects.
  const unmet = (level, raise, answer) => { const r = applyTemplateResult(doc(level), tpl(raise), [{ id: 'c1/e0', ...answer }]); return [r.patch_doc.selections[0].unmet, r.creature.stat_block.offense.speed.movement.length]; };
  assert.deepEqual([unmet(6, 2, { option_indices: [0] }), unmet(9, 0, { effects: fly.options[0].effects })], [[true, 2], [true, 2]]);
  const defaulted = tpl(0);
  defaulted.monster_template.changes[1].effects[0].selection = { ...fly, options: [{ ...fly.options[0], default: true }] };
  const moves = (level) => applyTemplate(doc(level), defaulted).stat_block.offense.speed.movement.map((m) => m.name);
  assert.deepEqual(moves(7), ['25 feet', 'fly 25 feet'], 'offered: its default applies');
  assert.deepEqual(moves(9), ['25 feet'], 'not offered: its default does not');
  assert.deepEqual(applyTemplate(doc(9), defaulted, [{ id: 'c1/e0', option_indices: [] }]).stat_block.offense.speed.movement.length, 1, 'cleared: nor then');
  const blocked = applyTemplateResult(doc(7), defaulted, [{ id: 'c1/e0', option_indices: [] }]);
  assert.deepEqual(['unmet' in blocked.patch_doc.selections[0], blocked.creature.stat_block.offense.speed.movement.length], [false, 1], 'met and answered empty: listed, no default');
  const elf = { name: 'Elf', monster_template: { changes: [{ change_category: 'speed', effects: [{ operation: 'select', target: '$.offense.speed.movement', conditional: "$.offense.speed.movement[?(@.movement_type=='walk')].value < 30", selection: fly }] }] } };
  assert.equal(applyTemplateResult(doc(1), elf).patch_doc.selections.length, 1, 'a filter path: walk 25 < 30');
  const fast = doc(1);
  fast.stat_block.offense.speed.movement[0].value = 35;
  assert.equal(applyTemplateResult(fast, elf).patch_doc.selections.length, 0, 'walk 35: not offered');
});

test('055m: a step that changes a part of the stat block it was not expected to is recorded again in full, warning once', () => {
  const goblin = () => data('monsters/bestiary/goblin_warrior.json');
  const drifting = (creature) => {
    const r = unitRecorder(creature);
    let done = false;
    return { ...r, snapshot(units) {
      if (!done) r.working.stat_block.drift = 1; // no step's units reach it
      done = true;
      return r.snapshot(units);
    } };
  };
  const quiet = [];
  const want = applyTemplateResult(goblin(), ELITE, [], { warn: (m) => quiet.push(m) });
  const heard = [];
  const got = applyTemplateResult(goblin(), ELITE, [], { warn: (m) => heard.push(m) }, drifting);
  assert.deepEqual(got, want, 'the full recording, without the drift');
  assert.deepEqual(heard, [...quiet, 'patch document: a step changed a part of the stat block it was not expected to; recording it again in full']);
});

test('055m: a size change records the size trait it renames, and an adjustment the section text it rewrites', () => {
  const tpl = (effects) => ({ name: 'T', monster_template: { changes: [{ change_category: 'c', effects }] } });
  const ops = (doc, effects) => {
    const heard = [];
    const { patch_doc: pd } = applyTemplateResult(doc, tpl(effects), [], { warn: (m) => heard.push(m) });
    assert.deepEqual(heard, [], 'recorded by parts');
    return pd.applied_patches[0].operations.map((o) => `${o.path}=${o.value}`);
  };
  assert.deepEqual(ops({ stat_block: { creature_type: { size: 'Small', traits: [{ name: 'Small' }] } } }, [{ operation: 'size_increment', target: '$.creature_type.size', value: 1 }]),
    ['/stat_block/creature_type/size=Medium', '/stat_block/creature_type/traits/0/name=Medium']);
  assert.deepEqual(ops({ stat_block: { defense: { text: 'AC 10', ac: { value: 10 } } } }, [{ operation: 'adjustment', target: '$.defense.ac.value', value: 2 }]),
    ['/stat_block/defense/ac/value=12', '/stat_block/defense/text=AC 12']);
});

test('3shq: set_moral_axis makes the creature evil: NG→NE, LG→LE, N→NE, the alignment traits and badge follow', () => {
  const EVIL = { name: 'Evil', type: 'trait', classes: ['alignment'], text: 'evil' };
  const eff = { operation: 'set_moral_axis', target: '$.creature_type.alignment', value: 'Evil', item: EVIL };
  const al = (name) => ({ name, classes: ['alignment'] });
  const doc = (alignment, words, extra = {}) => ({ stat_block: { creature_type: { alignment, traits: [{ name: 'Rare' }, ...words.map(al), { name: 'Medium' }], ...extra } } });
  const ct = (d) => run(d, eff).creature_type;
  const ng = ct(doc('Neutral Good', ['Neutral', 'Good'], { creature_types: ['Good', 'Humanoid'] }));
  assert.equal(ng.alignment, 'Neutral Evil');
  assert.deepEqual(ng.traits, [{ name: 'Rare' }, al('Neutral'), EVIL, { name: 'Medium' }]);
  assert.deepEqual(ng.creature_types, ['Evil', 'Humanoid']);
  assert.equal(ct(doc('Lawful Good', ['Lawful', 'Good'])).alignment, 'Lawful Evil');
  const n = ct(doc('Neutral', ['Neutral']));
  assert.equal(n.alignment, 'Neutral Evil');
  assert.deepEqual(n.traits, [{ name: 'Rare' }, al('Neutral'), EVIL, { name: 'Medium' }], 'N keeps its Neutral trait and gains Evil');
  assert.equal(ct(doc('Chaotic Neutral', ['Chaotic', 'Neutral'])).alignment, 'Chaotic Evil');
  for (const [a, words] of [['Chaotic Evil', ['Chaotic', 'Evil']], ['Any', ['Any']]]) {
    assert.deepEqual(ct(doc(a, words)), doc(a, words).stat_block.creature_type, `${a}: unchanged`);
  }
  const remastered = { stat_block: { creature_type: { traits: [{ name: 'Medium' }] } } };
  const heard = [];
  assert.deepEqual(applyTemplate(remastered, { name: 'T', monster_template: { changes: [{ change_category: 'traits', effects: [eff] }] } }, [], { warn: (m) => heard.push(m) }).stat_block, remastered.stat_block, 'no alignment: unchanged');
  assert.equal(heard.length, 1, 'and warned that the target resolves to nothing');
  assert.equal(run(doc('Neutral', ['Neutral']), { ...eff, value: 'Neutral', item: { name: 'Neutral' } }).creature_type.alignment, 'Neutral', 'already the value: unchanged');
  assert.deepEqual(run(doc('Neutral Good', ['Neutral', 'Good']), { ...eff, value: 'Neutral', item: { name: 'Neutral', classes: ['alignment'] } }).creature_type.traits,
    [{ name: 'Rare' }, al('Neutral'), { name: 'Medium' }], 'NG → N: one Neutral trait');
  assert.deepEqual(ct(doc('Lawful Good', ['Good'])).traits, [{ name: 'Rare' }, EVIL, { name: 'Medium' }], 'an ethic word with no trait gets none, not a second Evil');
  for (const a of ['neutral good', 'Good', 'Unaligned Good', 'Lawful Good Plus', '', null, 7]) {
    assert.deepEqual(ct(doc(a, [])), doc(a, []).stat_block.creature_type, `${JSON.stringify(a)}: unchanged`);
  }
  assert.throws(() => run(doc('Neutral', ['Neutral']), { ...eff, value: 'Unholy' }), /not Good, Neutral or Evil/);
  assert.throws(() => run(doc('Neutral', ['Neutral']), { ...eff, item: { name: 'Good' } }), /item is not the Evil trait/);
  const { patch_doc: pd } = applyTemplateResult(doc('Neutral Good', ['Neutral', 'Good'], { creature_types: ['Good'] }), { name: 'T', monster_template: { changes: [{ change_category: 'traits', effects: [eff] }] } }, [], { warn: (m) => assert.fail(m) });
  const paths = pd.applied_patches[0].operations.map((o) => o.path);
  assert.ok(paths.some((p) => p.startsWith('/stat_block/creature_type/traits')), 'recorded by parts, traits included');
  assert.ok(paths.includes('/stat_block/creature_type/creature_types/0'), 'and the creature_types badge');
});

test('055m: a second change on the part the first just changed records only its own ops', () => {
  const step = (category, value) => ({ change_category: category, effects: [{ operation: 'adjustment', target: '$.defense.ac.value', value }] });
  const { patch_doc: pd } = applyTemplateResult({ stat_block: { defense: { ac: { value: 10 } } } }, { name: 'T', monster_template: { changes: [step('a', 1), step('b', 2)] } });
  assert.deepEqual(pd.applied_patches.map((g) => g.operations), [[{ op: 'replace', path: '/stat_block/defense/ac/value', value: 11 }], [{ op: 'replace', path: '/stat_block/defense/ac/value', value: 13 }]]);
});

test('055m: goDiff makes jsondiff v0.7.0\'s ops: sorted keys, a shrunk list removed at its first gone index, appends at /-, no null value', () => {
  assert.deepEqual(goDiff({ b: 1, a: 1, c: 1 }, { c: 2, b: 1, d: null }), [{ op: 'remove', path: '/a' }, { op: 'replace', path: '/c', value: 2 }, { op: 'add', path: '/d' }]);
  assert.deepEqual(goDiff({ l: [1, 2, 3, 4] }, { l: [9, 2] }), [{ op: 'remove', path: '/l/2' }, { op: 'remove', path: '/l/2' }, { op: 'replace', path: '/l/0', value: 9 }]);
  assert.deepEqual(goDiff({ l: [1] }, { l: [1, 2, 3] }), [{ op: 'add', path: '/l/-', value: 2 }, { op: 'add', path: '/l/-', value: 3 }]);
  assert.deepEqual(goDiff({ x: { a: 1 }, 'a/b~': 1 }, { x: [1], 'a/b~': 2 }), [{ op: 'replace', path: '/a~1b~0', value: 2 }, { op: 'replace', path: '/x', value: [1] }]);
  assert.deepEqual(goDiff({ x: 1, y: 1, z: 1 }, { x: false, y: 0, z: '' }), [{ op: 'replace', path: '/x', value: false }, { op: 'replace', path: '/y', value: 0 }, { op: 'replace', path: '/z', value: '' }], 'only null loses its value');
  assert.deepEqual(goDiff({ '\uffff': 1, '\u{1F600}': 1 }, {}).map((o) => o.path), ['/\uffff', '/\u{1F600}'], 'code point order, not UTF-16');
  const [x, y] = [{ s: { same: [{ k: 1 }], diff: { k: [1, 2] } } }, { s: { same: [{ k: 1 }], diff: { k: [2] } } }];
  assert.deepEqual(goDiff(x, y, 0), goDiff(x, y), 'comparing JSON first changes only the speed');
});

test('[N] picks one element (Go too since data-api #161), and warn hears what Go leaves silent', () => {
  const doc = () => ({ stat_block: { defense: {}, offense: { offensive_actions: [{ attack: { damage: [{ formula: '1d6' }, { formula: '1d4' }] } }] } } });
  const dmg = run(doc(), { operation: 'replace', target: '$.offense.offensive_actions[0].attack.damage[1].formula', value: '2d4' }).offense.offensive_actions[0].attack.damage;
  assert.deepEqual(dmg.map((d) => d.formula), ['1d6', '2d4']);
  assert.deepEqual(run(doc(), { operation: 'replace', target: '$.offense.offensive_actions[3].attack', value: 1 }), doc().stat_block, 'past the end: nothing');
  const warnings = (tpl) => { const out = []; applyTemplate(doc(), tpl, [], { warn: (m) => out.push(m) }); return out; };
  assert.deepEqual(warnings(T({ operation: 'adjustment', target: '$.defense.ac.value', value: 1 }, { operation: 'add_item', target: '$.defense.notes', item: 'x' })),
    ['adjustment: $.defense.ac.value resolves to nothing on this creature'], 'an add makes its list, so only the adjustment');
  const pool = [{ name: 'Marrowlance', ability_category: 'offensive' }, { name: 'Spare' }, { name: 'Picked' }];
  const tpl = { name: 'P', monster_template: { changes: [{ abilities: pool, effects: [{ operation: 'select', target: '$.x', selection: { options: [
    { operation: 'add_items', target: '$.defense.automatic_abilities', source: "$.changes[*].abilities[?(@.name=='Marrowlance')]" },
    { effects: [{ operation: 'add_items', target: '$.defense.automatic_abilities', source: "$.changes[*].abilities[?(@.name=='Picked')]" }] }] } }] }] } };
  assert.deepEqual(warnings(tpl), ['add_items: Marrowlance is offensive but goes to $.defense.automatic_abilities, not $.offense.offensive_actions',
    'template ability Spare is not added by any add_items'], 'options count as adding, single or bundled; unchosen ones are still checked');
  assert.doesNotThrow(() => applyTemplate(doc(), tpl), 'no warn option: silent');
});

// 60qw; pfsrd2-data-api's Go engine mirrors these cases.
const ability = (doc, name) => doc.stat_block.offense.offensive_actions.find((a) => a.ability?.name === name).ability;
const owlbear = () => data('monsters/bestiary/owlbear.json');
const nue = () => data('monsters/tian_xia_world_guide/nue.json');
test('60qw: a template moves the Owlbear\'s Gnaw DC in its effect too', () => {
  const gnaw = (t) => ability(applyTemplate(owlbear(), t), 'Gnaw');
  assert.match(gnaw(ELITE).effect, /attempt a DC 24 Will save\.$/);
  assert.equal(gnaw(ELITE).saving_throw[0].text, 'DC 24 Will save');
  assert.match(gnaw(WEAK).effect, /attempt a DC 20 Will save\.$/);
});
test('60qw: Nue\'s Monstrous Howl, two saves 2 apart, moves each once', () => {
  const howl = (t) => ability(applyTemplate(nue(), t), 'Monstrous Howl');
  assert.match(howl(ELITE).text, /a DC 29 Will save \(DC 31 at night\)/);
  assert.deepEqual(howl(ELITE).saving_throw.map((st) => st.dc), [29, 31]);
  assert.match(howl(WEAK).text, /a DC 25 Will save \(DC 27 at night\)/);
});
test('60qw: the outcome fields take only a dc change, only where the text has a DC; "27/29" moves both', () => {
  const withHowl = () => {
    const doc = goblin();
    doc.stat_block.offense.offensive_actions.push({ offensive_action_type: 'ability', ability: {
      name: 'Howl', text: 'DC 27/29.', range: { range: 27, text: '27 feet' },
      effect: 'A DC 27 save, 27 feet.', success: 'DC 27', failure: 'DC 29', critical_success: 'DC 29', critical_failure: 'DC 27 and DC 29',
      saving_throw: [{ dc: 27, text: 'DC 27' }, { dc: 29, text: 'DC 29' }],
    } });
    return doc;
  };
  const range = applyTemplate(withHowl(), T({ operation: 'adjustment', target: '$.offense.offensive_actions[*].ability.range.range', value: 3 }));
  const ranged = range.stat_block.offense.offensive_actions.at(-1).ability;
  assert.deepEqual([ranged.range.text, ranged.effect, ranged.success], ['30 feet', 'A DC 27 save, 27 feet.', 'DC 27'], 'not a dc: effect and success stay');
  const howl = applyTemplate(withHowl(), ELITE).stat_block.offense.offensive_actions.at(-1).ability;
  assert.equal(howl.text, 'DC 29/31.');
  assert.deepEqual([howl.effect, howl.success, howl.failure, howl.critical_success, howl.critical_failure],
    ['A DC 29 save, 27 feet.', 'DC 29', 'DC 31', 'DC 31', 'DC 29 and DC 31']);
});

// The same cases as pfsrd2-data-api's Go engine.
test('raose: every DC of one change is rewritten once in the text, whatever targets they are on: a save and a check 2 apart, checks in a degree', () => {
  const PLACES = ['$.defense.automatic_abilities[*]', '$.interaction_abilities[*]'];
  const LISTS = ['saving_throw[*].dc', 'checks[*].dc', 'degree_effects[*].checks[*].dc', 'degree_effects[*].saving_throw[*].dc'];
  const by = (value, lists = LISTS) => ({ name: 'T', monster_template: { changes: [{ change_category: 'combat_stats', text: 'x', effects: PLACES.flatMap((p) => lists.map((l) => ({ operation: 'adjustment', target: `${p}.${l}`, value }))) }] } });
  const run = (ability, template) => applyTemplate({ name: 'X', stat_block: { creature_type: { level: 5 }, defense: { automatic_abilities: [{ subtype: 'ability', ...ability }] } } }, template).stat_block.defense.automatic_abilities[0];
  const save = (dc) => ({ subtype: 'save_dc', dc, text: `DC ${dc}` });
  const escape = (dc) => ({ subtype: 'action_check', dc, text: `Escape DC ${dc}`, action: { name: 'Escape' } });
  // Living Grove's Engulf, and Swordkeeper's Central Weapon the other way round.
  for (const [s, c] of [[22, 20], [30, 32]]) for (const n of [2, -2]) for (const lists of [LISTS, [...LISTS].reverse()]) {
    const out = run({ text: `DC ${s}, 5d8 bludgeoning, Escape DC ${c}, Rupture ${c}.`, saving_throw: [save(s)], checks: [escape(c)] }, by(n, lists));
    assert.deepEqual([out.text, out.saving_throw[0].text, out.checks[0].text], [`DC ${s + n}, 5d8 bludgeoning, Escape DC ${c + n}, Rupture ${c}.`, `DC ${s + n}`, `Escape DC ${c + n}`]);
  }
  const deg = run({ text: 'DC 24 Reflex.', failure: 'Grabbed (Escape DC 22), then a DC 26 Will save or a DC 15 flat check.', saving_throw: [save(24), { ...save(15), save_type: 'Flat Check' }], degree_effects: [{ degree: 'failure', checks: [escape(22)], saving_throw: [save(26)] }] }, by(2));
  assert.deepEqual([deg.text, deg.failure, deg.saving_throw[1].dc], ['DC 26 Reflex.', 'Grabbed (Escape DC 24), then a DC 28 Will save or a DC 15 flat check.', 15]);
  // Soul Mask: one number stored three times.
  assert.equal(run({ text: 'DC 40 Athletics, DC 40 Thievery, DC 40 Fortitude.', saving_throw: [save(40)], checks: [{ dc: 40, text: 'DC 40 Athletics' }, { dc: 40, text: 'DC 40 Thievery' }] }, by(2)).text, 'DC 42 Athletics, DC 42 Thievery, DC 42 Fortitude.');
  // One DC changed twice in a change, and then again by the next change.
  const twice = by(2);
  twice.monster_template.changes[0].effects.push({ operation: 'adjustment', target: "$.defense.automatic_abilities[?(@.subtype=='ability')].saving_throw[*].dc", value: 1 });
  twice.monster_template.changes.push(by(-2).monster_template.changes[0]);
  assert.equal(run({ text: 'DC 22, Escape DC 20.', saving_throw: [save(22)], checks: [escape(20)] }, twice).text, 'DC 23, Escape DC 20.');
});

test('raose: a DC moved again in one change, on one of two abilities with that DC, leaves the other at its first move (as pfsrd2-data-api)', () => {
  const at = '$.defense.automatic_abilities';
  const dc = (which, value) => ({ operation: 'raise_to', target: `${at}[${which}].saving_throw[*].dc`, value });
  const more = { operation: 'adjustment', target: `${at}[?(@.name=='A')].saving_throw[*].dc`, value: 2 };
  const ability = (name) => ({ name, subtype: 'ability', text: 'DC 30', saving_throw: [{ subtype: 'save_dc', dc: 30, text: 'DC 30' }] });
  const out = applyTemplate({ name: 'X', stat_block: { creature_type: { level: 5 }, defense: { automatic_abilities: ['A', 'B'].map(ability) } } },
    { name: 'T', monster_template: { changes: [{ change_category: 'combat_stats', text: 'x', effects: [dc('*', 32), dc("?(@.name=='A')", 34), more] }] } }).stat_block.defense.automatic_abilities;
  assert.deepEqual(out.map((a) => [a.text, a.saving_throw[0].dc]), [['DC 36', 36], ['DC 32', 32]]);
});

test('raose: words a later effect of the change writes are left as written', () => {
  const at = '$.defense.automatic_abilities[*]';
  const template = { name: 'T', monster_template: { changes: [{ change_category: 'combat_stats', text: 'x', effects: [
    { operation: 'adjustment', target: `${at}.saving_throw[*].dc`, value: 2 }, { operation: 'replace', target: `${at}.text`, value: 'New DC 22 Fort.' }] }] } };
  const out = applyTemplate({ name: 'X', stat_block: { creature_type: { level: 5 }, defense: { automatic_abilities: [{ subtype: 'ability', text: 'DC 22 Fort.', failure: 'A DC 22 save again.', saving_throw: [{ subtype: 'save_dc', dc: 22, text: 'DC 22' }] }] } } }, template).stat_block.defense.automatic_abilities[0];
  assert.deepEqual([out.text, out.failure, out.saving_throw[0].dc], ['New DC 22 Fort.', 'A DC 24 save again.', 24]);
});

test('ggdro: a dc change rewrites only DCs in the text: not a distance, a duration, a Rupture value or a flat check\'s DC', () => {
  // [the save's DC, the text, its text with Elite (+2)]; the same text in effect gives the same.
  const cases = [
    [30, 'Fire in a 30-foot cone (DC 30 basic Reflex save), then a 30 foot line.', 'Fire in a 30-foot cone (DC 32 basic Reflex save), then a 30 foot line.'],
    [24, "It can't use it again for 24 hours. DC 24 Will.", "It can't use it again for 24 hours. DC 26 Will."],
    [40, 'It can Escape, but the DC to do so is 40, rather than its Athletics DC.', 'It can Escape, but the DC to do so is 42, rather than its Athletics DC.'],
    [18, 'the DC for its Stench ability increases to 18 and its Stealth bonus drops.', 'the DC for its Stench ability increases to 20 and its Stealth bonus drops.'],
    [29, 'DC of 29, DC is 29, DC 29', 'DC of 31, DC is 31, DC 31'],
    [40, 'DC 40, 6d6 acid, Escape DC 40, Rupture 40', 'DC 42, 6d6 acid, Escape DC 42, Rupture 40'],
    [40, 'The cyst has AC 40, 50 HP.', 'The cyst has AC 40, 50 HP.'],
    [30, 'It uses its own DC, pulling the target up to 30 feet closer.', 'It uses its own DC, pulling the target up to 30 feet closer.'],
    [20, 'The flat check to stop the bleeding starts at DC 20.', 'The flat check to stop the bleeding starts at DC 20.'],
    [20, 'The DC of the flat check to stop the bleeding starts at 20.', 'The DC of the flat check to stop the bleeding starts at 20.'],
    [16, 'if the caster succeeds at a DC 16 secret flat check.', 'if the caster succeeds at a DC 16 secret flat check.'],
    [15, 'It can attempt an additional flat DC 15 check.', 'It can attempt an additional flat DC 15 check.'],
    [5, 'a flat check with a DC equal to 5 + its level', 'a flat check with a DC equal to 5 + its level'],
    [19, '(DC 19 basic Reflex save), after which it must attempt a DC 15 flat check', '(DC 21 basic Reflex save), after which it must attempt a DC 15 flat check'],
    [15, 'A DC 15 Will save; on a failure, a DC 15 flat check.', 'A DC 17 Will save; on a failure, a DC 15 flat check.'],
    [22, 'a DC 15 flat check and then a DC 22 Will save', 'a DC 15 flat check and then a DC 24 Will save'],
    [1, 'a DC 11 flat check (the DC of this flat check increases by 1 each round)', 'a DC 11 flat check (the DC of this flat check increases by 1 each round)'],
    [22, 'a DC 15 flat check, and the DC to Escape is 22', 'a DC 15 flat check, and the DC to Escape is 24'],
    [10, 'a DC 15 flat check, but with help the flat check is DC 10', 'a DC 15 flat check, but with help the flat check is DC 10'],
    [21, 'must succeed at a DC 21 Will save or become flat-footed. Flat-footed creatures: DC 21.', 'must succeed at a DC 23 Will save or become flat-footed. Flat-footed creatures: DC 23.'],
  ];
  const withText = (text, saves) => applyTemplate({ name: 'X', stat_block: { creature_type: { level: 5 }, defense: { automatic_abilities: [{ name: 'Test', text, effect: text, saving_throw: saves.map((dc) => ({ dc, text: `DC ${dc}` })) }] } } }, ELITE).stat_block.defense.automatic_abilities[0];
  for (const [dc, text, want] of cases) {
    const a = withText(text, [dc]);
    assert.deepEqual([a.text, a.effect, a.saving_throw[0].dc, a.saving_throw[0].text], [want, want, dc + 2, `DC ${dc + 2}`], text);
  }
  assert.equal(withText('DC 27, or DC 29 at night; range 27 feet', [27, 29]).text, 'DC 29, or DC 31 at night; range 27 feet', 'each once');
});

test('1exr: a template leaves a flat check\'s DC and its text alone', () => {
  const doc = goblin();
  doc.stat_block.offense.offensive_actions.push({ offensive_action_type: 'ability', ability: {
    name: 'Steady', text: 'A DC 15 flat check, or a DC 20 Will save.',
    saving_throw: [{ dc: 15, save_type: 'Flat Check', text: 'DC 15 flat check' }, { dc: 20, save_type: 'Will', text: 'DC 20 Will save' }],
  } });
  for (const [t, will] of [[ELITE, 22], [WEAK, 18]]) {
    const steady = applyTemplate(doc, t).stat_block.offense.offensive_actions.at(-1).ability;
    assert.deepEqual(steady.saving_throw.map((st) => [st.dc, st.text]), [[15, 'DC 15 flat check'], [will, `DC ${will} Will save`]], t.name);
    assert.equal(steady.text, `A DC 15 flat check, or a DC ${will} Will save.`, t.name);
  }
  const set = applyTemplate(doc, T({ operation: 'replace', target: '$.offense.offensive_actions[*].ability.saving_throw[*].dc', value: 30 }));
  assert.deepEqual(set.stat_block.offense.offensive_actions.at(-1).ability.saving_throw.map((st) => st.dc), [15, 30], 'replace too');
});

// 9ll5: minimum on a plain adjustment, as the vampire families print it (examples from pm-masterwork-tools' 5sr2 audit).
test('adjustment minimum: an increase reaches the minimum; a reduction stops at it, but never raises a lower Speed', () => {
  const walk = "$.offense.speed.movement[?(@.movement_type=='walk')].value";
  const speed = (feet, value, minimum) => {
    const doc = goblin();
    Object.assign(doc.stat_block.offense.speed.movement[0], { value: feet, name: `${feet} feet` });
    const m = run(doc, { operation: 'adjustment', target: walk, value, minimum }).offense.speed.movement[0];
    return [m.value, m.name];
  };
  assert.deepEqual(speed(25, 10, 40), [40, '40 feet'], 'Vrykolakas on Shrine Maiden: by 10 or to 40, whichever is higher');
  assert.deepEqual(speed(35, 10, 40), [45, '45 feet'], 'Vrykolakas: 35 + 10 is already over 40');
  assert.deepEqual(speed(20, 5, 30), [30, '30 feet'], 'Nosferatu: by 5 or to 30');
  assert.deepEqual(speed(20, -10, 15), [15, '15 feet'], 'Jiang-shi: reduce by 10, to a minimum of 15');
  assert.deepEqual(speed(30, -10, 15), [20, '20 feet'], 'Jiang-shi: a reduction over the minimum is the plain one');
  assert.deepEqual(speed(10, -10, 15), [10, '10 feet'], 'Jiang-shi on walk 10: a reduction never raises it to 15');
});

// a2cw: a printed option that swaps out an ability the creature lacks still adds its own; the removal that found
// nothing is reported after applying (missing_removals), and the option is marked before it's picked (missing),
// a warning for the picker, never a refusal. Options only; names match exactly. Shaped like a dragon's alternate
// abilities, on the Wolf (Melee, Pack Attack).
test('a2cw: an option replacing an ability the creature lacks is marked before the pick and reported after it', () => {
  const wolf = () => data('monsters/monster_core/wolf.json');
  const OA = '$.offense.offensive_actions';
  const swap = (gone, added, extra = {}) => ({ name: `${added} for ${gone}`, effects: [{ operation: 'remove_item', target: OA, name: gone, ...extra }, { operation: 'add_item', target: OA, item: { name: added } }] });
  const tpl = { name: 'Dragonish', monster_template: { changes: [
    { change_category: 'own', effects: [{ operation: 'remove_item', target: '$.creature_type.traits', name: 'Human' }] },
    { change_category: 'abilities', effects: [{ operation: 'select', target: OA, selection: { max: 4, options: [
      swap('Draconic Momentum', 'Wing Gust'),
      swap('Pack Attack', 'Tail Sweep'),
      swap('Draconic Momentum', 'Frightful Roar', { conditional: '$.creature_type.level >= 9' }),
      { name: 'twice', effects: [{ operation: 'remove_item', target: '$.defense.reactive_abilities', name: 'Draconic Frenzy' }, { operation: 'remove_item', target: OA, name: 'pack attack' }, { operation: 'remove_item', target: '$.defense.reactive_abilities', name: 'Draconic Frenzy' }] },
    ] } }] },
  ] } };
  const { creature, patch_doc: pd } = applyTemplateResult(wolf(), tpl, [{ id: 'c1/e0', option_indices: [0, 1, 2, 3] }, ]);
  const names = creature.stat_block.offense.offensive_actions.map((a) => a.name);
  assert.ok(names.includes('Wing Gust') && names.includes('Tail Sweep') && !names.includes('Pack Attack'), 'each option still adds its ability');
  const options = pd.selections[0].selection.options;
  assert.deepEqual(options.map((o) => o.missing), [['Draconic Momentum'], undefined, undefined, ['Draconic Frenzy', 'pack attack']],
    'a false conditional is not missing; no such list is; a wrong-case name is; each name once');
  assert.equal(tpl.monster_template.changes[1].effects[0].selection.options[0].missing, undefined, 'marked on a copy');
  assert.deepEqual(pd.missing_removals, [
    { selection_id: 'c1/e0', option_index: 0, name: 'Draconic Momentum', target: OA },
    { selection_id: 'c1/e0', option_index: 3, name: 'Draconic Frenzy', target: '$.defense.reactive_abilities' },
    { selection_id: 'c1/e0', option_index: 3, name: 'pack attack', target: OA },
    { selection_id: 'c1/e0', option_index: 3, name: 'Draconic Frenzy', target: '$.defense.reactive_abilities' },
  ], "the template's own removal of Human isn't reported; 'pack attack' is missing by its case");
  const sent = applyTemplateResult(wolf(), tpl, [{ id: 'c1/e0', effects: [{ operation: 'remove_item', target: OA, name: 'Nothing' }] }]);
  assert.equal(sent.patch_doc.missing_removals, null, "the client's own effects aren't reported");
  // A removal with no readable target is neither marked nor reported; picking it fails as it always has.
  const bad = { name: 'Bad', monster_template: { changes: [{ change_category: 'abilities', effects: [{ operation: 'select', target: OA, selection: { options: [{ effects: [{ operation: 'remove_item', name: 'x' }] }] } }] }] } };
  assert.equal(applyTemplateResult(wolf(), bad).patch_doc.selections[0].selection.options[0].missing, undefined);
  assert.throws(() => applyTemplateResult(wolf(), bad, [{ id: 'c0/e0', option_indices: [0] }]), /apply selection "c0\/e0"/);
});

// c6b6: remove_item takes names, a list, the same as one remove_item per name (exact match; a name the creature
// lacks is skipped). name with names, or names that isn't a non-empty list of strings, is an error. In a picked
// option, each missing name is its own missing-removal entry (a2cw).
test('c6b6: remove_item with names removes each name exactly, and refuses a malformed list', () => {
  const doc = () => ({ stat_block: { list: ['Grab', { name: 'Human' }, { name: 'human' }, { name: 'Humanoid' }, 3, {}] } });
  const names = (list) => run(doc(), { operation: 'remove_item', target: '$.list', names: list }).list;
  assert.deepEqual(names(['Grab', 'Human', 'Humanoid', 'Animal']), [{ name: 'human' }, 3, {}], 'each name exactly; Animal, missing, is skipped');
  assert.deepEqual(names(['Human']), run(doc(), { operation: 'remove_item', target: '$.list', name: 'Human' }).list, 'one name is remove_item with name');
  for (const [bad, why] of [[{ name: 'Grab', names: ['Human'] }, /name and names together/], [{ names: [] }, /non-empty list of strings/],
    [{ names: ['Human', 3] }, /non-empty list of strings/], [{ names: 'Human' }, /non-empty list of strings/]]) {
    assert.throws(() => run(doc(), { operation: 'remove_item', target: '$.list', ...bad }), why, JSON.stringify(bad));
  }
  assert.throws(() => run(doc(), { operation: 'remove_item', target: '$.nowhere', names: [] }), /non-empty list of strings/, 'malformed, even where the target resolves to nothing');
  const lists = { stat_block: { groups: [{ list: [{ name: 'A' }, { name: 'B' }] }, { list: [{ name: 'B' }, { name: 'C' }] }] } };
  assert.deepEqual(run(lists, { operation: 'remove_item', target: '$.groups[*].list', names: ['B', 'C'] }).groups, [{ list: [{ name: 'A' }] }, {}], 'a wildcard target: each list (one emptied loses its key, as with name)');
});

test('c6b6: in a picked option, each name a names removal misses is marked and reported on its own', () => {
  const wolf = () => data('monsters/monster_core/wolf.json');
  const OA = '$.offense.offensive_actions';
  const tpl = { name: 'Lister', monster_template: { changes: [{ change_category: 'abilities', effects: [{ operation: 'select', target: OA, selection: { options: [
    { name: 'list', effects: [{ operation: 'remove_item', target: OA, names: ['Draconic Momentum', 'Pack Attack', 'pack attack'] }] },
    { name: 'bad', effects: [{ operation: 'remove_item', target: OA, names: [] }] },
    { name: 'twice', effects: [{ operation: 'remove_item', target: OA, names: ['Nope', 'Nope'] }] },
    { name: 'both', effects: [{ operation: 'remove_item', target: OA, name: 'Nope', names: ['Nope'] }] },
  ] } }] }] } };
  const { creature, patch_doc: pd } = applyTemplateResult(wolf(), tpl, [{ id: 'c0/e0', option_indices: [0] }]);
  assert.ok(!creature.stat_block.offense.offensive_actions.some((a) => a.name === 'Pack Attack'));
  assert.deepEqual(pd.selections[0].selection.options.map((o) => o.missing), [['Draconic Momentum', 'pack attack'], undefined, ['Nope'], undefined],
    'a malformed list is neither marked nor reported; a name listed twice is marked once');
  assert.deepEqual(applyTemplateResult(wolf(), tpl, [{ id: 'c0/e0', option_indices: [2] }]).patch_doc.missing_removals.map((m) => m.name), ['Nope', 'Nope'], 'and reported each time, as two effects would be');
  assert.throws(() => applyTemplateResult(wolf(), tpl, [{ id: 'c0/e0', option_indices: [3] }]), /apply selection "c0\/e0": remove_item: name and names together/);
  assert.deepEqual(pd.missing_removals, [
    { selection_id: 'c0/e0', option_index: 0, name: 'Draconic Momentum', target: OA },
    { selection_id: 'c0/e0', option_index: 0, name: 'pack attack', target: OA },
  ]);
  assert.throws(() => applyTemplateResult(wolf(), tpl, [{ id: 'c0/e0', option_indices: [1] }]), /apply selection "c0\/e0": remove_item: names must be a non-empty list of strings/);
});

// 761r: add_item on a filtered target makes the missing list on every matching block, as [*] does, even when another
// matching block already has one (King Merlokrep's first spell block missed its note). A Strike or a Rituals block
// that the filter passes over, or that has no spells, is left alone.
test('761r: add_item on a filter target adds to every matching block, making a missing list', () => {
  const doc = () => ({ stat_block: { offense: { offensive_actions: [
    { name: 'Jaws', attack: { name: 'jaws' } },
    { name: 'Arcane Spells', spells: { spell_type: 'Spontaneous' } },
    { name: 'Arcane Spells', spells: { spell_type: 'Spontaneous', notes: ['Signature Spells'] } },
    { name: 'Rituals', spells: { spell_type: 'Rituals' } },
  ] } } });
  const target = "$.offense.offensive_actions[?(@.spells.spell_type != 'Rituals')].spells.notes";
  const acts = run(doc(), { operation: 'add_item', target, item: 'N' }).offense.offensive_actions;
  assert.deepEqual(acts.map((a) => a.spells?.notes), [undefined, ['N'], ['Signature Spells', 'N'], undefined]);
  assert.deepEqual(acts[0], { name: 'Jaws', attack: { name: 'jaws' } }, 'a Strike gets no spells');
  const none = doc();
  delete none.stat_block.offense.offensive_actions[2].spells.notes;
  assert.deepEqual(run(none, { operation: 'add_item', target, item: 'N' }).offense.offensive_actions.map((a) => a.spells?.notes), [undefined, ['N'], ['N'], undefined], 'as before when none has one');
  const last = { stat_block: { list: ['a', 'b'] } };
  assert.deepEqual(run(last, { operation: 'add_item', target: "$.list[?(@ == 'a')]", item: 'N' }).list, [['N'], 'b'], 'a filter as the last segment resolves as before');
  const nested = { stat_block: { g: [{ k: 1, l: ['a', 'b'] }, { k: 2, l: ['c'] }] } };
  assert.deepEqual(run(nested, { operation: 'add_item', target: "$.g[?(@.k == 1)].l[?(@ == 'a')]", item: 'N' }).g[0].l, [['N'], 'b'], 'and under an earlier filter too (2g2h)');
  assert.deepEqual(run(nested, { operation: 'add_item', target: '$.g[?(@.k == 1)].l[0]', item: 'N' }).g[0].l, [['N'], 'b'], 'a last [N] names an element too');
  assert.deepEqual(run(nested, { operation: 'add_item', target: "$.g[?(@.k == 2)].l[?(@ == 'zzz')]", item: 'N' }).g, nested.stat_block.g, 'a last filter that matches nothing: nothing made');
});

// oi7i: add_items on a [*] or filter target makes the missing list on every matching block, as 761r does for add_item.
// Orochi's body block had no list and its head block had one, so a granted HP ability went on the head only.
test('oi7i: add_items on a [*] or filter target gives every matching block the list it lacks', () => {
  const orochi = () => ({ stat_block: { defense: { hitpoints: [
    { name: 'body', hp: 400 },
    { name: 'head', hp: 60, automatic_abilities: [{ name: 'Multiple Heads' }] },
  ] } } });
  const heal = { name: 'Void Healing', ability_category: 'hp_automatic' };
  const names = (out) => out.defense.hitpoints.map((h) => h.automatic_abilities?.map((a) => a.name));
  const add = (doc, target, item = heal) => names(run(doc, { operation: 'add_items', target, item }));
  assert.deepEqual(add(orochi(), '$.defense.hitpoints[*].automatic_abilities'), [['Void Healing'], ['Multiple Heads', 'Void Healing']], '[*]: the body too');
  assert.deepEqual(add(orochi(), "$.defense.hitpoints[?(@.hp > 50)].automatic_abilities"), [['Void Healing'], ['Multiple Heads', 'Void Healing']], 'a filter: the same');
  assert.deepEqual(add(orochi(), "$.defense.hitpoints[?(@.name == 'body')].automatic_abilities"), [['Void Healing'], ['Multiple Heads']], 'a block the filter passes over gets no list');
  const has = orochi();
  has.stat_block.defense.hitpoints[1].automatic_abilities.push({ name: 'Void Healing' });
  assert.deepEqual(add(has, '$.defense.hitpoints[*].automatic_abilities'), [['Void Healing'], ['Multiple Heads', 'Void Healing']], 'a block that has it already does not get it twice');
  const both = { stat_block: { defense: { hitpoints: [{ name: 'body', hp: 400 }, { name: 'head', hp: 60 }] } } };
  assert.deepEqual(add(both, '$.defense.hitpoints[*].automatic_abilities'), [['Void Healing'], ['Void Healing']], 'as before when none has one');
  const lists = () => ({ stat_block: { g: [{ l: ['a', 'b'] }, { l: ['c'] }] } });
  for (const target of ['$.g[*].l[*]', "$.g[*].l[?(@ == 'a')]"]) {
    assert.doesNotThrow(() => run(lists(), { operation: 'add_items', target, item: 'N' }), `${target}: a last [*] or filter names elements, as before`);
  }
});

// mot5: printed DC rules ("the moderate DC for a creature of its level"), as pfsrd2-data-api's Go (api/fill-dc-mot5).
test('value_from: moderate_spell_dc_for_level, dc_for_level (-1..25) and "+ N" / "- N" after any piped operator (mot5)', () => {
  const doc = (level) => ({ stat_block: { creature_type: { level }, statistics: { skills: [{ value: 9 }, { value: 14 }] }, defense: { ac: { value: 20 } } } });
  const set = (value_from, level = 5, extra = {}) => run(doc(level), { operation: 'replace', target: '$.defense.ac.value', value_from, ...extra }).defense.ac.value;
  assert.equal(set('$.creature_type.level | moderate_spell_dc_for_level'), 19);
  assert.equal(set('$.creature_type.level | dc_for_level'), 20);
  assert.equal(set('$.creature_type.level | dc_for_level', -1), 13, 'level -1: 13, as the level -1 creatures print');
  assert.equal(set('$.creature_type.level | dc_for_level', -3), 13, 'below -1: the level -1 row');
  assert.equal(set('$.creature_type.level | dc_for_level', 0), 14, 'level 0: the table\'s first row');
  assert.deepEqual([-1, 0].map((l) => set('$.creature_type.level | moderate_spell_dc_for_level', l)), [13, 13], 'as GM Core\'s spell DC table prints');
  assert.equal(set('$.creature_type.level | dc_for_level', 30), 50, 'past 25: the level 25 row');
  assert.equal(set('$.creature_type.level | moderate_spell_dc_for_level', 30), 45, 'the other tables stop at 24');
  assert.equal(set('$.creature_type.level | dc_for_level - 1'), 19, 'legacy Werecreature: the DC minus 1');
  assert.equal(set('$.creature_type.level | dc_for_level + 2'), 22);
  assert.equal(set('$.statistics.skills[*].value | max + 10'), 24, 'after max');
  assert.equal(set('$.statistics.skills[*].value | min - 4'), 5, 'after min');
  assert.equal(set('$.creature_type.level | dc_for_level - 1', 5, { minimum: 25 }), 25, 'then the minimum, last');
  assert.equal(set('$.statistics.skills[*].value | max / 2'), 5, 'a divide is unchanged');
  for (const bad of ['| max + x', '| max - -1', '| max + 2 / 3', '| max * x', '| max / +2', '| max x+1']) {
    assert.throws(() => set(`$.statistics.skills[*].value ${bad}`), /invalid (offset|factor)|unknown value_from operator/, bad);
  }
  assert.equal(set('$.missing | max + 2'), 20, 'a source that matches nothing: skipped, no error');
  const up = run(doc(5), { operation: 'adjustment', target: '$.creature_type.level', value: 1 }, { operation: 'replace', target: '$.defense.ac.value', value_from: '$.creature_type.level | dc_for_level' });
  assert.equal(up.defense.ac.value, 22, 'the level is read when the effect runs: the level change first');
});

const save = (dc, type = 'Will') => ({ save_type: type, ...(dc === undefined ? {} : { dc }) });
const ab = (name, ...saves) => ({ name, ability: { name, saving_throw: saves } });
const dcs = (out) => out.offense.offensive_actions.map((a) => a.ability.saving_throw.map((s) => s.dc));
const fillByName = (name, value_from = '$.creature_type.level | moderate_spell_dc_for_level', extra = {}) => ({
  operation: 'fill', target: `$.offense.offensive_actions[?(@.name=='${name}')].ability.saving_throw[*].dc`, value_from, ...extra });

test('fill: a key with no value (absent or null) gets one; a value, even 0, stays; nothing is made on the way (mot5)', () => {
  const doc = () => ({ stat_block: { creature_type: { level: 5 }, defense: { ac: {}, hp: { value: null }, zero: { value: 0 }, n: 3 } } });
  const fill = (target, value = 7) => run(doc(), { operation: 'fill', target, value }).defense;
  assert.equal(fill('$.defense.ac.value').ac.value, 7, 'absent');
  assert.equal(fill('$.defense.hp.value').hp.value, 7, 'null');
  assert.equal(fill('$.defense.zero.value').zero.value, 0, 'an existing 0');
  assert.deepEqual(fill('$.defense.missing.value').missing, undefined, 'a missing parent: skipped');
  assert.equal(fill('$.defense.n.value').n, 3, 'a parent that is not an object: skipped');
  assert.deepEqual(run(doc(), { operation: 'fill', target: '$.top', value: { a: 1 } }).top, { a: 1 }, 'a top-level key');
  for (const target of ['$.defense.list[*]', '$', '$.']) assert.throws(() => run(doc(), { operation: 'fill', target, value: 1 }), /ends in a key|empty path/, target);
  const plain = run(doc(), { operation: 'fill', target: '$.defense.ac.value', value_from: '$.missing' }, { operation: 'fill', target: '$.defense.ac.value', value: 5 }, { operation: 'fill', target: '$.defense.ac.value', value: 6 });
  assert.equal(plain.defense.ac.value, 5, 'no [*]: every effect runs too, so the first with a value wins');
  assert.throws(() => run(doc(), { operation: 'fill', target: '$.defense.ac.value' }), /needs a value or value_from/);
});

test('fill: every match a target reaches, Flat Checks left alone; the first effect with a value wins (mot5)', () => {
  const doc = (...abilities) => ({ stat_block: { creature_type: { level: 5 }, offense: { offensive_actions: abilities } } });
  assert.deepEqual(dcs(run(doc(ab('Breath', save(), save(undefined, 'Flat Check'), save(25))), fillByName('Breath'))), [[19, undefined, 25]]);
  assert.deepEqual(dcs(run(doc(ab('Breath', save()), ab('Breath', save()), ab('Bite', save())), fillByName('Breath'))), [[19], [19], [undefined]],
    'two same-named abilities, both empty: both filled');
  assert.deepEqual(dcs(run(doc(ab('Breath', save(30)), ab('Breath', save())), fillByName('Breath'))), [[30], [19]], 'one with a DC, one without: only the empty one');
  const wild = run(doc(ab('A', save()), ab('B', save(12))), { operation: 'fill', target: '$.offense.offensive_actions[*].ability.saving_throw[*].dc', value: 9 });
  assert.deepEqual(dcs(wild), [[9], [12]], 'a [*] target');
  const shared = run(doc(ab('Breath', save())), fillByName('Breath', '$.missing'), fillByName('Breath', '$.creature_type.level | dc_for_level'), fillByName('Breath', undefined, { value: 1 }));
  assert.deepEqual(dcs(shared), [[20]], 'a source that finds nothing leaves the key to the next; the next with a value wins');
});

test('base_has_no_dc: the creature as the template received it has no save DC (mot5, Divine Warden)', () => {
  const doc = (sb) => ({ stat_block: { creature_type: { level: 5 }, offense: { offensive_actions: [] }, ...sb } });
  const grant = { operation: 'add_item', target: '$.offense.offensive_actions', item: ab('Divine Destruction', save()) };
  const grant2 = { operation: 'add_item', target: '$.offense.offensive_actions', item: ab('Divine Smite', save()) };
  const fill = { ...fillByName('Divine Destruction'), conditional: 'base_has_no_dc' };
  const fill2 = { ...fillByName('Divine Smite'), conditional: 'base_has_no_dc' };
  const filled = (sb, ...extra) => {
    const out = run(doc(sb), grant, grant2, fill, fill2, ...extra);
    return out.offense.offensive_actions.filter((a) => a.name.startsWith('Divine')).map((a) => a.ability.saving_throw[0].dc);
  };
  assert.deepEqual(filled({}), [19, 19], 'no DCs, two new DC abilities: both filled (the first fill does not stop the second)');
  assert.deepEqual(filled({ defense: { automatic_abilities: [{ name: 'Aura', saving_throw: [save(10, 'Flat Check')] }] } }), [19, 19], 'only a Flat Check: filled');
  assert.deepEqual(filled({ offense: { offensive_actions: [{ name: 'Spells', spells: { saving_throw: { dc: 20 } } }] } }), [undefined, undefined], 'only a spell DC: not filled');
  assert.deepEqual(filled({ offense: { offensive_actions: [{ name: 'Spells', spells: { saving_throw: [save(), save(20)] } }] } }), [undefined, undefined], 'a spell list\'s saves as a list');
  assert.deepEqual(filled({ defense: { automatic_abilities: [{ name: 'X', saving_throw: save(20) }] } }), [undefined, undefined], 'an ability\'s save as one object');
  assert.deepEqual(filled({ creature_type: { level: 5, knowledge: [{ dc: 20 }], family: { dc: 18 } } }), [19, 19], 'only knowledge DCs and a family\'s: filled');
  for (const where of [{ defense: { automatic_abilities: [{ name: 'X', saving_throw: [save(20)] }] } }, { defense: { reactive_abilities: [{ name: 'X', saving_throw: [save(20)] }] } },
    { interaction_abilities: [{ name: 'X', saving_throw: [save(20)] }] }, { offense: { offensive_actions: [ab('Bite', save(20))] } }]) {
    assert.deepEqual(filled(where), [undefined, undefined], JSON.stringify(where));
  }
  const and = (cond) => run(doc({}), grant, { ...fillByName('Divine Destruction'), conditional: cond }).offense.offensive_actions[0].ability.saving_throw[0].dc;
  assert.equal(and('base_has_no_dc && $.creature_type.level == 5'), 19, 'joined with a true term');
  assert.equal(and('$.creature_type.level == 4 && base_has_no_dc'), undefined, 'joined with a false term');
  assert.equal(and('base_has_no_dc==1'), undefined, 'only as a whole term');
});

test('base_has_no_dc in a select: offered by the base creature\'s answer, listed as written (mot5)', () => {
  const doc = (dc) => ({ stat_block: { creature_type: { level: 5 }, offense: { offensive_actions: dc === undefined ? [] : [ab('Bite', save(dc))] } } });
  const tpl = { name: 'S', monster_template: { changes: [
    { change_category: 'grant', effects: [{ operation: 'add_item', target: '$.offense.offensive_actions', item: ab('Gaze', save(22)) }] },
    { change_category: 'pick', effects: [{ operation: 'select', target: '$.offense.offensive_actions', conditional: 'base_has_no_dc',
      selection: { options: [{ name: 'Glare', effects: [{ operation: 'adjustment', target: '$.creature_type.level', value: 1, conditional: 'base_has_no_dc' }] }] } }] },
  ] } };
  const none = applyTemplateResult(doc(), tpl);
  assert.deepEqual(none.patch_doc.selections.map((s) => [s.id, s.conditional]), [['c1/e0', 'base_has_no_dc']], 'the base had no DC, though the grant added one');
  assert.deepEqual(applyTemplateResult(doc(18), tpl).patch_doc.selections, [], 'the base had one: not offered');
});

test('base_has_no_dc only inside a select option: still worked out on the base creature (mot5)', () => {
  const doc = (dc) => ({ stat_block: { creature_type: { level: 5 }, offense: { offensive_actions: [ab('Gaze', save(dc))] } } });
  const tpl = { name: 'S', monster_template: { changes: [
    { change_category: 'grant', effects: [{ operation: 'add_item', target: '$.offense.offensive_actions', item: ab('Glare', save(22)) }] },
    { change_category: 'pick', effects: [{ operation: 'select', target: '$.offense.offensive_actions',
      selection: { options: [{ name: 'Up', effects: [{ operation: 'adjustment', target: '$.creature_type.level', value: 1, conditional: 'base_has_no_dc' }] }] } }] },
  ] } };
  const level = (dc) => applyTemplate(doc(dc), tpl, [{ id: 'c1/e0', option_indices: [0] }]).stat_block.creature_type.level;
  assert.equal(level(undefined), 6, 'the base had no DC (the grant added one): applied');
  assert.equal(level(18), 5, 'the base had one: not applied');
});

// ---- level_value: numbers print makes equal to the creature's level (6vuhg). As pfsrd2-data-api's level_value_test.go. ----
const lvMark = (times, minimum) => ({ level_value: { times, ...(minimum === undefined ? {} : { minimum }) } });
const lvRes = (rest, ...except) => ({ name: 'all', subtype: 'resistance', ...(except.length ? { modifiers: except.map((name) => ({ name })) } : {}), ...rest });
const lvUp = (value) => ({ operation: 'adjustment', target: '$.creature_type.level', value });
const lvAdd = (rest, ...except) => ({ operation: 'add_item', target: '$.defense.hitpoints[*].resistances', item: lvRes(rest, ...except) });
const lvHeal = (rest, more) => ({ operation: 'add_item', target: '$.defense.hitpoints[*].automatic_abilities', item: { name: 'fast healing', ...rest }, ...more });
const lvDoc = (level, hp, type = {}) => ({ stat_block: { creature_type: { ...type, ...(level === null ? {} : { level }) }, defense: { hitpoints: [hp] } } });
// Each step is one change; with the patch document too, which must not fall back to recording the whole apply again.
const lvRun = (doc, steps) => {
  const template = { monster_template: { changes: steps.map((s) => ({ change_category: 'test', effects: [s].flat() })) } };
  const out = applyTemplate(doc, template);
  const said = [];
  assert.deepEqual(applyTemplateResult(doc, template, [], { warn: (m) => said.push(m) }).creature, out);
  assert.deepEqual(said.filter((m) => !/level_value on|resolves to nothing/.test(m)), []);
  return out.stat_block;
};

test('level_value: worked out when added, follows each later level change once, and merges with a same-name item', () => {
  const one = lvMark(1);
  const cases = {
    'added at the level, then follows it': [7, [], [lvAdd(one), lvUp(1)], [lvRes({ value: 8, ...one })]],
    'twice': [6, [], [lvAdd(lvMark(2)), lvUp(1)], [lvRes({ value: 14, ...lvMark(2) })]],
    'half, rounded down': [7, [], [lvAdd(lvMark(0.5))], [lvRes({ value: 3, ...lvMark(0.5) })]],
    'half, odd to even': [7, [], [lvAdd(lvMark(0.5)), lvUp(1)], [lvRes({ value: 4, ...lvMark(0.5) })]],
    'not moved by its own change': [6, [], [[lvUp(1), lvAdd(one)]], [lvRes({ value: 7, ...one })]],
    'level first or last, the same': [7, [], [lvUp(1), lvAdd(one)], [lvRes({ value: 8, ...one })]],
    'minimum holds, then passes': [1, [], [lvAdd(lvMark(1, 3)), lvUp(1), lvUp(2)], [lvRes({ value: 4, ...lvMark(1, 3) })]],
    'level -1 gives 0': [-1, [], [lvAdd(one)], [lvRes({ value: 0, ...one })]],
    'half of -1 is 0 too, then up': [-1, [], [lvAdd(lvMark(0.5)), lvUp(3)], [lvRes({ value: 1, ...lvMark(0.5) })]],
    "a GM's bonus stays": [7, [lvRes({ value: 10, ...one })], [lvUp(1)], [lvRes({ value: 11, ...one })]],
    'weak lowers it': [7, [lvRes({ value: 7, ...one })], [lvUp(-1)], [lvRes({ value: 6, ...one })]],
    'its own text follows': [7, [{ ...lvRes({ value: 7, ...one }), name: 'all 7', text: '7, not 17' }], [lvUp(1)], [{ ...lvRes({ value: 8, ...one }), name: 'all 8', text: '8, not 17' }]],
    'unmarked stays': [7, [lvRes({ value: 7 })], [lvUp(1)], [lvRes({ value: 7 })]],
    'printed tie takes the mark': [7, [lvRes({ value: 7 })], [lvAdd(one), lvUp(1)], [lvRes({ value: 8, ...lvMark(1, 7) })]],
    'printed higher waits for the level': [6, [lvRes({ value: 7 })], [lvAdd(one), lvUp(1)], [lvRes({ value: 7, ...lvMark(1, 7) })]],
    'then passes it': [6, [lvRes({ value: 7 })], [lvAdd(one), lvUp(1), lvUp(1)], [lvRes({ value: 8, ...lvMark(1, 7) })]],
    'and never drops below it': [6, [lvRes({ value: 7 })], [lvAdd(one), lvUp(2), lvUp(-4)], [lvRes({ value: 7, ...lvMark(1, 7) })]],
    'printed lower': [7, [lvRes({ value: 3 })], [lvAdd(one)], [lvRes({ value: 7, ...lvMark(1, 3) })]],
    'marked, then an unmarked higher': [5, [lvRes({ value: 5, ...one })], [lvAdd({ value: 9 })], [lvRes({ value: 9, ...lvMark(1, 9) })]],
    'marked, then an unmarked lower': [5, [lvRes({ value: 5, ...one })], [lvAdd({ value: 3 })], [lvRes({ value: 5, ...lvMark(1, 3) })]],
    "the mark's own minimum is higher": [2, [lvRes({ value: 2 })], [lvAdd(lvMark(1, 6))], [lvRes({ value: 6, ...lvMark(1, 6) })]],
    "two marks, the higher's stays": [5, [lvRes({ value: 5, ...one })], [lvAdd(lvMark(2))], [lvRes({ value: 10, ...lvMark(2) })]],
    'two marks, the first is higher': [5, [lvRes({ value: 10, ...lvMark(2) })], [lvAdd(one)], [lvRes({ value: 10, ...lvMark(2) })]],
    'other modifiers join, each as it was': [5, [lvRes({ value: 9 }, 'except silver')], [lvAdd(one)], [lvRes({ value: 9 }, 'except silver'), lvRes({ value: 5, ...one })]],
    'covered by other modifiers only': [5, [lvRes({ value: 9 })], [lvAdd(one, 'except silver')], [lvRes({ value: 9 })]],
    'merges, then drops what it covers': [5, [lvRes({ value: 5 }, 'except silver'), lvRes({ value: 3 })], [lvAdd(one)], [lvRes({ value: 5, ...lvMark(1, 3) })]],
    'merges though a broader one covers': [5, [lvRes({ value: 9 }), lvRes({ value: 3 }, 'except silver')], [lvAdd(one, 'except silver')], [lvRes({ value: 9 }), lvRes({ value: 5, ...lvMark(1, 3) }, 'except silver')]],
    'no level, minimum': [null, [], [lvAdd(lvMark(1, 3))], [lvRes({ value: 3, ...lvMark(1, 3) })]],
    'a bad mark on the creature stays': [7, [lvRes({ value: 7, ...lvMark(3) })], [lvUp(1)], [lvRes({ value: 7, ...lvMark(3) })]],
    'a mark with no number there stays': [7, [lvRes(one)], [lvUp(1)], [lvRes(one)]],
    'a good mark replaces a bad one': [7, [lvRes({ value: 7, ...lvMark(3) })], [lvAdd(one)], [lvRes({ value: 7, ...lvMark(1, 7) })]],
  };
  for (const [name, [level, resistances, steps, want]] of Object.entries(cases)) {
    assert.deepEqual(lvRun(lvDoc(level, resistances.length ? { resistances } : {}), steps).defense.hitpoints[0].resistances, want, name);
  }
  assert.deepEqual(lvRun(lvDoc(null, {}), [lvAdd(one)]).defense.hitpoints, [{}], 'no level, no minimum: nothing');
  const heal = (level, have, ...steps) => lvRun(lvDoc(level, { automatic_abilities: have }), steps).defense.hitpoints[0].automatic_abilities;
  assert.deepEqual(heal(7, [{ name: 'Fast Healing', value: 10 }], lvHeal(one), lvUp(3), lvUp(1)), [{ name: 'Fast Healing', value: 11, ...lvMark(1, 10) }], 'fast healing merges as well');
  assert.deepEqual(heal(0, [], lvHeal(one), lvUp(1)), [{ name: 'fast healing', value: 1, ...one }], 'a level 0 Bloody, then Elite');
  assert.deepEqual(heal(7, [], { operation: 'add_items', target: '$.defense.hitpoints[*].automatic_abilities', item: { name: 'x', value: 9, ...one } }, lvUp(1)), [{ name: 'x', value: 10, ...one }], 'add_items keeps the number given');
  const skills = lvRun({ stat_block: { creature_type: { level: 7 }, statistics: { skills: [{ name: 'Athletics', value: 9, ...one }] } } }, [{ operation: 'replace', target: '$.creature_type', value: { level: 10 } }]).statistics.skills;
  assert.equal(skills[0].value, 12, 'a level replaced with its section, the patch document recorded once');
  const family = { options: [{ name: 'all', value: 7, ...one }] };
  assert.deepEqual(lvRun(lvDoc(7, {}, { family }), [lvUp(1)]).creature_type.family, family, "an embedded family's options stay");
});

// a2s8d: a ghost's 'all damage' resistance, 5, then 10 from 9th level and 15 from 16th (Monster Core p. 160).
test('level_value steps: the number of the last step reached, through each level change, and merged with a same-name item', () => {
  const [pairs, last] = [[[-1, 5], [9, 10], [16, 15]], [16, 15]];
  const ghost = (minimum) => ({ level_value: { steps: pairs, ...(minimum === undefined ? {} : { minimum }) } });
  const cases = {
    'added at each side of a step': [8, [], [lvAdd(ghost())], [lvRes({ value: 5, ...ghost() })]],
    'on the step': [9, [], [lvAdd(ghost())], [lvRes({ value: 10, ...ghost() })]],
    'past the last': [24, [], [lvAdd(ghost())], [lvRes({ value: 15, ...ghost() })]],
    'Noble + Ghost, +1 level stays 5': [5, [], [lvAdd(ghost()), lvUp(1)], [lvRes({ value: 5, ...ghost() })]],
    '+4 levels, to 9th': [5, [], [lvAdd(ghost()), lvUp(4)], [lvRes({ value: 10, ...ghost() })]],
    'over two steps, then back': [8, [], [lvAdd(ghost()), lvUp(8), lvUp(-1)], [lvRes({ value: 10, ...ghost() })]],
    'below the first level, the first value': [1, [], [lvAdd({ level_value: { steps: [[5, 3], last] } })], [lvRes({ value: 3, level_value: { steps: [[5, 3], last] } })]],
    'one step never moves': [1, [], [lvAdd({ level_value: { steps: [[1, 5]] } }), lvUp(9)], [lvRes({ value: 5, level_value: { steps: [[1, 5]] } })]],
    'minimum holds, then passes': [5, [], [lvAdd(ghost(7)), lvUp(4)], [lvRes({ value: 10, ...ghost(7) })]],
    'never below 0': [1, [], [lvAdd({ level_value: { steps: [[1, -5]] } })], [lvRes({ value: 0, level_value: { steps: [[1, -5]] } })]],
    "a GM's bonus stays": [8, [lvRes({ value: 7, ...ghost() })], [lvUp(1)], [lvRes({ value: 12, ...ghost() })]],
    'its own text follows': [8, [{ ...lvRes({ value: 5, ...ghost() }), text: 'all damage 5, within 5 feet' }], [lvUp(1)], [{ ...lvRes({ value: 10, ...ghost() }), text: 'all damage 10, within 5 feet' }]],
    'printed higher waits for the step': [5, [lvRes({ value: 7 })], [lvAdd(ghost()), lvUp(1)], [lvRes({ value: 7, ...ghost(7) })]],
    'then passes it': [5, [lvRes({ value: 7 })], [lvAdd(ghost()), lvUp(4)], [lvRes({ value: 10, ...ghost(7) })]],
    'marked, then an unmarked higher': [5, [lvRes({ value: 5, ...ghost() })], [lvAdd({ value: 12 })], [lvRes({ value: 12, ...ghost(12) })]],
    "steps and times, the higher's stays": [12, [lvRes({ value: 10, ...ghost() })], [lvAdd(lvMark(1))], [lvRes({ value: 12, ...lvMark(1) })]],
    'the first is higher': [6, [lvRes({ value: 6, ...lvMark(1) })], [lvAdd({ level_value: { steps: [[1, 2]] } })], [lvRes({ value: 6, ...lvMark(1) })]],
    'no level: the minimum': [null, [], [lvAdd(ghost(3))], [lvRes({ value: 3, ...ghost(3) })]],
    'a bad one on the creature stays': [8, [lvRes({ value: 5, level_value: { steps: [[9, 10], [1, 5]] } })], [lvUp(1)], [lvRes({ value: 5, level_value: { steps: [[9, 10], [1, 5]] } })]],
  };
  for (const [name, [level, resistances, changes, want]] of Object.entries(cases)) {
    assert.deepEqual(lvRun(lvDoc(level, resistances.length ? { resistances } : {}), changes).defense.hitpoints[0].resistances, want, name);
  }
  assert.deepEqual(lvRun(lvDoc(null, {}), [lvAdd(ghost())]).defense.hitpoints, [{}], 'no level, no minimum: nothing');
  // The merged mark is a copy: the item's own steps aren't shared with the creature.
  const item = lvAdd(ghost());
  const out = lvRun(lvDoc(5, { resistances: [lvRes({ value: 7 })] }), [item]);
  out.defense.hitpoints[0].resistances[0].level_value.steps[0][1] = 99;
  assert.equal(item.item.level_value.steps[0][1], 5);
});

test('level_value: only the marked number moves in its text, not an equal distance, duration, die, DC, level or part of another number', () => {
  const text = (from, by, was) => lvRun(lvDoc(from, { resistances: [{ ...lvRes({ value: from, ...lvMark(1) }), text: was }] }), [lvUp(by)]).defense.hitpoints[0].resistances[0].text;
  const stays = ['within 6 feet', 'a 6-foot aura', 'a 6-foot-wide line', '6 ft.', '6 miles', 'for 6 rounds', '6 minutes', '6 hours', '6-hour rest', '6 days', '6 squares', '6 or 12 feet', '6 to 9 rounds', '6d6 fire', '1d6 fire', '2d6+6d8', 'the 6th round', 'level 6',
    'levels 6 and up', '6th-level', 'DC 6', 'DC 15/6', 'the DC to Escape is 6', 'a DC 6 flat check', 'AC 6', '6.5', '1.6', '6,000', '1,6000', '16', '60', '6%'];
  for (const s of stays) assert.equal(text(6, 1, s), s);
  const moves = { 'fire 6': 'fire 7', 'fast healing 6 (within 6 feet of ash)': 'fast healing 7 (within 6 feet of ash)', 'regains 6 HP for 6 rounds, 6 HP at most': 'regains 7 HP for 6 rounds, 7 HP at most', '6': '7', '6, not 16': '7, not 16', '6.': '7.', '+6': '+7', '6/12': '7/12',
    '6 (DC 6)': '7 (DC 6)', '6 damage each round': '7 damage each round', '6 damage, DC 16, then 6': '7 damage, DC 16, then 7', '1d6+6': '1d6+7' };
  for (const [was, want] of Object.entries(moves)) assert.equal(text(6, 1, was), want);
  assert.equal(text(7, -1, 'fire 7, 7 feet'), 'fire 6, 7 feet');
});

test('level_value: a bad mark in what a change adds fails the apply, even where the effect would do nothing', () => {
  const add_items = (item) => ({ operation: 'add_items', target: '$.defense.hitpoints[*].automatic_abilities', item });
  for (const [effect, why] of [
    [lvAdd(lvMark(3)), /times/], [lvAdd({ level_value: {} }), /times/], [lvAdd({ level_value: 1 }), /times/], [lvAdd(lvMark(1, '3')), /minimum/],
    ...[[], 5, null, undefined, [5], [[1]], [[1, 5, 6]], [['1', 5]], [[1.5, 5]], [[1, '5']], [[1, null]], [[5, 1], [5, 2]], [[5, 1], [1, 2]], [[1, 5], null]].map((steps) => [lvAdd({ level_value: { steps } }), /steps must be/]),
    [lvAdd({ level_value: { steps: [[1, 5]], times: 1 } }), /not both/], [lvAdd({ level_value: { steps: [[1, 5]], minimum: '3' } }), /minimum/],
    [lvAdd({ value: 5, ...lvMark(1) }), /not with/], [{ ...lvAdd(lvMark(1)), value_from: '$.creature_type.level' }, /not with/],
    [add_items({ name: 'x', ...lvMark(1) }), /no value/], [lvHeal({ ability: lvRes(lvMark(1)) }), /no value/],
    [{ ...lvAdd(lvMark(3)), conditional: '$.creature_type.level > 20' }, /times/], [{ ...lvAdd(lvMark(3)), target: '$.nowhere[*].list' }, /times/],
  ]) assert.throws(() => applyTemplate(lvDoc(7, {}), { monster_template: { changes: [{ effects: [effect] }] } }), why, JSON.stringify(effect));
});

test('an AC note that gives the whole AC moves with it, and a bonus or a page number doesn\'t (gsyso)', () => {
  const doc = goblin(); // AC 16
  const notes = ['18 with shield raised', '12 when broken, construct armor', '17 vs. traps', 'or 14 vs. non-magical', '18 with shield raised, 20 behind cover', '+1 status vs. evil creatures', 'all-around vision (page 360', '30 feet away'];
  doc.stat_block.defense.ac.modifiers = notes.map((name) => ({ name, subtype: 'modifier', type: 'stat_block_section' }));
  const names = (d) => d.stat_block.defense.ac.modifiers.map((m) => m.name);
  const up = ['20 with shield raised', '14 when broken, construct armor', '19 vs. traps', 'or 16 vs. non-magical', '20 with shield raised, 22 behind cover', ...notes.slice(5)];
  doc.stat_block.defense.saves.fort.modifiers = [{ name: '12 vs. magic', subtype: 'modifier', type: 'stat_block_section' }]; // only AC's
  const elite = applyTemplateResult(doc, ELITE);
  assert.deepEqual([elite.creature.stat_block.defense.ac.value, names(elite.creature)], [18, up]);
  assert.equal(elite.creature.stat_block.defense.saves.fort.modifiers[0].name, '12 vs. magic');
  assert.ok(JSON.stringify(elite.patch_doc.applied_patches).includes('20 with shield raised'), 'the patch document says so too');
  assert.deepEqual(names(applyTemplate(elite.creature, WEAK)), notes, 'Weak takes the 2 back');
  assert.deepEqual(names(applyStep(doc, { id: '01', v: 1, on: true, kind: 'bonus', params: { target: '/stat_block/defense/ac/value', amount: 2, on: 'value' } }).doc), up, 'as a change by hand does');
});

test("a replace leaves a rune's damage alone: Flaming and Striking in either order (qn7m4)", () => {
  const sword = { name: 'Longsword', stat_block: { offense: { weapon_modes: [{ weapon_type: 'Melee', damage: [{ damage_type: 'slashing', dice_count: 1, die_size: 8, formula: '1d8' }] }] } } };
  const DAMAGE = '$.offense.weapon_modes[*].damage';
  const rune = (...effects) => ({ name: 'Rune', monster_template: { changes: [{ change_category: 'rune', effects }] } });
  const flaming = rune({ operation: 'add_item', target: DAMAGE, item: { damage_type: 'fire', formula: '1d6', dice_count: 1, die_size: 6, rune: 'flaming' } });
  const striking = (value) => rune({ operation: 'replace', target: `${DAMAGE}[*].dice_count`, value });
  const dice = (...runes) => runes.reduce((doc, r) => applyTemplate(doc, r), sword).stat_block.offense.weapon_modes[0].damage.map((d) => `${d.dice_count}d${d.die_size} ${d.damage_type}`);
  for (const runes of [[striking(2), flaming], [flaming, striking(2)]]) assert.deepEqual(dice(...runes), ['2d8 slashing', '1d6 fire']);
  assert.deepEqual(dice(striking(2), flaming, striking(3)), ['3d8 slashing', '1d6 fire']);
});

test('Elite, then Weak: the level and AC come back, and a renamed AC note keeps a field the engine does not know', () => {
  // Go's TestApply_Chaining_EliteThenWeak: the Adult Red Dragon, level 14 and AC 37 (Bestiary).
  const doc = data('monsters/bestiary/adult_red_dragon.json');
  doc.stat_block.defense.ac.modifiers = [{ name: '39 with shield raised', lab_id: 'mine' }];
  const of = ({ stat_block: sb }) => [sb.creature_type.level, sb.defense.ac.value, sb.defense.ac.modifiers];
  const elite = applyTemplate(doc, ELITE);
  assert.deepEqual([of(elite), of(applyTemplate(elite, WEAK))], [[15, 39, [{ name: '41 with shield raised', lab_id: 'mine' }]], [14, 37, [{ name: '39 with shield raised', lab_id: 'mine' }]]]);
});
