// The unarmed attacks of Witch's Armaments (Player Core p. 186, fc82.58), records of our own beside the Fist, as a
// heritage's are (heritage_attacks.js). Print gives Iron Teeth no traits.
const attack = (id, name, die, type, traits) => ({
  id: `pf2e:witchs-armament:${id}`,
  repeatable: true,
  strikes: { melee: { mode: 'melee' } },
  json: {
    name, type: 'weapon', sources: [{ name: 'Player Core', page: 186, type: 'source' }],
    stat_block: {
      traits: traits.map((t) => ({ name: t, type: 'trait' })),
      statistics: { category: 'Unarmed', subtype: 'statistics', type: 'stat_block_section' },
      offense: { weapon_modes: [{
        subtype: 'melee', type: 'stat_block_section', weapon_type: 'Melee', weapon_group: { name: 'Brawling', type: 'weapon_group' },
        damage: [{ damage_type: type, dice_count: 1, die_size: die, formula: `1d${die}`, subtype: 'attack_damage', type: 'stat_block_section' }],
      }] },
    },
  },
});

export default [
  attack('eldritch_nails', 'Nails', 6, 'slashing', ['Agile', 'Unarmed']),
  attack('iron_teeth', 'Jaws', 8, 'piercing', []),
  attack('living_hair', 'Hair', 4, 'bludgeoning', ['Agile', 'Disarm', 'Finesse', 'Trip', 'Unarmed']),
];
