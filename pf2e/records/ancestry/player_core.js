import { ANCESTRY_RULES } from '../../ancestries.js';

// The named features of the Dwarf, Halfling and Leshy (Player Core pp. 43, 59, 67, fc82.40) and the Catfolk, Kholo, Lizardfolk, Ratfolk, Tengu and Tripkee (Player Core 2 pp. 9-37, fc82.114);
// everything else about these ancestries comes from print. Each is on the sheet with its printed text. The free clan dagger is the
// player's to equip, so it takes runes and can be lost as any weapon can.
const printed = (id, name) => ({ target: 'abilities.automatic', op: 'add', entry: { id, name, printed: true } });

export default [
  { entry_id: '6055c3be-dfba-4c48-89eb-bb164c819ff1', effects: [printed('clan_dagger', 'Clan Dagger')] },
  // Whisper Elf's switch, by the same label.
  { entry_id: 'eba37b80-2328-4b99-b3c2-c2baf19e2c8e',
    effects: [printed('keen_eyes', 'Keen Eyes'), { target: 'perception', value: 2, bonus_type: 'circumstance', situation: 'to Seek hidden or undetected creatures within 30 feet' }] },
  { entry_id: '13f4435f-3aa6-4bab-af49-bf14ba286da8', effects: [printed('plant_nourishment', 'Plant Nourishment')] },
  { entry_id: '04e26cdb-f779-40a1-9432-040379591a0e', effects: [printed('land_on_your_feet', 'Land on Your Feet')] },
  // Bite; Crunch's jaws take its place.
  { entry_id: ANCESTRY_RULES.KHOLO, nodes: { 'ancestry.jaws': { base: 1 } }, grants: [{ id: 'jaws', ref: { id: 'pf2e:ancestry-attack:kholo_jaws' }, shown_while: 'ancestry.jaws' }] },
  // Aquatic Adaptation, and Claws; Iruxi Armaments' claws take their place.
  { entry_id: ANCESTRY_RULES.LIZARDFOLK, nodes: { 'ancestry.claws': { base: 1 } }, grants: [{ id: 'claw', ref: { id: 'pf2e:ancestry-attack:lizardfolk_claw' }, shown_while: 'ancestry.claws' },
    { id: 'breath-control', level: 1, feat_kind: 'bonus', ref: { name: 'Breath Control', entry_id: 'ccda23f7-b34f-4cd6-a23e-1ae6f230ab0f', game_id: 'eafa1cd3871bb04e69f3cbc121db0972', version: '1.0', book: 'Player Core', page: 253 } }] },
  // Sharp Teeth; Vicious Incisors' jaws take their place.
  { entry_id: ANCESTRY_RULES.RATFOLK, nodes: { 'ancestry.jaws': { base: 1 } }, grants: [{ id: 'jaws', ref: { id: 'pf2e:ancestry-attack:ratfolk_jaws' }, shown_while: 'ancestry.jaws' }] },
  // Natural Climber.
  { entry_id: '026a82cc-952a-498f-92af-283d6ae9eac4', effects: [ANCESTRY_RULES.circumstance('skills.athletics', 2, { situation: 'to Climb' })] },
  // Sharp Beak. Dogtooth Tengu's own beak takes its place (heritage/player_core_2.js).
  { entry_id: '8785b52e-c79f-450e-b0ba-d282847ddf65', nodes: { 'ancestry.beak': { base: 1 } }, grants: [{ id: 'beak', ref: { id: 'pf2e:ancestry-attack:beak' }, shown_while: 'ancestry.beak' }] },
];
