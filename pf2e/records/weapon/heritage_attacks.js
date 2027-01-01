// Unarmed attacks a heritage or an ancestry feat gives as text (Player Core, fc82.40, fc82.97). Records of our own in the published
// weapon shape, as the animal attacks are, but beside the Fist: they don't replace it, except Iron Fists', which is the Fist changed.
// The group's critical specialization effect, as the published Fist prints it.
import { BY_RANK } from '../../modules.js';
import { ANCESTRY_RULES } from '../../ancestries.js';
import { RAGING } from '../../rules.js';

const BRAWLING = { name: 'Brawling', type: 'weapon_group', text: 'The target must succeed at a Fortitude save against your class DC or be slowed 1 until the end of your next turn.' };
const unarmed = (id, name, page, die, type, traits, { mode = {}, effects, book = 'Player Core' } = {}) => ({
  id, repeatable: true,
  strikes: { [mode.subtype ?? 'melee']: { mode: mode.subtype ?? 'melee' } },
  ...(effects ? { effects } : {}),
  json: {
    name, type: 'weapon', sources: [{ name: book, page, type: 'source' }],
    stat_block: {
      traits: traits.map((t) => ({ type: 'trait', ...(typeof t === 'string' ? { name: t } : t) })),
      statistics: { category: 'Unarmed', subtype: 'statistics', type: 'stat_block_section' },
      offense: { weapon_modes: [{
        subtype: 'melee', type: 'stat_block_section', weapon_type: 'Melee', weapon_group: BRAWLING,
        damage: [{ damage_type: type, dice_count: 1, die_size: die, formula: `1d${die}`, subtype: 'attack_damage', type: 'stat_block_section' }], ...mode,
      }] },
    },
  },
});
const heritage = (name, page) => unarmed(`pf2e:heritage-attack:${name.toLowerCase()}`, name, page, 6, 'piercing', ['Finesse', 'Unarmed']);
const feat = (id, ...more) => unarmed(`pf2e:feat-attack:${id}`, ...more);
// A Monk stance's (Player Core 2 p. 117's table, each in the brawling group), on the sheet always: you can Strike with it only in its stance.
const stance = (id, name, page, die, type, traits, more = {}) => unarmed(`pf2e:stance-attack:${id}`, name, page, die, type, [...traits, 'Unarmed'], { ...more, book: 'Player Core 2' });

// The Barbarian's animal instinct (Player Core 2 p. 74's table, each in the brawling group), on the sheet always: you have them only while raging.
// "Increase the damage die size ... by one step, and increase the additional damage from Rage from 2 to 5", then 12 (7th and 15th); half of each if agile.
const animal = (id, name, die, type, ...traits) => {
  const extra = traits.includes('Agile') ? [1, 4] : [3, 7]; // 1, 2, 6 or 2, 5, 12 with Rage's own
  return unarmed(`pf2e:instinct-attack:${id}`, name, 74, die, type, [...traits, 'Unarmed'], { book: 'Player Core 2', effects: [
    { target: 'strikes.{app}.melee.damage.0.die', value: 2, bonus_type: 'die_step', level: 7 },
    ...[7, 15].map((level, i) => ({ target: 'strikes.{app}.melee.damage.0.flat', value: extra[i], level, situation: RAGING }))] });
};

// Oversized Throw's object (p. 78).
const thrown = unarmed('pf2e:feat-attack:oversized_throw', 'Oversized Throw', 78, 10, 'bludgeoning', [], { book: 'Player Core 2',
  mode: { subtype: 'ranged', weapon_type: 'Ranged', range: { range: 20, subtype: 'range', text: '20 ft.', type: 'stat_block_section', unit: 'feet' }, traits: [{ name: 'Thrown', type: 'trait' }], weapon_group: undefined },
  // "2d10 if you have weapon specialization in simple weapons, or 3d10 if you have greater weapon specialization".
  effects: [{ target: 'strikes.{app}.ranged.damage.0.count', from: 'weapon_specialization' }] });
thrown.json.stat_block.statistics.category = 'Simple';

export default [
  // Razortooth Goblin's and Cactus Leshy's: "1d6 piercing damage ... in the brawling group and ... the finesse and unarmed traits".
  heritage('Jaws', 55), heritage('Spine', 67),
  // Seedpod. Print gives it no group and no traits.
  feat('seedpod', 'Seedpod', 68, 4, 'bludgeoning', [], { mode: { subtype: 'ranged', weapon_type: 'Ranged', range: { range: 30, subtype: 'range', text: '30 ft.', type: 'stat_block_section', unit: 'feet' },
    weapon_group: { text: 'Seedpods do not add critical specialization effects.', type: 'weapon_group' } } }),
  // Clawed Catfolk's, Strongjaw Kobold's and Saber Teeth's (Player Core 2).
  unarmed('pf2e:heritage-attack:catfolk_claw', 'Claw', 9, 6, 'slashing', ['Agile', 'Finesse', 'Unarmed'], { book: 'Player Core 2' }),
  unarmed('pf2e:heritage-attack:kobold_jaws', 'Jaws', 21, 6, 'piercing', ['Finesse', 'Unarmed'], { book: 'Player Core 2' }),
  // The Tengu's beak, Dogtooth Tengu's, and Taloned Tengu's talons.
  unarmed('pf2e:ancestry-attack:beak', 'Beak', 33, 6, 'piercing', ['Finesse', 'Unarmed'], { book: 'Player Core 2' }),
  unarmed('pf2e:heritage-attack:dogtooth_beak', 'Beak', 33, 6, 'piercing', [{ name: 'Deadly', value: 'd8' }, 'Finesse', 'Unarmed'], { book: 'Player Core 2', effects: [{ target: 'ancestry.beak', value: -1 }] }),
  unarmed('pf2e:heritage-attack:talons', 'Talons', 33, 4, 'slashing', ['Agile', 'Finesse', 'Unarmed', { name: 'Versatile', value: 'P' }], { book: 'Player Core 2' }),
  // The Kholo's jaws (p. 17), and Crunch's (p. 18). The Lizardfolk's claws (p. 25), and Iruxi Armaments' three (p. 26): "At 5th level, whenever
  // you get a critical hit with one of the unarmed attacks you have gained or improved with this feat, you get its critical specialization effect."
  unarmed('pf2e:ancestry-attack:kholo_jaws', 'Jaws', 17, 6, 'piercing', ['Unarmed'], { book: 'Player Core 2' }),
  feat('crunch', 'Jaws', 18, 8, 'piercing', ['Grapple', 'Unarmed'], { book: 'Player Core 2', ...ANCESTRY_RULES.inPlaceOf('ancestry.jaws') }),
  unarmed('pf2e:ancestry-attack:lizardfolk_claw', 'Claw', 25, 4, 'slashing', ['Agile', 'Finesse', 'Unarmed'], { book: 'Player Core 2' }),
  ...[['claws', 'Claw', 6, 'slashing', ['Agile', 'Finesse', 'Unarmed', { name: 'Versatile', value: 'P' }]], ['fangs', 'Fangs', 8, 'piercing', ['Unarmed']], ['tail', 'Tail', 6, 'bludgeoning', ['Sweep', 'Unarmed']]]
    .map(([id, name, die, type, traits]) => feat(`iruxi_${id}`, name, 26, die, type, traits, { book: 'Player Core 2', effects: [
      { target: 'strikes.{app}.melee.critical_specialization', value: 1, level: 5, bonus_type: 'critical_specialization' }, ...(id === 'claws' ? ANCESTRY_RULES.inPlaceOf('ancestry.claws').effects : [])] })),
  // The Ratfolk's jaws (p. 29), and Vicious Incisors' (p. 30).
  unarmed('pf2e:ancestry-attack:ratfolk_jaws', 'Jaws', 29, 4, 'piercing', ['Agile', 'Finesse', 'Unarmed'], { book: 'Player Core 2' }),
  feat('vicious_incisors', 'Jaws', 30, 6, 'piercing', ['Agile', 'Backstabber', 'Finesse', 'Unarmed'], { book: 'Player Core 2', ...ANCESTRY_RULES.inPlaceOf('ancestry.jaws') }),
  // Fangs (p. 43). Draconic Aspect's three (p. 46), each with Deadly Aspect's too.
  feat('dhampir_fangs', 'Fangs', 43, 6, 'piercing', ['Grapple', 'Unarmed'], { book: 'Player Core 2' }),
  ...[['claw', 'Claw', 4, 'slashing', ['Agile', 'Finesse', 'Unarmed']], ['jaws', 'Jaws', 6, 'piercing', ['Forceful', 'Unarmed']], ['tail', 'Tail', 6, 'bludgeoning', ['Sweep', 'Trip', 'Unarmed']]]
    .flatMap(([id, name, die, type, traits]) => [[`draconic_${id}`, traits], [`deadly_${id}`, [{ name: 'Deadly', value: 'd8' }, ...traits]]].map(([x, all]) => feat(x, name, 46, die, type, all, { book: 'Player Core 2' }))),
  feat('saber_teeth', 'Jaws', 10, 6, 'piercing', ['Unarmed'], { book: 'Player Core 2' }),
  // Iron Fists: the Fist (p. 277) without nonlethal and with shove, in the Fist's place.
  feat('iron_fists', 'Fist', 72, 4, 'bludgeoning', ['Agile', 'Finesse', 'Shove', 'Unarmed'], { effects: [{ target: 'unarmed.fist', value: -1 }] }),
  feat('tusks', 'Tusks', 72, 6, 'piercing', ['Finesse', 'Unarmed']),
  feat('hag_claws', 'Claw', 77, 4, 'slashing', ['Agile', 'Finesse', 'Unarmed']),
  feat('slag_may', 'Claw', 77, 6, 'slashing', ['Grapple', 'Unarmed']),
  // Bestial Manifestation's four.
  feat('bestial_claw', 'Claw', 80, 4, 'slashing', ['Agile', 'Finesse', 'Unarmed', { name: 'Versatile', value: 'P' }]),
  feat('bestial_hoof', 'Hoof', 80, 6, 'bludgeoning', ['Finesse', 'Unarmed']),
  feat('bestial_jaws', 'Jaws', 80, 6, 'piercing', ['Finesse', 'Unarmed']),
  feat('bestial_tail', 'Tail', 80, 4, 'bludgeoning', ['Agile', 'Finesse', 'Unarmed']),
  stance('crane_wing', 'Crane Wing', 118, 6, 'bludgeoning', ['Agile', 'Finesse', 'Nonlethal']),
  stance('dragon_tail', 'Dragon Tail', 118, 10, 'bludgeoning', ['Backswing', 'Nonlethal']),
  stance('falling_stone', 'Falling Stone', 119, 8, 'bludgeoning', ['Forceful', 'Nonlethal']),
  stance('stumbling_swing', 'Stumbling Swing', 119, 8, 'bludgeoning', ['Agile', 'Backstabber', 'Finesse', 'Nonlethal']),
  stance('tiger_claw', 'Tiger Claw', 119, 8, 'slashing', ['Agile', 'Finesse', 'Nonlethal']),
  stance('wolf_jaw', 'Wolf Jaw', 119, 8, 'piercing', ['Agile', 'Backstabber', 'Finesse', 'Nonlethal']),
  // Venomous (p. 119): "an additional 1 persistent poison damage. This increases to 2 persistent poison damage if the weapon has a greater striking rune",
  // which is 3 weapon dice. ponytail: a feature that gives always-on weapon dice would read as the rune; none does.
  stance('iron_sweep', 'Iron Sweep', 123, 8, 'bludgeoning', ['Nonlethal', 'Parry', 'Sweep']),
  stance('lashing_branch', 'Lashing Branch', 123, 8, 'slashing', ['Agile', 'Finesse', 'Nonlethal']),
  // The attacks two qi spells' stances give (p. 257), not spells themselves.
  stance('shadow_grasp', 'Shadow Grasp', 257, 4, 'void', ['Agile', 'Grapple', 'Reach']),
  stance('wind_crash', 'Wind Crash', 257, 6, 'bludgeoning', ['Agile', 'Nonlethal', 'Propulsive'], { mode: { subtype: 'ranged', weapon_type: 'Ranged', range: { range: 30, subtype: 'range', text: '30 ft.', type: 'stat_block_section', unit: 'feet' } } }),
  stance('cobra_fang', 'Cobra Fang', 121, 4, 'piercing', ['Agile', { name: 'Deadly', value: 'd10' }, 'Finesse', 'Venomous'], {
    mode: { damage: [{ damage_type: 'piercing', dice_count: 1, die_size: 4, formula: '1d4', subtype: 'attack_damage', type: 'stat_block_section' }, { damage_type: 'poison', formula: '1', persistent: true, subtype: 'attack_damage', type: 'stat_block_section' }] },
    effects: [{ target: 'strikes.{app}.melee.damage.1.flat', compute: BY_RANK, args: { rank: 'strikes.{app}.melee.damage.0.count', by: [0, 0, 0, 1, 1] } }] }),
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
