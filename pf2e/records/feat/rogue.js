// Rogue feats, levels 1 to 5 (Player Core pp. 159, 169-172, fc82.41). Each was read in full; those that need nothing on
// the sheet are in review/no_rules.js.
import { BY_RANK } from '../../modules.js';

const SAVES = ['saves.fortitude', 'saves.reflex', 'saves.will'];
const circumstance = (target, value, situation) => ({ target, value, bonus_type: 'circumstance', situation });
// "your circumstance bonuses against traps increase to +2" with master proficiency in Thievery.
const trap = (target, label) => ({ target, compute: BY_RANK, args: { rank: 'rank.skills.thievery', by: [1, 1, 1, 2, 2] }, bonus_type: 'circumstance', ...label });

export default [
  // Avenger Dedication, War of Immortals p. 58.
  { entry_id: 'd8d65127-99c8-4378-81f5-6b271164dbbe', effects: SAVES.map((n) => ({ target: n, value: 1, bonus_type: 'status', against: 'divine spells and effects that deal spirit damage' })),
    not_encoded: ['Avenger Dedication: "You can use Religion to Coerce, Gather Information, or Track as long as you are in a town or city with a church dedicated to your deity". Not on the sheet'] },
  // Nimble Dodge, p. 169.
  { entry_id: '16f6e088-1794-4500-a7ba-4bd14ad20ff4', effects: [circumstance('ac', 2, 'with Nimble Dodge')] },
  // Trap Finder, p. 169. What it lets you find and disable changes no number.
  { entry_id: 'de3e978a-ac0f-428b-9e9f-63eec154b986',
    effects: [trap('perception', { situation: 'to find traps' }), ...['ac', ...SAVES].map((n) => trap(n, { against: 'traps' }))] },
  // You're Next, p. 171.
  { entry_id: 'e4edaa8a-722e-486c-8fd7-e040f6258553', effects: [circumstance('skills.intimidation', 2, "to Demoralize with You're Next")] },
  // Underhanded Assault, p. 171: "a –2 penalty", untyped.
  { entry_id: 'fbd648f9-b4b7-421f-9420-15338cb39daf', effects: [{ target: 'skills.stealth', value: -2, situation: 'to Sneak with Underhanded Assault' }] },
  // Predictable!, p. 171: AC and your next save against the creature you read.
  { entry_id: '6d89fde9-2c42-467e-8fdf-9877687d4582',
    effects: [['critical success', 2], ['success', 1], ['critical failure', -1]].flatMap(([degree, value]) => ['ac', ...SAVES].map((n) => circumstance(n, value, `against the target of Predictable!, after a ${degree}`))) },
  // Strong Arm, p. 171.
  { entry_id: 'e8299e5f-ed9d-45fd-a0b1-d11ce72b70b4',
    not_encoded: ['Strong Arm: "When you Strike with a thrown weapon, the weapon’s range increment increases by 10 feet." The range on the sheet is the printed one'] },
  // Poison Weapon, p. 171.
  { entry_id: '9480d366-4029-41c9-a04b-e2a8c2554eca',
    not_encoded: ['Poison Weapon: "During your daily preparations, you can prepare a number of simple injury poisons equal to your rogue level", and each deals "1d4 poison damage with no saving throw". Not on the sheet'] },
];
