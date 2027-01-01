// Unarmed attacks a heritage or an ancestry feat gives as text (Player Core, fc82.40, fc82.97). Records of our own in the published
// weapon shape, as the animal attacks are, but beside the Fist: they don't replace it, except Iron Fists', which is the Fist changed.
// The group's critical specialization effect, as the published Fist prints it.
import { BY_RANK } from '../../modules.js';

const BRAWLING = { name: 'Brawling', type: 'weapon_group', text: 'The target must succeed at a Fortitude save against your class DC or be slowed 1 until the end of your next turn.' };
export const unarmed = (id, name, page, die, type, traits, { mode = {}, effects, book = 'Player Core' } = {}) => ({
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

export default [
  // Razortooth Goblin's and Cactus Leshy's: "1d6 piercing damage ... in the brawling group and ... the finesse and unarmed traits".
  heritage('Jaws', 55), heritage('Spine', 67),
  // Seedpod. Print gives it no group and no traits.
  feat('seedpod', 'Seedpod', 68, 4, 'bludgeoning', [], { mode: { subtype: 'ranged', weapon_type: 'Ranged', range: { range: 30, subtype: 'range', text: '30 ft.', type: 'stat_block_section', unit: 'feet' },
    weapon_group: { text: 'Seedpods do not add critical specialization effects.', type: 'weapon_group' } } }),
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
  stance('cobra_fang', 'Cobra Fang', 121, 4, 'piercing', ['Agile', { name: 'Deadly', value: 'd10' }, 'Finesse', 'Venomous'], {
    mode: { damage: [{ damage_type: 'piercing', dice_count: 1, die_size: 4, formula: '1d4', subtype: 'attack_damage', type: 'stat_block_section' }, { damage_type: 'poison', formula: '1', persistent: true, subtype: 'attack_damage', type: 'stat_block_section' }] },
    effects: [{ target: 'strikes.{app}.melee.damage.1.flat', compute: BY_RANK, args: { rank: 'strikes.{app}.melee.damage.0.count', by: [0, 0, 0, 1, 1] } }] }),
];
