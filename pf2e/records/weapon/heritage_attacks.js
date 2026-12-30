// Unarmed attacks a heritage gives as text (Player Core, fc82.40): Razortooth Goblin's jaws (p. 55) and Cactus Leshy's
// spine (p. 67), each "1d6 piercing damage ... in the brawling group and ... the finesse and unarmed traits". Records of
// our own in the published weapon shape, as the animal attacks are, but beside the Fist: they don't replace it.
const attack = (name, page) => ({
  id: `pf2e:heritage-attack:${name.toLowerCase()}`,
  repeatable: true,
  strikes: { melee: { mode: 'melee' } },
  json: {
    name, type: 'weapon', sources: [{ name: 'Player Core', page, type: 'source' }],
    stat_block: {
      traits: ['Finesse', 'Unarmed'].map((t) => ({ name: t, type: 'trait' })),
      statistics: { category: 'Unarmed', subtype: 'statistics', type: 'stat_block_section' },
      offense: { weapon_modes: [{
        subtype: 'melee', type: 'stat_block_section', weapon_type: 'Melee', weapon_group: { name: 'Brawling', type: 'weapon_group' },
        damage: [{ damage_type: 'piercing', dice_count: 1, die_size: 6, formula: '1d6', subtype: 'attack_damage', type: 'stat_block_section' }],
      }] },
    },
  },
});

export default [attack('Jaws', 55), attack('Spine', 67)];
