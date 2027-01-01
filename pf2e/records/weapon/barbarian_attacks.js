// The animal instinct's unarmed attacks (Player Core 2 p. 74's table, each in the brawling group), and Oversized Throw's object (p. 78), as the Monk's
// stance attacks are (heritage_attacks.js). An animal's are on the sheet always: you have them only while raging.
import { RAGING } from '../../rules.js';
import { unarmed } from './heritage_attacks.js';

// "Increase the damage die size ... by one step, and increase the additional damage from Rage from 2 to 5", then 12 (7th and 15th); half of each if agile.
const animal = (id, name, die, type, ...traits) => {
  const extra = traits.includes('Agile') ? [1, 4] : [3, 7]; // 1, 2, 6 or 2, 5, 12 with Rage's own
  return unarmed(`pf2e:instinct-attack:${id}`, name, 74, die, type, [...traits, 'Unarmed'], { book: 'Player Core 2', effects: [
    { target: 'strikes.{app}.melee.damage.0.die', value: 2, bonus_type: 'die_step', level: 7 },
    ...[7, 15].map((level, i) => ({ target: 'strikes.{app}.melee.damage.0.flat', value: extra[i], level, situation: RAGING }))] });
};

const thrown = unarmed('pf2e:feat-attack:oversized_throw', 'Oversized Throw', 78, 10, 'bludgeoning', [], { book: 'Player Core 2',
  mode: { subtype: 'ranged', weapon_type: 'Ranged', range: { range: 20, subtype: 'range', text: '20 ft.', type: 'stat_block_section', unit: 'feet' }, traits: [{ name: 'Thrown', type: 'trait' }], weapon_group: undefined },
  // "2d10 if you have weapon specialization in simple weapons, or 3d10 if you have greater weapon specialization".
  effects: [{ target: 'strikes.{app}.ranged.damage.0.count', from: 'weapon_specialization' }] });
thrown.json.stat_block.statistics.category = 'Simple';

export default [
  animal('fist', 'Fist', 10, 'bludgeoning', 'Grapple'),
  animal('jaws', 'Jaws', 10, 'piercing'),
  animal('claw', 'Claw', 6, 'slashing', 'Agile'),
  animal('horn', 'Horn', 10, 'piercing', 'Shove'),
  animal('antler', 'Antler', 10, 'piercing', 'Grapple'),
  animal('frog_jaws', 'Jaws', 10, 'bludgeoning'),
  animal('tongue', 'Tongue', 4, 'bludgeoning', 'Agile'),
  animal('shark_jaws', 'Jaws', 10, 'piercing', 'Grapple'),
  animal('fangs', 'Fangs', 10, 'piercing', 'Grapple'),
  animal('wolf_jaws', 'Jaws', 10, 'piercing', 'Trip'),
  thrown,
];
