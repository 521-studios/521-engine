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
