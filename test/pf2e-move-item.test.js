import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyStep, moveItem, tagItems } from '../pf2e/apply.js';
import { moveKnowledgeDcs } from '../pf2e/level.js';
import { TABLES } from '../pf2e/tables.js';

const claw = () => ({ name: 'Claw', offensive_action_type: 'attack', attack: { attack_type: 'melee', name: 'claw', bonus: { bonuses: [9, 5, 1] },
  damage: [{ formula: '1d8+4', damage_type: 'slashing' }, { formula: '1d6', damage_type: 'poison', persistent: true }] } });
const breath = () => ({ ability: { name: 'Toxic Breath', subtype: 'ability', text: 'The creature breathes (DC 18 basic Fortitude save), dealing 4d6 poison damage.',
  saving_throw: [{ dc: 18, save_type: 'Fort', text: 'DC 18 basic Fortitude save' }] }, name: 'Toxic Breath', offensive_action_type: 'ability' });
const OFF = '/stat_block/offense/offensive_actions';

test('moveItem: a Strike moves its attacks and main damage from one level to another, and says what stays', () => {
  const item = claw();
  const r = moveItem(OFF, item, 2, 10);
  assert.deepEqual(r.item.attack.bonus.bonuses.map((b, i) => b - item.attack.bonus.bonuses[i]), [r.moved[0].to - 9, r.moved[0].to - 9, r.moved[0].to - 9], 'later attacks follow the first');
  assert.deepEqual(r.moved.map((m) => m.path), ['/attack/bonus/bonuses/0', '/attack/bonus/bonuses/1', '/attack/bonus/bonuses/2', '/attack/damage/0/formula']);
  assert.ok(r.moved[0].to > 9 && r.item.attack.damage[0].formula !== '1d8+4');
  assert.deepEqual(r.left, [{ path: '/attack/damage/1/formula', text: '1d6' }], 'the persistent rider stays as printed');
  assert.deepEqual(item, claw(), 'the input is left alone');
  const back = moveItem(OFF, r.item, 10, 2).item;
  assert.deepEqual(back.attack.bonus.bonuses, [9, 5, 1], 'and a move back returns the numbers');
});

test('moveItem: an ability moves its DC and the DC in its words; other dice in its words stay', () => {
  const r = moveItem(OFF, breath(), 3, 9);
  const dc = r.item.ability.saving_throw[0].dc;
  assert.ok(dc > 18);
  assert.deepEqual(r.moved, [{ path: '/ability/saving_throw/0/dc', from: 18, to: dc }]);
  assert.match(r.item.ability.text, new RegExp(`DC ${dc} basic`));
  assert.deepEqual(r.left, [{ path: '/ability/text', text: '4d6 poison' }]);
});

test('moveItem: the same level changes nothing; past the tables, nothing moves and every number is left', () => {
  assert.deepEqual(moveItem(OFF, claw(), 4, 4), { item: claw(), moved: [], left: [] });
  const far = moveItem(OFF, breath(), 3, 30);
  assert.deepEqual(far.item, breath());
  assert.deepEqual(far.moved, []);
  assert.deepEqual(far.left.map((l) => l.text), ['18', 'DC 18', '4d6 poison', 'DC 18']);
});

test('add with replaces: a borrowed item takes the old one out in one step, found across the ability lists', () => {
  const doc = () => tagItems({ stat_block: {
    defense: { automatic_abilities: [{ name: 'Ferocity' }, { name: 'Regen' }], resistances: [{ name: 'fire', value: 5 }, { name: 'cold', value: 5 }] },
    offense: { offensive_actions: [claw(), { name: 'Jaws', attack: { attack_type: 'melee' } }, { name: 'Bow', attack: { attack_type: 'ranged' } }] } } }, 'base');
  const d = doc();
  const add = (section, item, replaces) => applyStep(d, { kind: 'add', id: '01RP', on: true, v: 1, params: { section, item, replaces } });
  const big = add('/stat_block/defense/resistances', { name: 'fire', value: 10 }, d.stat_block.defense.resistances[0].lab_id).doc;
  assert.deepEqual(big.stat_block.defense.resistances.map((x) => `${x.name} ${x.value}`), ['fire 10', 'cold 5'], 'in its place');
  const strike = add(OFF, { ...claw(), name: 'Big Claw' }, d.stat_block.offense.offensive_actions[0].lab_id).doc;
  assert.deepEqual(strike.stat_block.offense.offensive_actions.map((x) => x.name), ['Jaws', 'Big Claw', 'Bow'], 'a Strike goes in book order');
  const moved = add('/stat_block/defense/reactive_abilities', { name: 'Ferocity' }, d.stat_block.defense.automatic_abilities[0].lab_id).doc;
  assert.deepEqual([moved.stat_block.defense.automatic_abilities.map((x) => x.name), moved.stat_block.defense.reactive_abilities.map((x) => x.name)], [['Regen'], ['Ferocity']], 'automatic on one creature, reactive on the other');
  assert.equal(add('/stat_block/defense/resistances', { name: 'x' }, d.stat_block.defense.automatic_abilities[0].lab_id).status, 'waiting', 'outside the ability lists, only this list');
  assert.equal(add('/stat_block/defense/resistances', { name: 'x' }, '').status, 'failed');
});

test('moveItem review: left reads the printed numbers, and a prose DC that only looks like a moved one is left', () => {
  const far = moveItem(OFF, claw(), 2, 30);
  assert.deepEqual(far.left.map((l) => l.text), ['9', '5', '1', '1d8+4', '1d6']);
  const two = breath();
  two.ability.text = 'Fort DC 18 or slowed. Also a DC 20 Athletics check frees you.';
  const r = moveItem(OFF, two, 3, 5);
  assert.equal(r.item.ability.saving_throw[0].dc, 20);
  assert.deepEqual(r.left, [{ path: '/ability/text', text: 'DC 20' }], 'the Athletics DC stays, though the save is now 20 too');
  assert.deepEqual(moveItem(OFF, undefined, 1, 2), { item: undefined, moved: [], left: [] });
});

test('moveItem: ids are not words, so an md5 that reads as dice is not left (Xulgath Warrior)', () => {
  const c = claw();
  c.attack.traits = [{ name: 'agile', 'game-id': '579721d526a8c6f0e2b3a4d5c6e7f801', 'entry-id': '3f2a9c10-41d6-4a7e-9b1c-2e5f8d7c6b4a',
    links: [{ aonid: 41, 'game-obj': 'Traits', 'game-id': 'ab41d69ff' }] }];
  c.attack.runes = [{ name: 'striking', game_id: 'ab41d69ff', entry_id: '3f2a9c10-41d6-4a7e-9b1c-2e5f8d7c6b4a' }];
  c.attack.universal_monster_ability = { text: 'deals 2d6 damage' };
  assert.deepEqual(moveItem(OFF, c, 1, 10).left, [{ path: '/attack/damage/1/formula', text: '1d6' }]);
});

test('rkdr: a big move takes the dice a book prints at the new level, the average kept (Xulgath Warrior)', () => {
  const strike = (formula, weapon) => ({ name: 'Claw', attack: { attack_type: 'melee', weapon, bonus: { bonuses: [9] }, damage: [{ formula, damage_type: 'slashing' }] } });
  const at = (f, w, from, to) => moveItem(OFF, strike(f, w), from, to).item.attack.damage[0].formula;
  // 1d4+4 (6.5) rates high at level 1 (6); high at 10 is 2d12+13 (26). A natural attack's die steps up.
  assert.equal(at('1d4+4', 'claw', 1, 10), '2d12+14', 'not 1d4+24');
  assert.equal(at('1d8+4', '+1 striking longsword', 1, 10), '2d8+25', 'a manufactured weapon keeps its die (extreme 8 -> 33)');
  assert.equal(at('2d12+15', 'claw', 10, 1), '1d12+1', 'moving down loses dice');
  assert.equal(at('2d4+4', 'dagger', 8, 1), '1d4', 'never a flat part below 0');
  assert.equal(at('1d6+2', 'claw', 1, 2), '1d6+5', 'the same dice count in the table: only the flat part moves');
  assert.equal(at('2d6 plus 1d4', 'claw', 1, 10), '2d6 plus 1d4', 'a formula it cannot read stays');
  assert.equal(at('1d6+3', 'claw', 2, 10), '2d8+9', 'the die steps only until the flat part is no more than the table\'s');
  assert.equal(at('2d12+2', 'claw', 10, 6), '2d8+1', 'a flat part below 0 takes a smaller die');
  assert.equal(at('3d12+5', 'greatsword', 20, 10), '1d12+6', 'then fewer dice');
  assert.equal(at('1d12+1', 'claw', 3, 1), '1d6', 'the same dice count, but adding alone would print 1d12-2');
  assert.equal(at('1d4+1', 'claw', 10, 1), '1d4', 'a die never steps below d4');
  assert.equal(at('1d3+4', 'claw', 1, 10), '2d3+22', 'a die off the d4-d12 ladder keeps its size');
  // v7f8: Storm Hag's claw 1d6+7 (10.5) rates low at 5; low at 10 is 2d6+10. The table prints 2 dice at both levels.
  assert.equal(at('1d6+7', 'claw', 5, 10), '2d6+10', 'fewer dice than the table and a flat part over its: reshaped, not 1d6+13');
  assert.equal(at('3d8+12', 'jaws', 5, 10), '3d8+25', 'more dice than the table: only the flat part moves');
  // Low at 5 is 2d4+6: one over its flat part reshapes, level with it doesn't.
  assert.equal(at('1d4+5', 'claw', 4, 5), '2d4+5', 'a flat part one over the table\'s: reshaped, not 1d4+7');
  assert.equal(at('1d4+4', 'claw', 4, 5), '1d4+6', 'a flat part level with the table\'s: only the flat part moves');
});

test('rkdr: the level step reshapes a Strike the same way', () => {
  const doc = { stat_block: { creature_type: { level: 1 }, offense: { offensive_actions: [{ name: 'Claw',
    attack: { attack_type: 'melee', weapon: 'claw', bonus: { bonuses: [9] }, damage: [{ formula: '1d4+4', damage_type: 'slashing' }] } }] } } };
  const out = applyStep(doc, { kind: 'level', id: '01LV', on: true, v: 1, params: { by: 9, mode: 'move' } }).doc;
  assert.equal(out.stat_block.offense.offensive_actions[0].attack.damage[0].formula, '2d12+14');
});

test('rmj3: a level move moves the Recall Knowledge DC by the level-DC difference, keeping a rarity adjustment', () => {
  // An uncommon creature at level 2: DC 16 + 2. At 3 the level DC is 18, so it reads 20; keep leaves it.
  const doc = { stat_block: { creature_type: { level: 2, knowledge: [{ dc: 18, skills: [] }, { dc: 'see text' }] } } };
  const step = (mode) => applyStep(doc, { kind: 'level', id: 'l', on: true, v: 1, params: { by: 1, mode } }).doc.stat_block.creature_type.knowledge;
  assert.deepEqual(step('move').map((k) => k.dc), [20, 'see text']);
  assert.deepEqual(step('keep').map((k) => k.dc), [18, 'see text']);
  assert.equal(doc.stat_block.creature_type.knowledge[0].dc, 18, 'the input is left alone');
  const top = { creature_type: { knowledge: [{ dc: 48 }] } };
  moveKnowledgeDcs(top, 24, 25);
  assert.equal(top.creature_type.knowledge[0].dc, 50, 'the table runs to level 25');
});

// a9t6: GM Core's Resistances and Weaknesses table (p. 119), columns maximum and minimum.
const HP0 = '/stat_block/defense/hitpoints/0';
test('moveItem: a resistance or weakness keeps its place between the level\'s minimum and maximum', () => {
  const r = (v, from, to) => moveItem(`${HP0}/resistances`, { name: 'fire', value: v }, from, to).item.value;
  const fire = moveItem(`${HP0}/resistances`, { name: 'fire', value: 5 }, -1, 10);
  assert.deepEqual(fire.item, { name: 'fire', value: 13 }, 'over level -1\'s maximum (1): up, it rises to level 10\'s maximum, 13');
  assert.deepEqual(fire.moved, [{ path: '/value', from: 5, to: 13 }]);
  assert.equal(r(5, -1, 6), 9, 'Skeleton Guard\'s fire 5 at level 6 is the maximum, 9, not 13 (521-Design)');
  assert.equal(r(10, 1, 6), 10, 'Plague Zombie: 10 is over level 6\'s maximum too, so it stays');
  assert.deepEqual([r(9, 10, 5), r(10, 10, 5)], [5, 6], 'a smaller value never overtakes a larger one (521-Design: was 6 and 5)');
  assert.equal(r(10, 9, 5), 7, 'Frost Giant: 4 + (10 - 6) / (12 - 6) of (8 - 4)');
  assert.equal(r(10, 10, 15), 14, 'midway between 7 and 13 at 10 is midway between 9 and 18 at 15');
  assert.equal(moveItem(`${HP0}/weaknesses`, { name: 'silver', value: 4 }, 5, 10).item.value, 7, 'minimum: 4 to 7');
  assert.equal(moveItem(`${HP0}/weaknesses`, { name: 'silver', value: 7 }, 10, 5).item.value, 4, 'and back');
  assert.equal(r(10, 10, 1), 3, 'down: midway at 10 is 2.5 at level 1, rounded up');
  assert.equal(r(20, 10, 9), 18, 'over level 10\'s maximum (13), down: in proportion, 20 * 12 / 13');
  const low = moveItem(`${HP0}/resistances`, { name: 'fire', value: 1 }, 5, 1);
  assert.deepEqual([low.item.value, low.moved], [1, []], 'under level 5\'s minimum (4): in proportion, 1 * 2 / 4 rounds to 1, so nothing moved');
  assert.equal(r(2, 5, 20), 6, 'under the minimum going up: 2 * 11 / 4, rounded up');
  assert.deepEqual(moveItem(`${HP0}/resistances`, { name: 'fire', value: 5 }, 3, 30).left, [{ path: '/value', text: '5' }], 'out of -1..24: left as printed');
  const none = moveItem(`${HP0}/resistances`, { name: 'all 5 double resistance vs. non-magical)' }, 3, 9);
  assert.deepEqual([none.item, none.moved], [{ name: 'all 5 double resistance vs. non-magical)' }, []], 'no number, nothing moves');
  const same = moveItem(`${HP0}/resistances`, { name: 'fire', value: 10 }, 1, 6);
  assert.deepEqual([same.moved, same.left], [[], []], 'Plague Zombie\'s 10 stays 10: neither moved nor left');
  assert.deepEqual(moveItem(`${HP0}/resistances`, { name: 'fire', value: 0 }, 5, 10).moved, [], 'under 1: left alone');
});

test('moveItem: a formula the move leaves the same is not listed as left (monster-lab: Dero Stalker\'s hand crossbow at -1)', () => {
  const crossbow = { name: 'Ranged', offensive_action_type: 'attack', attack: { attack_type: 'ranged', weapon: 'hand crossbow', bonus: { bonuses: [10, 5, 0] },
    damage: [{ damage_type: 'piercing', formula: '1d6' }, { effect: 'giant centipede venom' }] } };
  const out = moveItem('/stat_block/offense/offensive_actions', crossbow, 2, -1);
  assert.equal(out.item.attack.damage[0].formula, '1d6');
  assert.deepEqual(out.left.filter((l) => l.path.endsWith('/formula')), [], 'not "1d6 piercing stays as printed"');
  assert.ok(!out.moved.some((m) => m.from === m.to), 'nothing listed as moved to itself');
});

test('resistances by level: over every pair of levels and values 1 to 40, nothing overtakes, leaves the table, drops under 1 or moves the wrong way', () => {
  const row = (l) => TABLES.resistance.rows[l + 1];
  for (let a = -1; a <= 24; a++) {
    for (let b = -1; b <= 24; b++) {
      if (a === b) continue;
      let prev = 0;
      for (let v = 1; v <= 40; v++) {
        const now = moveItem(`${HP0}/resistances`, { name: 'x', value: v }, a, b).item.value;
        const at = `${v} at ${a} to ${b}: ${now}`;
        assert.ok(now >= prev && now >= 1, at);
        assert.ok(b > a ? now >= v : now <= v, at);
        if (v >= row(a)[1] && v <= row(a)[0]) assert.ok(now >= row(b)[1] && now <= row(b)[0], at);
        if (b > a) assert.ok(now <= Math.max(v, row(b)[0]), at);
        prev = now;
      }
    }
  }
});

test('level step (move) moves the resistances and weaknesses of every HP entry too', () => {
  const doc = { stat_block: { creature_type: { level: 1 }, defense: { hitpoints: [
    { hp: 20, resistances: [{ name: 'fire', value: 3 }, { name: 'acid', value: 2 }], weaknesses: [{ name: 'cold', value: 2 }] },
    { hp: 10, name: 'head', resistances: [{ name: 'acid', value: 2 }] },
  ] } } };
  const hp = applyStep(doc, { kind: 'level', id: 'l', on: true, v: 1, params: { by: 9, mode: 'move' } }).doc.stat_block.defense.hitpoints;
  assert.deepEqual([hp[0].resistances.map((r) => r.value), hp[0].weaknesses[0].value, hp[1].resistances[0].value], [[13, 7], 7, 7]);
});

test('the Resistances and Weaknesses table is the book\'s (GM Core p. 119; the Gamemastery Guide\'s Table 2-8 is the same)', () => {
  const row = (l) => TABLES.resistance.rows[l + 1];
  assert.deepEqual(TABLES.resistance.columns, ['maximum', 'minimum']);
  assert.deepEqual([-1, 0, 7, 8, 16, 17, 23, 24].map(row), [[1, 1], [3, 1], [10, 5], [11, 6], [19, 9], [19, 10], [25, 13], [26, 13]]);
});

test("level_value (6vuhg): both modes of a level step move a marked number by the level's difference, a borrowed item's too", () => {
  const mark = { level_value: { times: 2, minimum: 6 } };
  const weak = { name: 'critical hits', subtype: 'weakness', value: 14, ...mark };
  const doc = { stat_block: { creature_type: { level: 6 }, defense: { hitpoints: [{ hp: 100, weaknesses: [weak, { name: 'fire', subtype: 'weakness', value: 10 }] }] } } };
  const step = (mode, by = 1) => applyStep(doc, { kind: 'level', id: 'l', on: true, v: 1, params: { by, mode } }).doc.stat_block.defense.hitpoints[0].weaknesses;
  assert.deepEqual([step('keep')[0].value, step('move')[0].value], [16, 16], "a GM's +2 stays");
  assert.deepEqual([step('keep', 6)[1].value, step('move', 6)[1].value > 10], [10, true], 'an unmarked one moves by the table, and only in move');
  const skilled = { stat_block: { creature_type: { level: 7 }, statistics: { skills: [{ name: 'Athletics', value: 15, level_value: { times: 1 } }] } } };
  assert.deepEqual(['keep', 'move'].map((mode) => applyStep(skilled, { kind: 'level', id: 'l', on: true, v: 1, params: { by: 3, mode } }).doc.stat_block.statistics.skills[0].value), [18, 18], 'never by the table too');
  const r = moveItem('/stat_block/defense/hitpoints/0/weaknesses', weak, 6, 2);
  assert.deepEqual([r.item, r.moved, r.left], [{ ...weak, value: 8 }, [{ path: '/value', from: 14, to: 8 }], []]);
  // A ghost's resistance goes by steps (a2s8d): 5 at 5th, 6th and 8th level, 10 at 9th, and not by the table.
  const ghost = { name: 'all damage', subtype: 'resistance', value: 5, level_value: { steps: [[-1, 5], [9, 10], [16, 15]] } };
  const noble = { stat_block: { creature_type: { level: 5 }, defense: { hitpoints: [{ hp: 100, resistances: [ghost] }] } } };
  for (const mode of ['keep', 'move']) assert.deepEqual([1, 3, 4, 11].map((by) => applyStep(noble, { kind: 'level', id: 'l', on: true, v: 1, params: { by, mode } }).doc.stat_block.defense.hitpoints[0].resistances[0].value), [5, 5, 10, 15], mode);
  assert.deepEqual(moveItem('/stat_block/defense/hitpoints/0/resistances', { ...ghost, value: 15 }, 20, 3).item.value, 5);
});

test("level_scaling (srfy3): damage that grows with level follows it, by each ability's printed rule", () => {
  const by = (start_level, per_levels, increment, additive, rest = {}) => ({ start_level, per_levels, increment, additive, ...rest });
  const doc = (level, formula, level_scaling) => ({ stat_block: { creature_type: { level }, offense: { offensive_actions: [{ ability: { name: 'X', text: 'It deals 1d6 void damage plus 1d6 for every 2 levels.', damage: [{ formula, level_scaling }] } }] } } });
  const at = (from, formula, mark) => (to, mode = 'move') => {
    const r = applyStep(doc(from, formula, mark), { kind: 'level', id: 'l', on: true, v: 1, params: { by: to - from, mode } });
    assert.equal(r.doc.stat_block.offense.offensive_actions[0].ability.text, 'It deals 1d6 void damage plus 1d6 for every 2 levels.', 'the words are the rule');
    return r.doc.stat_block.offense.offensive_actions[0].ability.damage[0].formula;
  };
  // Corrupting Gaze (the Ghost, Monster Core p. 160): "1d6 void damage plus 1d6 for every 2 levels the ghost has".
  const gaze = by(2, 2, '1d6', true);
  for (const mode of ['keep', 'move']) assert.deepEqual([1, 4, 6, 7, 9].map((l) => at(5, '3d6', gaze)(l, mode)), ['1d6', '3d6', '4d6', '4d6', '5d6'], mode);
  // A GM's bonus stays, and other dice are the GM's own.
  assert.deepEqual([at(5, '3d6+2', gaze)(6), at(5, '3d6-1', gaze)(9), at(5, '5d6', gaze)(6), at(5, '3d8', gaze)(6), at(5, 'see text', gaze)(6)], ['4d6+2', '5d6-1', '5d6', '3d8', 'see text']);
  // Explosive Death (the Skeleton, Bestiary p. 298): "1d6 slashing damage per 2 levels (minimum 1d6)". Mindburning Gaze (the Blackfrost Dead, Gatewalkers p. 248): 1d4 per level, minimum 2d4.
  assert.deepEqual([-1, 1, 3, 8].map((l) => at(5, '2d6', by(2, 2, '1d6', false, { minimum: '1d6' }))(l)), ['1d6', '1d6', '1d6', '4d6']);
  assert.deepEqual([1, 2, 7].map((l) => at(5, '5d4', by(1, 1, '1d4', false, { minimum: '2d4' }))(l)), ['2d4', '2d4', '7d4']);
  // Spitting Zombie (the Zombie, Bestiary p. 340): "1d12 acid damage per 3 levels of the zombie (or 1d6 acid damage below level 3)".
  const spit = by(3, 3, '1d12', false, { below_start: '1d6' });
  assert.deepEqual([at(3, '1d12', spit)(2), at(2, '1d6', spit)(6)], ['1d6', '2d12']);
  // Stone Antlers (the Siabrae, Book of the Dead p. 144): "1d6+2 bludgeoning damage for every 3 levels".
  assert.deepEqual([at(6, '2d6+4', by(3, 3, '1d6+2', false))(9), at(6, '2d6+6', by(3, 3, '1d6+2', false))(3)], ['3d6+6', '1d6+4']);
  // Clinging Remnants (the Swarm Strider, Monster Core 2 p. 310): "1d4 persistent piercing damage, increasing to 2d4 at 5th level, 3d4 at 10th". Below the first step the data has
  // no formula, so it stays, unless below_start says.
  const steps = { steps: [{ min_level: 5, formula: '2d4' }, { min_level: 10, formula: '3d4' }] };
  assert.deepEqual([at(3, '1d4', steps)(5), at(3, '1d4', steps)(4), at(6, '2d4', steps)(12), at(12, '3d4', steps)(6), at(6, '2d4', steps)(3), at(6, '2d4', { ...steps, below_start: '1d4' })(3)], ['2d4', '1d4', '3d4', '2d4', '2d4', '1d4']);
  // Nor does a GM's number in a stepped one go: a bonus, a minus, or other dice.
  assert.deepEqual([at(7, '2d4-2', steps)(8), at(12, '3d4-4', steps)(13), at(7, '2d4+1', steps)(10), at(7, '1d4', steps)(12), at(12, '1d3', steps)(13), at(3, '1d4+1', steps)(12), at(3, '4d8', steps)(12)], ['2d4-2', '3d4-4', '3d4+1', '1d4', '1d3', '3d4+1', '4d8']);
  assert.equal(at(3, '2d4', steps)(12), '3d4', 'left behind on the way down, it catches up');
  const odd = doc(5, ['3d6'], gaze); // not a formula at all
  assert.deepEqual(applyStep(odd, { kind: 'level', id: 'l', on: true, v: 1, params: { by: 4, mode: 'keep' } }).doc.stat_block.offense, odd.stat_block.offense);
  // A rule it can't read moves nothing, and a borrowed item follows too.
  for (const bad of [null, 5, {}, { steps: [] }, by(2, 0, '1d6', true), by(2, 2, 'x', true)]) assert.equal(at(5, '3d6', bad)(9), '3d6');
  const r = moveItem(OFF, doc(5, '3d6', gaze).stat_block.offense.offensive_actions[0], 5, 9);
  assert.deepEqual([r.item.ability.damage[0].formula, r.moved, r.left.map((l) => l.path)], ['5d6', [{ path: '/ability/damage/0/formula', from: '3d6', to: '5d6' }], ['/ability/text', '/ability/text']]);
  // On a Strike it goes by its rule, not by the table as well.
  const strike = { stat_block: { creature_type: { level: 5 }, offense: { offensive_actions: [{ attack: { damage: [{ formula: '3d6', level_scaling: gaze }] } }] } } };
  const beside = (from, by, main, ...rest) => applyStep({ stat_block: { creature_type: { level: from }, offense: { offensive_actions: [{ attack: { damage: [{ formula: main }, ...rest] } }] } } }, { kind: 'level', id: 'l', on: true, v: 1, params: { by, mode: 'move' } }).doc.stat_block.offense.offensive_actions[0].attack.damage.map((d) => d.formula);
  for (const main of ['1d4', '1d6+2', '2d6+4']) for (const from of [1, 3, 5, 9]) for (const by of [2, 4, -2]) assert.equal(beside(from, by, main, { formula: '1d6', level_scaling: gaze })[0], beside(from, by, main)[0], `${main} from ${from} by ${by}: the main damage goes by the table as if alone`);
  assert.equal(applyStep(strike, { kind: 'level', id: 'l', on: true, v: 1, params: { by: 4, mode: 'move' } }).doc.stat_block.offense.offensive_actions[0].attack.damage[0].formula, '5d6');
});
