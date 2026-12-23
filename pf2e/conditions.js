// Remastered conditions (Player Core) as game objects. Effects name generic nodes, never document paths,
// so a condition works on anything with these nodes: a converted creature or a character.
import { DRAINED_HP } from './modules.js';

// Every check and DC: AC, Perception, saves, skills and each Strike's attack bonus. A Strike's 2nd and 3rd
// attacks read its first, so they take the penalty through it.
export const CHECKS_AND_DCS = ['ac', 'perception', 'saving_throws.*', 'skills.*', 'attacks.*.bonus'];

// The checks and DCs built on these attributes, read from each node's data.attribute.
const basedOn = (...attributes) => attributes.flatMap((attribute) => CHECKS_AND_DCS.map((target) => ({ target, where: { attribute } })));

// Player Core pp. 442-446: each puts a status penalty equal to its value on these.
const VALUED = {
  frightened: { name: 'Frightened', targets: CHECKS_AND_DCS.map((target) => ({ target })) },
  sickened: { name: 'Sickened', targets: CHECKS_AND_DCS.map((target) => ({ target })) },
  clumsy: { name: 'Clumsy', targets: basedOn('dex') },
  // Strength-based damage too: a Strike's main damage, the component built on Str.
  enfeebled: { name: 'Enfeebled', targets: [...basedOn('str'), { target: 'attacks.*.damage.*.flat', where: { attribute: 'str' } }] },
  stupefied: { name: 'Stupefied', targets: basedOn('int', 'wis', 'cha') },
  drained: { name: 'Drained', targets: basedOn('con') },
};

const idOf = (key) => `pf2e:condition:${key}`;

// The condition as a game object, for DAG.load() with the pf2e registry. Value 0 is no condition: the object
// has no effects. Drained also lowers max HP by its value times the level, so it carries its value as the node
// conditions.drained. To change a value, removeCondition() and load the new one.
export function condition(key, value) {
  const def = VALUED[key];
  if (!def) throw new Error(`unknown condition: ${key}`);
  if (!Number.isInteger(value) || value < 0) throw new Error(`${def.name} needs a whole number value of 0 or more, got ${value}`);
  const obj = { id: idOf(key), name: `${def.name} ${value}`, type: 'condition', effects: [] };
  if (value === 0) return obj;
  obj.effects = def.targets.map((t) => ({ ...t, value: -value, bonus_type: 'status' }));
  if (key === 'drained') {
    obj.nodes = { 'conditions.drained': { base: value } };
    obj.effects.push({ target: 'hp_max', compute: DRAINED_HP });
  }
  return obj;
}

// Takes the condition's effects, and its value node if it has one, out of the DAG.
export function removeCondition(dag, key) {
  if (!VALUED[key]) throw new Error(`unknown condition: ${key}`);
  dag.removeModifiersBySource(idOf(key));
  if (dag.hasNode(`conditions.${key}`)) dag.removeNode(`conditions.${key}`);
}
