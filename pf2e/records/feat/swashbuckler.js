// Swashbuckler feats, levels 1 to 4 (Player Core 2 pp. 163-166). Each was read in full; those that change nothing on the sheet are in review/no_rules.js.
import { HALF } from '../../modules.js';
import { PANACHE } from '../../swashbuckler.js';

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
];
