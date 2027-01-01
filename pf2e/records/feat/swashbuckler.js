// Swashbuckler feats, levels 1 to 10 (Player Core 2 pp. 163-167). Each was read in full; those that change nothing on the sheet are in review/no_rules.js.
import { HALF } from '../../modules.js';
import { FINISHER, PANACHE, precise } from '../../swashbuckler.js';

const circumstance = (target, value, situation) => ({ target, value, bonus_type: 'circumstance', situation });
const says = (id, name, text) => ({ target: 'abilities.automatic', op: 'add', entry: { id, name, text } });

export default [
  // Elegant Buckler: "increase the bonus from +1 to +2"
  { entry_id: 'ab9af0d3-9eea-4931-b843-62edc86e7761', effects: [{ target: 'shields.buckler', value: 1, bonus_type: 'item' },
    says('elegant_buckler', 'Elegant Buckler', 'While you have a buckler raised, if a creature critically misses you with a Strike, you gain panache until the end of your next turn.')] },
  // Extravagant Parry
  { entry_id: '1e38519a-678f-4a9f-ab43-4855ee844a98', effects: [circumstance('ac', 1, 'with Extravagant Parry'), circumstance('ac', 2, 'with Extravagant Parry, a free hand or a weapon with parry')] },
  // Flashy Dodge
  { entry_id: 'b10c93aa-2221-46fc-926d-04b2dc27d39b', effects: [circumstance('ac', 2, 'with Flashy Dodge')] },
  // Flying Blade: the lines are precise strike's (pf2e/swashbuckler.js), while you have this.
  { entry_id: '2977cc94-c564-4534-bcb6-f020fd90af34', effects: [says('flying_blade', 'Flying Blade', 'You apply your precise strike damage on ranged Strikes you make with a thrown weapon only within that weapon’s first range increment. This also allows you to make a thrown weapon ranged Strike for Confident Finisher and any other finisher that includes a Strike that can benefit from your precise strike.')] },
  // Plummeting Roll; its reaction is listed from its record.
  { entry_id: '07262c19-b8b4-4f51-993b-b65a8aec4e23', grants: [{ id: 'cat-fall', level: 1, feat_kind: 'skill', ref: { name: 'Cat Fall', entry_id: 'cc270079-3c07-418d-81ab-733e455cbb2a', game_id: '8a6ab9059f1c9244b777c2984326f67a', version: '1.0', book: 'Player Core', page: 253 } }] },
  // Charmed Life
  { entry_id: '889c4c1c-c2bd-4712-b8c4-47704f9abe4b', effects: ['fortitude', 'reflex', 'will'].map((s) => circumstance(`saves.${s}`, 2, 'with Charmed Life')) },
  // Flamboyant Athlete: half the land Speed's total, its bonuses with it.
  { entry_id: '22927ad3-cecf-4322-9a55-ada662c90073', effects: [...['climb', 'swim'].map((s) => ({ target: `speed.${s}`, compute: HALF, args: { node: 'speed' }, includes: 'speed', bonus_type: 'speed', situation: PANACHE })),
    says('flamboyant_athlete', 'Flamboyant Athlete', 'While you have panache, the DCs of your High Jumps and Long Jumps decrease by 10. This doesn’t combine with other abilities that reduce those DCs. The distance you can move with a vertical Leap increases to 5 feet. Your distance for a horizontal Leap increases to 15 feet if your Speed is at least 15 feet, or to 20 feet if your Speed is at least 30 feet.')] },
  // Swaggering Initiative
  { entry_id: '7c7d6304-6be6-4c43-95de-39ff95fe5b52', effects: [circumstance('perception', 2, 'for initiative')],
    not_encoded: ["Swaggering Initiative: its +2 also counts when you roll a skill for initiative, such as Stealth; it's shown on Perception only"] },
  // Levels 6 to 10 (fc82.99). Agile Maneuvers, p. 166: a skill's multiple attack penalty isn't a number here.
  { entry_id: '61b87145-a1c8-42fd-aa1b-1803077738ea', effects: [says('agile_maneuvers', 'Agile Maneuvers', "Your Disarm, Grapple, Reposition, Shove, and Trip actions have a lower multiple attack penalty. Even if your weapon or unarmed attack doesn't have the agile trait, the penalty is –4 if the action is your second attack on your turn, or –8 if it's your third or subsequent attack. If your weapon or unarmed attack is agile and you have panache, the penalty is reduced further, to –3 if it's the second attack on your turn or –6 if it's the third or subsequent.")] },
  // Combination Finisher, p. 166: 1 and 2 less, agile or not. "Finishers can be used only with weapons that deal additional damage with precise strike" (p. 163).
  { entry_id: 'a458df81-eb8e-4bd6-8c79-a7df3c584d39', effects: [['map2', 1], ['map3', 2]].flatMap(([n, value]) => precise((where) => ({ target: `strikes.*.*.${n}`, where, value, bonus_type: 'multiple_attack', situation: FINISHER }))) },
  // Precise Finisher, p. 166.
  { entry_id: '34d1f18f-3031-4a39-bec9-0c38f08bac8e', effects: [says('precise_finisher', 'Precise Finisher', 'On a failure with Confident Finisher, you apply your full precise strike damage instead of half.')] },
  // Dual Finisher, p. 167, as Double Slice.
  { entry_id: 'd6d68edf-29f2-420b-ab20-39a93eb289c9', effects: ['simple', 'martial', 'advanced'].map((category) => ({ target: 'strikes.*.*.attack', where: { kind: 'melee', category, agile: false }, value: -2, situation: 'for the second Strike of Dual Finisher' })) },
  // Flashy Roll, p. 167: Flashy Dodge's +2.
  { entry_id: '4be864f0-9d46-4046-89b3-a602fe85d81b', effects: [circumstance('saves.reflex', 2, 'with Flashy Dodge, against the triggering effect')] },
  // Vivacious Bravado, p. 167.
  { entry_id: '41fa02e9-c339-49fe-9d88-c9977a4a72d0', not_encoded: ['Vivacious Bravado: "You gain temporary Hit Points equal to your level plus your Charisma modifier". Not on the sheet'] },
  // Buckler Dance, p. 167: the buckler's own bonus while raised is a switch already.
  { entry_id: '821d4066-b464-4c58-9b4d-2b158143b3c2', effects: [says('buckler_dance', 'Buckler Dance', "While you're in this stance, you constantly have your buckler raised as if you'd used Raise a Shield, as long as you meet that action's requirements.")] },
  // Derring-do, p. 167.
  { entry_id: 'f6cfbce1-8ad9-4d30-8285-b217542c4273', effects: [says('derring_do', 'Derring-do', 'When you already have panache, you can roll twice and use the higher result on checks to which the circumstance bonus from stylish combatant applies (Tumble Through and any skill actions with the bravado trait).')] },
  // Reflexive Riposte, p. 167.
  { entry_id: 'e4074e88-9e38-4429-b4ff-4431a8c517fa', effects: [says('reflexive_riposte', 'Reflexive Riposte', "At the start of each of your turns when you regain your actions, you gain an additional reaction that can be used only to perform an Opportune Riposte.")] },
];
