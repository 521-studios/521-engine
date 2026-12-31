// What a companion's support benefit adds to its owner's Strikes (fc82.76; Player Core pp. 207-211, Core Rulebook pp. 215-217), behind one
// switch. When it counts (in its reach, while riding it) is in the printed benefit, character.companions' support_benefit. The other
// types' benefits change only the foe or where you stand, so they're that text alone.
import { PER_DIE, WHEN_NODE } from '../../modules.js';

const situation = 'while your companion supports you';
// "If your bear is nimble or savage, the slashing damage increases to 2d8": one die more, however many of the two it is.
// ponytail: with two companions (marked), an advanced one's extra die goes to both; Beastmaster needs a node for each.
const dice = (entry_id, value) => ({ entry_id, ends_with_parent: true, nodes: { 'companions.advanced': { base: 0, data: { max: 1 } } }, effects: [
  { target: 'strikes.*.*.damage', op: 'append', value: { count: 1, ...value }, situation },
  { target: `strikes.*.*.damage.${entry_id}@{app}.count`, compute: WHEN_NODE, args: { node: 'companions.advanced', value: 1 } },
] });
const charge = (by, more) => ({ target: 'strikes.*.*.damage.0.flat', where: { kind: 'melee', main: true, ...more }, compute: PER_DIE, args: { by }, bonus_type: 'circumstance', situation });

export default [
  dice('d61c0579-1a16-4800-a738-620439ac9f46', { die: 8, type: 'slashing', notes: 'from your bear' }),
  dice('702730d2-44d2-4078-989e-2eb9d0611cd3', { die: 4, type: 'bleed', persistent: true }),
  dice('1158745a-4a67-4abd-86c9-96b1985cc773', { die: 6, type: 'bleed', persistent: true }),
  dice('07655871-ac3d-4ca5-9349-c3471e475cb3', { die: 4, type: 'fire', notes: 'from your drake' }),
  dice('fd9854fb-0e7f-40b4-89d1-b31c428ca15e', { die: 6, type: 'poison', persistent: true }),
  dice('394d9d7e-c5b8-4317-919c-1be70624a71a', { die: 8, type: 'slashing', notes: 'from your shark, if the Strike deals slashing or piercing damage' }),
  // The horse: "a circumstance bonus to damage for that Strike equal to twice the number of weapon damage dice. If your weapon already
  // has the jousting weapon trait, increase the trait's damage bonus by 2 per die instead": 1 a die with the trait, so 3.
  { entry_id: '65182e45-6bd3-47f4-9df0-a10f315d835a', ends_with_parent: true, effects: [charge(2), charge(3, { traits: 'jousting' })] },
];
