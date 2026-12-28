// The Core Rulebook's Fist (p. 280), legacy. It has the Unarmed trait, so an Awakened Animal's attack choice can pick it;
// picked there, it is the attack "instead of the fist" (Howl of the Wild), so it hides the root's Player Core Fist as an
// animal attack does (521-Architect, fc82.33). Repeatable, as the Player Core Fist is.
export default {
  entry_id: 'fb61fdf4-9df7-494c-820c-81b5004f211d',
  repeatable: true,
  strikes: { melee: { mode: 'melee' } },
  effects: [{ target: 'unarmed.fist', value: -1 }],
};
