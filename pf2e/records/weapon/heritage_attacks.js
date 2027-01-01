// Unarmed attacks a heritage or an ancestry feat gives as text (Player Core, fc82.40, fc82.97). Records of our own in the published
// weapon shape, as the animal attacks are, but beside the Fist: they don't replace it, except Iron Fists', which is the Fist changed.
// The group's critical specialization effect, as the published Fist prints it.
const BRAWLING = { name: 'Brawling', type: 'weapon_group', text: 'The target must succeed at a Fortitude save against your class DC or be slowed 1 until the end of your next turn.' };
const unarmed = (id, name, page, die, type, traits, { mode = {}, effects } = {}) => ({
  id, repeatable: true,
  strikes: { [mode.subtype ?? 'melee']: { mode: mode.subtype ?? 'melee' } },
  ...(effects ? { effects } : {}),
  json: {
    name, type: 'weapon', sources: [{ name: 'Player Core', page, type: 'source' }],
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
];
