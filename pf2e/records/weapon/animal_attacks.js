// The Animal Attacks sidebar of Awakened Animal (Howl of the Wild, the entry from p. 23; pfsrd2-data's
// awakened_animal.json), the attacks it lists besides the published Fist: "a special unarmed
// attack instead of the fist unarmed attack humanoids typically gain. This attack is in the brawling weapon group."
// Each is a record of our own, written in the published weapon shape so its Strike comes from print as a weapon's
// does (pf2e/strikes.js); test/printed-rules.test.js compares them with the published table.
const TYPES = { B: 'bludgeoning', P: 'piercing', S: 'slashing' };
const attack = (name, die, type, traits) => ({
  id: `pf2e:animal-attack:${name.toLowerCase()}`,
  repeatable: true,
  strikes: { melee: { mode: 'melee' } },
  // It replaces the root's Fist.
  effects: [{ target: 'unarmed.fist', value: -1 }],
  json: {
    name, type: 'weapon', sources: [{ name: 'Howl of the Wild', page: 23, type: 'source' }],
    stat_block: {
      traits: traits.map((t) => ({ name: t, type: 'trait' })),
      statistics: { category: 'Unarmed', subtype: 'statistics', type: 'stat_block_section' },
      offense: { weapon_modes: [{
        subtype: 'melee', type: 'stat_block_section', weapon_type: 'Melee', weapon_group: { name: 'Brawling', type: 'weapon_group' },
        damage: [{ damage_type: TYPES[type], dice_count: 1, die_size: die, formula: `1d${die}`, subtype: 'attack_damage', type: 'stat_block_section' }],
      }] },
    },
  },
});

export default [
  attack('Antler', 6, 'P', ['Finesse', 'Unarmed']),
  attack('Beak', 6, 'P', ['Finesse', 'Unarmed']),
  attack('Claw', 4, 'S', ['Agile', 'Finesse', 'Unarmed']),
  attack('Fangs', 6, 'P', ['Finesse', 'Unarmed']),
  attack('Horn', 6, 'P', ['Finesse', 'Unarmed']),
  attack('Jaws', 6, 'P', ['Finesse', 'Unarmed']),
  attack('Tail', 6, 'B', ['Finesse', 'Trip', 'Unarmed']),
  attack('Talon', 4, 'P', ['Agile', 'Finesse', 'Unarmed']),
  attack('Tongue', 6, 'B', ['Finesse', 'Unarmed']),
  attack('Wing', 4, 'B', ['Agile', 'Finesse', 'Unarmed']),
];
