import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAG, Registry } from '../src/index.js';
import { MODULES } from '../pf2e/modules.js';
import { convertCreature } from '../pf2e/convert.js';
import { SKILL_ATTRIBUTES } from '../pf2e/rules.js';

const registry = new Registry();
for (const [id, fn] of Object.entries(MODULES)) registry.addModule(id, fn);

// A small stat block: only the fields a case needs.
const block = (statBlock) => ({ name: 'X', 'game-id': 'abc', aonid: 1, stat_block: statBlock });
const strike = (weapon, attack_type, bonuses, traits = []) => ({
  offensive_action_type: 'attack',
  attack: { weapon, attack_type, bonus: { bonuses }, traits: traits.map((name) => ({ name })) },
});

test('attack names are unique: a repeated weapon gets a numbered suffix', () => {
  const obj = convertCreature(block({ offense: { offensive_actions: [strike('Claw', 'melee', [5]), strike('claw', 'ranged', [4])] } }));
  assert.deepEqual(Object.keys(obj.nodes).filter((n) => n.startsWith('attacks.')), ['attacks.claw.bonus', 'attacks.claw_2.bonus']);
});

test('melee reads Str, finesse melee reads the higher of Str and Dex, ranged reads Dex', () => {
  const obj = convertCreature(block({
    statistics: { str: 1, dex: 3 },
    offense: { offensive_actions: [strike('fist', 'melee', [5]), strike('rapier', 'melee', [7], ['Finesse']), strike('bow', 'ranged', [6])] },
  }));
  const reads = (n) => obj.effects.find((e) => e.target === n).from;
  assert.deepEqual(['fist', 'rapier', 'bow'].map((a) => reads(`attacks.${a}.bonus`)), ['attributes.str', 'attributes.dex', 'attributes.dex']);
});

test('missing sections and non-numeric values are left alone', () => {
  const doc = block({ offense: { speed: { movement: [{ movement_type: 'walk', value: null }, { movement_type: 'fly', value: 20 }] } } });
  const obj = convertCreature(doc);
  assert.deepEqual(Object.keys(obj.nodes), ['speed.fly']);
  const dag = new DAG();
  dag.load(obj, registry);
  assert.deepEqual(dag.applyTo(doc), doc);
});

const effectsOn = (obj, node) => obj.effects.filter((e) => e.target === node);

test('a stat whose attribute is missing is stored whole, with no attribute effect', () => {
  const obj = convertCreature(block({ statistics: { str: 1 }, defense: { ac: { value: 18 } } }));
  assert.equal(obj.nodes.ac.base, 18);
  assert.deepEqual(effectsOn(obj, 'ac'), []);
});

test('HP: only the main pool holds Con x level; without Con or a level, or a numeric hp, it is stored whole or skipped', () => {
  const hp = (statBlock) => convertCreature(block(statBlock));
  const both = hp({ creature_type: { level: 3 }, statistics: { con: 2 }, defense: { hitpoints: [{ hp: 50 }, { hp: 20 }] } });
  assert.deepEqual([both.nodes.hp_max.base, both.nodes['hp_max.1'].base], [44, 20]);
  assert.deepEqual([effectsOn(both, 'hp_max').length, effectsOn(both, 'hp_max.1').length], [1, 0]);
  for (const statBlock of [
    { creature_type: { level: 3 }, defense: { hitpoints: [{ hp: 50 }] } },
    { statistics: { con: 2 }, defense: { hitpoints: [{ hp: 50 }] } },
  ]) {
    const obj = hp(statBlock);
    assert.equal(obj.nodes.hp_max.base, 50);
    assert.deepEqual(effectsOn(obj, 'hp_max'), []);
  }
  assert.equal(hp({ defense: { hitpoints: [{ hp: null }] } }).nodes.hp_max, undefined);
});

test('each skill reads its attribute; Lore reads Int; an unknown skill is stored whole', () => {
  const names = [...Object.keys(SKILL_ATTRIBUTES), 'warfare lore', 'mystery'];
  const skills = names.map((name, i) => ({ name: name.replace(/^./, (c) => c.toUpperCase()), value: 10 + i }));
  const obj = convertCreature(block({ statistics: { str: 1, dex: 2, con: 3, int: 4, wis: 5, cha: 6, skills } }));
  for (const [skill, attr] of [...Object.entries(SKILL_ATTRIBUTES), ['warfare_lore', 'int']]) {
    assert.deepEqual(effectsOn(obj, `skills.${skill}`).map((e) => e.from), [`attributes.${attr}`], skill);
  }
  assert.deepEqual(effectsOn(obj, 'skills.mystery'), []);
});

test('two skills or speeds with the same name get distinct nodes', () => {
  const obj = convertCreature(block({
    statistics: { skills: [{ name: 'Stealth', value: 3 }, { name: 'Stealth', value: 5 }] },
    offense: { speed: { movement: [{ movement_type: 'fly', value: 20 }, { movement_type: 'fly', value: 30 }, { value: 10 }] } },
  }));
  assert.deepEqual(Object.keys(obj.nodes), ['skills.stealth', 'skills.stealth_2', 'speed.fly', 'speed.fly_2', 'speed.other']);
});

test('attack bonuses past the third, and non-numeric ones, are left as printed', () => {
  const doc = block({ statistics: { str: 2 }, offense: { offensive_actions: [strike('jaws', 'melee', [10, 5, 'x', -5])] } });
  const obj = convertCreature(doc);
  assert.deepEqual(Object.keys(obj.nodes), ['attributes.str', 'attacks.jaws.bonus', 'attacks.jaws.bonus_2nd']);
  const dag = new DAG();
  dag.load(obj, registry);
  dag.addModifier({ source: 'elite', target: 'attacks.jaws.bonus', value: 2 });
  assert.deepEqual(dag.applyTo(doc).stat_block.offense.offensive_actions[0].attack.bonus.bonuses, [12, 7, 'x', -5]);
});

test('finesse with equal Str and Dex reads Str', () => {
  const obj = convertCreature(block({ statistics: { str: 3, dex: 3 }, offense: { offensive_actions: [strike('rapier', 'melee', [7], ['Finesse'])] } }));
  assert.equal(effectsOn(obj, 'attacks.rapier.bonus')[0].from, 'attributes.str');
});

const withDamage = (weapon, attack_type, damage, traits = []) => {
  const s = strike(weapon, attack_type, [5], traits);
  s.attack.damage = damage;
  return s;
};

test('Strike damage: melee and thrown main damage read Str, other components and other ranged Strikes store the flat whole', () => {
  const doc = block({
    statistics: { str: 3, dex: 1 },
    offense: { offensive_actions: [
      withDamage('fist', 'melee', [{ formula: '1d6+5', damage_type: 'bludgeoning' }, { formula: '1d4', damage_type: 'fire', persistent: true }]),
      withDamage('spear', 'ranged', [{ formula: '1d8+4', damage_type: 'piercing' }], ['Thrown 20 feet']),
      withDamage('bow', 'ranged', [{ formula: '1d8+2', damage_type: 'piercing' }]),
    ] },
  });
  const obj = convertCreature(doc);
  assert.deepEqual(obj.damage['attacks.fist.damage'], {
    pointer: '/stat_block/offense/offensive_actions/0/attack/damage',
    components: [
      { count: 1, die: 6, flat: 2, type: 'bludgeoning', attribute: 'str' },
      { count: 1, die: 4, flat: 0, type: 'fire', persistent: true },
    ],
  });
  assert.deepEqual(obj.damage['attacks.spear.damage'].components[0], { count: 1, die: 8, flat: 1, type: 'piercing', attribute: 'str' });
  assert.deepEqual(obj.damage['attacks.bow.damage'].components[0], { count: 1, die: 8, flat: 2, type: 'piercing' });
  const reads = obj.effects.filter((e) => e.target.includes('.damage.')).map((e) => [e.target, e.from, e.bonus_type]);
  assert.deepEqual(reads, [['attacks.fist.damage.0.flat', 'attributes.str', 'ability'], ['attacks.spear.damage.0.flat', 'attributes.str', 'ability']]);
  const dag = new DAG();
  dag.load(obj, registry);
  assert.deepEqual(dag.applyTo(doc), doc);
});

test('Strike damage: riders, bare numbers, odd formulas and missing types', () => {
  const doc = block({
    offense: { offensive_actions: [withDamage('slam', 'melee', [
      { effect: 'Grab' },
      { formula: '2d6+3', damage_type: 'bludgeoning' },
      { formula: '5', damage_type: 'fire', splash: true },
      { formula: '1d6 plus 2', damage_type: 'cold' },
      { formula: '1d6' },
    ])] },
  });
  const obj = convertCreature(doc);
  assert.deepEqual(obj.damage['attacks.slam.damage'].components, [
    { passthrough: true },
    { count: 2, die: 6, flat: 3, type: 'bludgeoning', attribute: 'str' },
    { count: 0, die: 0, flat: 5, type: 'fire', splash: true },
    { passthrough: true },
    { passthrough: true },
  ], 'with no Str score the flat is stored whole, but the damage is still Str-based');
  assert.deepEqual(obj.effects, []);
  const dag = new DAG();
  dag.load(obj, registry);
  assert.deepEqual(dag.applyTo(doc), doc);
  assert.equal(convertCreature(block({ offense: { offensive_actions: [strike('x', 'melee', [5])] } })).damage['attacks.x.damage'], undefined);
});

test('Strike damage: Str goes to the first formula after a rider, and a negative flat parses', () => {
  const doc = block({
    statistics: { str: 2 },
    offense: { offensive_actions: [withDamage('slam', 'melee', [{ effect: 'Grab' }, { formula: '1d6-1', damage_type: 'bludgeoning' }])] },
  });
  const obj = convertCreature(doc);
  assert.deepEqual(obj.damage['attacks.slam.damage'].components[1], { count: 1, die: 6, flat: -3, type: 'bludgeoning', attribute: 'str' });
  assert.deepEqual(obj.effects.filter((e) => e.target.includes('.damage.')).map((e) => e.target), ['attacks.slam.damage.1.flat']);
  const dag = new DAG();
  dag.load(obj, registry);
  assert.deepEqual(dag.applyTo(doc), doc);
  const notList = withDamage('fist', 'melee', { formula: '1d4' });
  assert.deepEqual(convertCreature(block({ offense: { offensive_actions: [notList] } })).damage, {});
});

test('Strike damage: Str goes to the first formula even when it does not parse', () => {
  const obj = convertCreature(block({
    statistics: { str: 2 },
    offense: { offensive_actions: [withDamage('claw', 'melee', [{ formula: '1d6 plus 2', damage_type: 'slashing' }, { formula: '1d4', damage_type: 'fire' }])] },
  }));
  assert.deepEqual(obj.damage['attacks.claw.damage'].components[1], { count: 1, die: 4, flat: 0, type: 'fire' });
  assert.equal(obj.effects.some((e) => e.target.includes('.damage.')), false);
});

test('each stat records its attribute as data, with or without a score', () => {
  const obj = convertCreature(block({
    statistics: { dex: 2, skills: [{ name: 'Athletics', value: 6 }, { name: 'Sailing Lore', value: 4 }, { name: 'Juggling', value: 3 }] },
    defense: { ac: { value: 18 } },
    offense: { offensive_actions: [strike('fist', 'melee', [7]), strike('fist', 'melee', [7, 2, -3])] },
  }));
  const data = (n) => obj.nodes[n].data;
  assert.deepEqual(
    ['ac', 'skills.athletics', 'skills.sailing_lore', 'attacks.fist.bonus', 'attacks.fist_2.bonus'].map(data),
    [{ attribute: 'dex' }, { attribute: 'str' }, { attribute: 'int' }, { attribute: 'str' }, { attribute: 'str' }],
  );
  assert.equal(data('skills.juggling'), undefined, 'an unknown skill names no attribute');
  assert.equal(data('attacks.fist_2.bonus_2nd'), undefined, 'the 2nd attack follows the first, so it is not selected twice');
});
