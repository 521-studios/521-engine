// Remastered conditions (Player Core) as game objects. Effects name generic nodes, never document paths,
// so a condition works on anything with these nodes: a converted creature or a character.

// Every check and DC: AC, Perception, saves, skills and each Strike's attack bonus. A Strike's 2nd and 3rd
// attacks read its first, so they take the penalty through it.
export const CHECKS_AND_DCS = ['ac', 'perception', 'saving_throws.*', 'skills.*', 'attacks.*.bonus'];

// Player Core pp. 444, 446: a status penalty equal to the value to all checks and DCs.
const VALUED = {
  frightened: { name: 'Frightened', targets: CHECKS_AND_DCS },
  sickened: { name: 'Sickened', targets: CHECKS_AND_DCS },
};

// The condition as a game object, for DAG.load(). Value 0 is no condition: the object has no effects.
// Remove it with dag.removeModifiersBySource(id); to change the value, remove it and load the new one.
export function condition(key, value) {
  const def = VALUED[key];
  if (!def) throw new Error(`unknown condition: ${key}`);
  if (!Number.isInteger(value) || value < 0) throw new Error(`${def.name} needs a whole number value of 0 or more, got ${value}`);
  return {
    id: `pf2e:condition:${key}`,
    name: `${def.name} ${value}`,
    type: 'condition',
    effects: value === 0 ? [] : def.targets.map((target) => ({ target, value: -value, bonus_type: 'status' })),
  };
}
