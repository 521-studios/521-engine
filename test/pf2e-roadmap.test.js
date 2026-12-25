import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyStep } from '../pf2e/apply.js';
import { calculatedLevel } from '../pf2e/level.js';
import { ROAD_MAPS } from '../pf2e/rules.js';

const scratch = () => ({ name: 'Ogre Thing', stat_block: { creature_type: { level: 0 } } });
const roadmap = (params, doc = scratch()) => applyStep(doc, { v: 1, kind: 'roadmap', id: 'r', params });
const strike = (sb) => sb.offense.offensive_actions[0].attack;

test('a brute at level 3 reads its columns from GM Core; unlisted stats are moderate', () => {
  const input = scratch();
  const r = roadmap({ road_map: 'brute', level: 3 }, input);
  assert.equal(r.status, 'applied');
  const sb = r.doc.stat_block;
  assert.equal(r.doc.name, 'Ogre Thing');
  assert.equal(sb.creature_type.level, 3);
  // Book values at level 3 (pp. 112-116): Perception low +6; Str and Con high +4, Dex low +1;
  // AC moderate 18; Fort high +12, Ref low +6, Will moderate +9; HP high 59-53 -> 56.
  assert.deepEqual([sb.statistics.str, sb.statistics.dex, sb.statistics.con, sb.statistics.int], [4, 1, 4, 1]);
  assert.equal(sb.senses.perception.value, 6);
  assert.equal(sb.defense.ac.value, 18);
  assert.deepEqual(['fort', 'ref', 'will'].map((k) => sb.defense.saves[k].value), [12, 6, 9]);
  assert.equal(sb.defense.hitpoints[0].hp, 56);
  // Strike: high +12 with the usual multiple attack penalty, high damage 1d10+6 as the book's dice.
  assert.deepEqual(strike(sb).bonus.bonuses, [12, 7, 2]);
  assert.equal(strike(sb).attack_type, 'melee');
  assert.deepEqual(strike(sb).damage.map((d) => d.formula), ['1d10+6']);
  assert.equal(sb.offense.offensive_actions.length, 1, 'a brute has no spells');
  assert.deepEqual(input, scratch(), 'the input is not changed');
});

test('a sniper has a ranged Strike and high Perception', () => {
  const sb = roadmap({ road_map: 'sniper', level: 5 }).doc.stat_block;
  assert.equal(strike(sb).attack_type, 'ranged');
  assert.equal(sb.offense.offensive_actions[0].name, 'Ranged');
  assert.equal(sb.senses.perception.value, 15); // high at 5
});

test('a spellcaster gets a spells entry with high DC and attack; its Strike is low', () => {
  const sb = roadmap({ road_map: 'spellcaster', level: 7 }).doc.stat_block;
  const spells = sb.offense.offensive_actions.find((a) => a.offensive_action_type === 'spells').spells;
  assert.equal(spells.saving_throw.dc, 25); // high at 7
  assert.equal(spells.spell_attack, 17);
  assert.equal(spells.saving_throw.text, 'DC 25');
  assert.deepEqual(spells.spell_list, [], 'pfsrd2-display maps spell_list unguarded');
  assert.equal(strike(sb).bonus.bonuses[0], 13); // low at 7
  assert.equal(sb.defense.hitpoints[0].hp, 86); // low 90-82
});

test('toughness picks the HP column over the road map; a bad one fails', () => {
  assert.equal(roadmap({ road_map: 'brute', level: 3, toughness: 'low' }).doc.stat_block.defense.hitpoints[0].hp, 34);
  assert.equal(roadmap({ road_map: 'brute', level: 3, toughness: 'extreme' }).status, 'failed');
});

test('a road map fails, with a reason, on bad params or a creature that has numbers', () => {
  for (const params of [{ road_map: 'dragon', level: 3 }, { road_map: 'brute', level: 25 }, { road_map: 'brute', level: -2 },
    { road_map: 'brute', level: 1.5 }, { road_map: 'constructor', level: 1 }, { level: 1 }]) {
    const r = roadmap(params);
    assert.equal(r.status, 'failed', JSON.stringify(params));
    assert.ok(r.reason);
  }
  const built = roadmap({ road_map: 'brute', level: 3 }).doc;
  assert.match(roadmap({ road_map: 'soldier', level: 3 }, built).reason, /already has numbers/);
  assert.equal(roadmap({ road_map: 'soldier', level: 3 }, { stat_block: { statistics: { str: 2 } } }).status, 'failed');
  assert.equal(roadmap({ road_map: 'soldier', level: 3 }, { stat_block: { defense: { ac: { value: 15 } } } }).status, 'failed');
  const resisting = { stat_block: { defense: { hitpoints: [{ resistances: [{ name: 'fire', value: 5 }] }] } } };
  assert.equal(roadmap({ road_map: 'soldier', level: 3 }, resisting).status, 'applied', 'a resistance alone is not the numbers a road map writes (a9t6)');
});

test('every road map reads as about its own level, and a level step moves what it built', () => {
  for (const road_map of Object.keys(ROAD_MAPS)) {
    for (const level of [-1, 1, 10, 24]) {
      const r = roadmap({ road_map, level });
      assert.equal(r.status, 'applied', `${road_map} ${level}`);
      assert.ok(Math.abs(calculatedLevel(r.doc).level - level) <= 2, `${road_map} ${level} reads ${calculatedLevel(r.doc).level}`);
    }
  }
  const moved = applyStep(roadmap({ road_map: 'brute', level: 3 }).doc, { v: 1, kind: 'level', id: 'l', params: { by: 2, mode: 'move' } });
  assert.equal(moved.doc.stat_block.defense.ac.value, 21); // moderate at 5
  assert.equal(strike(moved.doc.stat_block).bonus.bonuses[0], 15); // high at 5
});

// Level 5, read by hand from GM Core pp. 112-116 (moderate unless the road map names a column):
// [str, dex, con, int, wis, cha, perception, ac, fort, ref, will, hp, attack, damage, spell DC, spell attack]
const LEVEL_5 = {
  brute: [5, 2, 5, 2, 2, 2, 9, 21, 15, 9, 12, 94, 15, '2d8+7'],
  magical_striker: [4, 4, 4, 4, 4, 4, 12, 21, 12, 12, 12, 75, 15, '2d8+7', 19, 11],
  skill_paragon: [4, 4, 4, 4, 4, 4, 12, 21, 9, 15, 12, 75, 13, '2d6+6'],
  skirmisher: [4, 5, 4, 4, 4, 4, 12, 21, 9, 15, 12, 75, 13, '2d6+6'],
  sniper: [4, 5, 4, 4, 4, 4, 15, 21, 9, 15, 12, 75, 15, '2d8+7'],
  soldier: [5, 4, 4, 4, 4, 4, 12, 22, 15, 12, 12, 75, 15, '2d8+7'],
  spellcaster: [4, 4, 4, 4, 4, 4, 12, 21, 9, 12, 15, 56, 11, '2d6+6', 22, 14],
};

test('every road map at level 5 matches the book, column by column', () => {
  assert.deepEqual(Object.keys(LEVEL_5).sort(), Object.keys(ROAD_MAPS).sort());
  for (const [road_map, want] of Object.entries(LEVEL_5)) {
    const sb = roadmap({ road_map, level: 5 }).doc.stat_block;
    const spells = sb.offense.offensive_actions.find((a) => a.offensive_action_type === 'spells')?.spells;
    const got = [...['str', 'dex', 'con', 'int', 'wis', 'cha'].map((a) => sb.statistics[a]), sb.senses.perception.value, sb.defense.ac.value,
      ...['fort', 'ref', 'will'].map((k) => sb.defense.saves[k].value), sb.defense.hitpoints[0].hp, strike(sb).bonus.bonuses[0], strike(sb).damage[0].formula,
      ...(spells ? [spells.saving_throw.dc, spells.spell_attack] : [])];
    assert.deepEqual(got, want, road_map);
  }
});

test('a book range is rounded half away from zero, so every number is whole at every level', () => {
  // HP at level 0 high is 20-17 (18.5 -> 19); at -1 moderate 8-7 (7.5 -> 8) and low 6-5 (5.5 -> 6).
  assert.equal(roadmap({ road_map: 'brute', level: 0 }).doc.stat_block.defense.hitpoints[0].hp, 19);
  assert.equal(roadmap({ road_map: 'soldier', level: -1 }).doc.stat_block.defense.hitpoints[0].hp, 8);
  assert.equal(roadmap({ road_map: 'spellcaster', level: -1 }).doc.stat_block.defense.hitpoints[0].hp, 6);
  for (const road_map of Object.keys(ROAD_MAPS)) {
    for (let level = -1; level <= 24; level++) {
      JSON.stringify(roadmap({ road_map, level }).doc, (k, v) => {
        if (typeof v === 'number') assert.ok(Number.isInteger(v), `${road_map} ${level} ${k} ${v}`);
        return v;
      });
    }
  }
  assert.ok(Object.is(roadmap({ road_map: 'brute', level: -0 }).doc.stat_block.creature_type.level, 0));
});

test('the Strike has the shape of a published one, with the book dice at both ends of the tables', () => {
  const sb = roadmap({ road_map: 'brute', level: -1 }).doc.stat_block;
  const action = sb.offense.offensive_actions[0];
  assert.equal(action.offensive_action_type, 'attack');
  // A Goblin Warrior's Strike has these keys, and traits, which the GM adds with a weapon.
  assert.deepEqual(Object.keys(action.attack).sort(), ['action_type', 'attack_type', 'bonus', 'damage', 'name', 'subtype', 'type', 'weapon']);
  assert.equal(action.attack.action_type.name, 'One Action');
  assert.deepEqual(action.attack.damage, [{ formula: '1d4+1', damage_type: 'bludgeoning', subtype: 'attack_damage', type: 'stat_block_section' }]);
  assert.deepEqual(['fort', 'ref', 'will'].map((k) => sb.defense.saves[k].name), ['Fort', 'Ref', 'Will']);
  assert.equal(strike(roadmap({ road_map: 'brute', level: 24 }).doc.stat_block).damage[0].formula, '4d12+26');
  assert.equal(roadmap({ road_map: 'spellcaster', level: 1 }).doc.stat_block.offense.offensive_actions[1].name, 'Spells');
});

test('what the creature already has with no numbers stays', () => {
  const doc = {
    name: 'Thing',
    stat_block: {
      creature_type: { level: 0, size: 'Large' },
      statistics: { languages: { languages: [] } },
      senses: { special_senses: [{ name: 'darkvision' }] },
      defense: { hitpoints: [{ immunities: [{ name: 'fire' }] }, { name: 'head' }], resistances: [{ name: 'cold' }] },
      offense: { speed: { name: '25 feet' }, offensive_actions: [{ name: 'Breath', offensive_action_type: 'ability' }] },
    },
  };
  const sb = roadmap({ road_map: 'soldier', level: 2 }, doc).doc.stat_block;
  assert.equal(sb.creature_type.size, 'Large');
  assert.deepEqual(sb.statistics.languages, { languages: [] });
  assert.equal(sb.senses.special_senses[0].name, 'darkvision');
  assert.deepEqual(sb.defense.hitpoints[0].immunities, [{ name: 'fire' }]);
  assert.equal(typeof sb.defense.hitpoints[0].hp, 'number');
  assert.deepEqual(sb.defense.hitpoints[1], { name: 'head' });
  assert.deepEqual(sb.defense.resistances, [{ name: 'cold' }]);
  assert.equal(sb.offense.speed.name, '25 feet');
  assert.deepEqual(sb.offense.offensive_actions.map((a) => a.name), ['Melee', 'Breath']);
});

test('roadmap params that are not an object fail, not throw', () => {
  for (const params of [undefined, null, 'brute', ['brute', 3]]) {
    const r = applyStep(scratch(), { v: 1, kind: 'roadmap', id: 'r', params });
    assert.equal(r.status, 'failed');
  }
});

test('lists that are not arrays fail or apply, never throw, for roadmap and level alike', () => {
  const odd = { stat_block: { creature_type: { level: 1 }, statistics: { skills: {} }, interaction_abilities: 'x',
    defense: { automatic_abilities: {} }, offense: { offensive_actions: { a: 1 } } } };
  assert.equal(roadmap({ road_map: 'brute', level: 1 }, odd).status, 'applied');
  assert.equal(applyStep(odd, { v: 1, kind: 'level', id: 'l', params: { by: 1, mode: 'move' } }).status, 'applied');
});
