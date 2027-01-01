// Rogue feats, levels 1 to 10 (Player Core pp. 159, 169-175, fc82.41, fc82.99). Each was read in full; those that need nothing on
// the sheet are in review/no_rules.js.
import { BY_RANK, WHEN_RANKED } from '../../modules.js';

const SAVES = ['saves.fortitude', 'saves.reflex', 'saves.will'];
const circumstance = (target, value, situation) => ({ target, value, bonus_type: 'circumstance', situation });
// "your circumstance bonuses against traps increase to +2" with master proficiency in Thievery.
const trap = (target, label) => ({ target, compute: BY_RANK, args: { rank: 'rank.skills.thievery', by: [1, 1, 1, 2, 2] }, bonus_type: 'circumstance', ...label });

const general = (id, name, entry_id, game_id) => ({ id, level: 1, feat_kind: 'general', ref: { name, entry_id, game_id, version: '1.0', book: 'Player Core', page: 260 } });
const says = (id, name, text) => ({ target: 'abilities.automatic', op: 'add', entry: { id, name, text } });
// The debilitations a feat adds to Debilitating Strike's list.
const debilitations = (name, text) => says(name.toLowerCase().replace(' ', '_'), `Debilitating Strike (${name})`, `Add the following debilitations to the list you can choose from when you use Debilitating Strike. ${text}`);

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
  // Levels 6 to 10 (fc82.99). Analyze Weakness, p. 172: beside the root's dice, so it's on each Strike that deals sneak attack damage and no other.
  { entry_id: '997516e5-f079-46c7-88df-dc3706a422e7', effects: [[2, 1], [1, 11], [1, 17]].map(([value, level]) => ({ target: 'sneak_attack.more', value, level, situation: 'with Analyze Weakness, the next time you deal sneak attack damage to that creature' })) },
  // Far Throw, Gang Up, p. 172; Light Step, Sly Disarm, p. 173.
  { entry_id: '3d22ae8a-d0dc-424f-8b3d-da7937b80ff6', effects: [says('far_throw', 'Far Throw', 'When you Strike with a thrown weapon, you take only a –1 penalty for each additional range increment between you and the target, rather than a –2 penalty.')] },
  { entry_id: '03eb69e3-47bd-4633-a4f8-2ca77870eeec', effects: [says('gang_up', 'Gang Up', 'You can flank an enemy if it’s within reach of both of you and an ally—you and your ally don’t have to be on opposite sides. This benefits your allies as well as you, but only if they’re flanking with you, not each other. The other requirements for flanking must still be met.')] },
  { entry_id: 'ac7f9fe4-bc03-45ea-965a-48603a971689', effects: [says('light_step', 'Light Step', 'When you Stride or Step, you can ignore difficult terrain.')] },
  { entry_id: 'a3eeaf24-a9f1-4b4c-9d2f-823ab8c2fc91', effects: [says('sly_disarm', 'Sly Disarm', 'You can use Thievery instead of Athletics when you attempt a Disarm. When you use Thievery to attempt a Disarm and succeed, the target is off-guard against the next attack you make before the end of your turn.')] },
  // Bullseye, p. 173.
  { entry_id: '73a9e15f-a791-4d47-824e-e8d384393af7', effects: [{ ...circumstance('strikes.*.*.attack', 1, 'with Bullseye, on your next Strike with a thrown weapon'), where: { kind: 'ranged', traits: 'thrown' } }] },
  // Improved Poison Weapon, p. 173.
  { entry_id: 'accf6213-ab28-49a1-860d-c30c1ddda824', effects: [says('improved_poison_weapon', 'Improved Poison Weapon', 'When you apply a simple poison with Poison Weapon, the poison deals 2d4 poison damage instead of 1d4 poison damage. You don’t waste a poison you apply with Poison Weapon on a critically failed attack roll.')] },
  // Nimble Roll, p. 173: Nimble Dodge's +2.
  { entry_id: 'b3ccb0cd-88c5-4d06-bd3c-5200a6ba7238', effects: [circumstance('saves.reflex', 2, 'with Nimble Dodge, against the triggering effect')] },
  // Predictive Purchase, p. 174.
  { entry_id: '4e69f60f-da4a-4c2a-b48a-717b8ea8d8b0', grants: [general('planner', 'Prescient Planner', '6d12c44c-cec8-4b42-964c-9a9e23422527', '7addaabc49d0b68b6a4573139f28f3af'), general('consumable', 'Prescient Consumable', 'bfe652fa-9e90-48ef-afc0-0309261473bb', '113c1985985446813e466e18d234ee16')],
    effects: [says('predictive_purchase_rogue', 'Predictive Purchase', 'When using Prescient Planner, you can draw the item from your backpack (or a similar container) as a 2-action activity, instead of taking 1 minute to do so.')] },
  // Sly Striker, p. 174: 1d6, and 2d6 from 14th level with 3d6 or more sneak attack damage (strikes.js).
  { entry_id: 'd3610bd7-13a9-4e4a-a6b0-d9a9b72af5cf', effects: [{ target: 'sneak_attack.sly_striker', value: 1 }, { target: 'sneak_attack.sly_striker', level: 14, compute: WHEN_RANKED, args: { node: 'sneak_attack.dice', rank: 'sneak_attack.dice', min: 3 } }] },
  // Methodical, Precise, Tactical and Vicious Debilitations, p. 175.
  { entry_id: 'dfa4656f-ea00-46eb-8cf6-5c0611e8aaff', effects: [debilitations('Methodical Debilitations', 'The target can’t flank or contribute to allies’ flanking. Or: The target doesn’t gain a circumstance bonus to AC from Raising a Shield, lesser cover, or standard cover; it gains a +2 circumstance bonus to AC only from greater cover or Taking Cover.')] },
  { entry_id: '034cf993-1479-4d58-8717-97dd43e32fda', effects: [debilitations('Precise Debilitations', 'The target takes an additional 2d6 precision damage from your attacks. Or: The target becomes off-guard.'),
    { target: 'strikes.*.*.damage', op: 'append', value: { count: 2, die: 6, type: 'precision' }, situation: 'against a target with the 2d6 debilitation of Precise Debilitations' }] },
  { entry_id: 'adf5b445-7fe4-41ef-aadf-37926014ba1f', effects: [debilitations('Tactical Debilitations', 'The target can’t use reactions. Or: The target can’t flank or contribute to allies’ flanking.')] },
  { entry_id: 'aa245fd0-5f1a-495a-bee8-77c690c6adf6', effects: [debilitations('Vicious Debilitations', 'The target gains weakness 5 to your choice of bludgeoning, piercing, or slashing damage. Or: The target becomes clumsy 1.')] },
  // Sneak Adept, p. 175.
  { entry_id: 'd7a97e30-71e1-47e4-b02f-49fe0b619729', effects: [says('sneak_adept', 'Sneak Adept', 'When you roll a failure on a Sneak action, you get a success instead. You can still critically fail.')] },
];
