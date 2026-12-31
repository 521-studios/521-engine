// Witch feats, levels 1 to 4 (Player Core pp. 186-187, Howl of the Wild p. 63, fc82.58). Each was read in full; those that need
// nothing on the sheet are in review/no_rules.js, and Cantrip Expansion and Enhanced Familiar are in feat/wizard.js.
import { FAMILIAR_FORMS, SPECIFIC_FEWER } from '../../rules.js';

// spellId's (pf2e/records.js), which can't be imported here: it imports this file.
const spellId = (name) => `spell_${name.toLowerCase().replaceAll(' ', '_')}`;
// As class_feature/witch.js's hexes.
const hex = (id, name, aonid) => ({ target: 'spells.focus', op: 'add', entry: { id: `witch:${id}`, name, aonid, class: 'witch', block: 'Witch Hexes' } });
// "Your familiar learns the associated spell", whatever its tradition, as the patron's (pf2e/records.js, patronRules).
const spell = (name, aonid) => ({ target: 'spellcasting.witch.learned', op: 'add', entry: { id: spellId(name), name, level: 1, aonid } });
const lesson = (id, name, ...effects) => ({ id, name: `Lesson of ${name}`, effects });
// Uncommon, in no core book (Pathfinder #169: Kindled Magic p. 75): the GM's to allow. illOmen: ill omen in the feat's own edition.
const calamity = (illOmen) => ({ ...lesson('calamity', 'Calamity', hex('stumbling_curse', 'stumbling curse', 854), spell('Ill Omen', illOmen)), access: ['uncommon'] });
const ELEMENTS = [['Breathe Fire', 1457], ['Gust of Wind', 1550], ['Hydraulic Push', 1561], ['Pummeling Rubble', 1642]];
// The Advanced Player's Guide's own four (p. 100).
const OLDER_ELEMENTS = [['Burning Hands', 30], ['Air Bubble', 5], ['Hydraulic Push', 154], ['Pummeling Rubble', 708]];
const ELEMENT = 'feat.{app}.element';
const ARMAMENTS = [['eldritch_nails', 'Eldritch Nails'], ['iron_teeth', 'Iron Teeth'], ['living_hair', 'Living Hair']];

export default [
  // Cackle, p. 186.
  { entry_id: 'f92da7d3-10e0-4098-9db3-0eb8c4764605', effects: [hex('cackle', 'cackle', 1875)] },
  // Basic Lesson, p. 186, with the basic lessons of p. 185, which no published record has.
  { entry_id: '54df3297-baec-487b-81ad-4635c681f184',
    nodes: { [ELEMENT]: { base: 0 } },
    choices: [
      { id: 'lesson', level: 1, options: [
        lesson('dreams', 'Dreams', hex('veil_of_dreams', 'veil of dreams', 1886), spell('Sleep', 1675)),
        lesson('elements', 'the Elements', hex('elemental_betrayal', 'elemental betrayal', 1878), { target: ELEMENT, value: 1 }),
        lesson('life', 'Life', hex('life_boost', 'life boost', 1879), spell('Spirit Link', 1686)),
        lesson('protection', 'Protection', hex('blood_ward', 'blood ward', 1874), spell('Mystic Armor', 1611)),
        lesson('vengeance', 'Vengeance', hex('needle_of_vengeance', 'needle of vengeance', 1881), spell('Phantom Pain', 1632)),
        calamity(1566),
      ] },
      // The Lesson of the Elements' "your choice of": none for another lesson.
      { id: 'element-spell', level: 1, count: { node: ELEMENT }, options: ELEMENTS.map(([name, aonid]) => ({ id: spellId(name), name, effects: [spell(name, aonid)] })) },
    ],
  },
  // Cauldron, p. 186.
  { entry_id: '1b1ed7ca-59eb-4ee0-9660-86588a1083d7', not_encoded: [
    'Cauldron: "You can use the Craft activity to create oils and potions. You immediately gain the formulas for four common 1st-level oils or potions. At 4th level and every 2 levels beyond that, you gain the formula for a common oil or potion of that level or lower". Formulas aren\'t on the sheet',
    'Cauldron: "During your daily preparations, you can create one temporary oil or potion using a formula you know." Two with master proficiency in spell DC, three with legendary. Not on the sheet'] },
  // Witch's Armaments, p. 186: "more than once, gaining a different unarmed attack each time".
  { entry_id: '463925ed-a4be-42c0-a50b-893e8768d01b',
    nodes: Object.fromEntries(ARMAMENTS.map(([id]) => [`feat.{app}.${id}`, { base: 0 }])),
    choices: [{ id: 'armament', level: 1, distinct: 'witchs-armaments', options: ARMAMENTS.map(([id, name]) => ({ id, name, effects: [{ target: `feat.{app}.${id}`, value: 1 }] })) }],
    grants: ARMAMENTS.map(([id]) => ({ id: id.replace('_', '-'), level: 1, shown_while: `feat.{app}.${id}`, ref: { id: `pf2e:witchs-armament:${id}` } })) },
  // Familiar's Language, p. 187.
  { entry_id: '487ac094-6809-4609-8bb5-6ce3861c95d0', not_encoded: ['Familiar\'s Language: "You can ask questions of, receive answers from, and use the Diplomacy skill with creatures of the same family of animals as your familiar." Not on the sheet'] },
  // Rites of Convocation, p. 187.
  { entry_id: '36457633-b75d-4c63-a88e-39801e1eaf2e', not_encoded: ['Rites of Convocation: "Choose one summon spell (such as summon animal, summon construct, and so forth) that appears on the spell list of your spellcasting tradition." The spell, and the prepared spell you replace with it, aren\'t on the sheet'] },
  // The Advanced Player's Guide's versions, pp. 100-102 (fc82.59), with the older spells they name. Basic Lesson, its lessons p. 100.
  { entry_id: '4981fbfe-a028-4e18-9912-c00283f59deb',
    nodes: { [ELEMENT]: { base: 0 } },
    choices: [
      { id: 'lesson', level: 1, options: [
        lesson('dreams', 'Dreams', hex('veil_of_dreams', 'veil of dreams', 808), spell('Sleep', 288)),
        lesson('elements', 'the Elements', hex('elemental_betrayal', 'elemental betrayal', 797), { target: ELEMENT, value: 1 }),
        lesson('life', 'Life', hex('life_boost', 'life boost', 799), spell('Spirit Link', 302)),
        lesson('protection', 'Protection', hex('blood_ward', 'blood ward', 791), spell('Mage Armor', 176)),
        lesson('vengeance', 'Vengeance', hex('needle_of_vengeance', 'needle of vengeance', 801), spell('Phantom Pain', 220)),
        calamity(696),
      ] },
      { id: 'element-spell', level: 1, count: { node: ELEMENT }, options: OLDER_ELEMENTS.map(([name, aonid]) => ({ id: spellId(name), name, effects: [spell(name, aonid)] })) },
    ] },
  { entry_id: '9ae96c00-568a-46fd-8a85-2ed926b2acb5', effects: [hex('cackle', 'cackle', 792)] },
  { entry_id: 'a0b0761d-54f3-4ff0-9a7e-2a3602b2f82e', not_encoded: [
    'Cauldron: "You can use the Craft activity to create oils and potions. You immediately gain the formulas for four common 1st-level oils or potions. At 4th level and every 2 levels beyond that, you gain the formula for a common oil or potion of that level or lower". Formulas aren\'t on the sheet',
    'Cauldron: "When you Craft a batch of oils or potions, you can make up to six in a batch instead of the usual four per batch." Not on the sheet'] },
  // Wortwitch, p. 101: the familiar every Witch has becomes a leshy (feat/druid.js, leshy), so it grants no second one.
  { entry_id: '8cc84ee6-5d2a-437f-8c99-02dead2fe274', nodes: FAMILIAR_FORMS, effects: [{ target: 'familiar.forms', value: 1 }],
    choices: [{ id: 'body', level: 1, from: { type: 'familiar_ability', names: ['Plant', 'Fungus'] }, text: 'Your patron grants you a leshy familiar: a Tiny plant (or fungus for a fungus leshy). It replaces the familiar you had.' }],
    not_encoded: ['Wortwitch: "you gain the ability to see through leaves, vines, and other foliage. You don\'t take circumstance penalties to ranged spell attacks or Perception checks caused by foliage, and your targeted attacks don\'t require a flat check to succeed against a target concealed only by such vegetation." Not on the sheet'] },
  // Living Hair and Eldritch Nails, p. 102: the attacks Witch's Armaments has since gathered.
  { entry_id: '5d43b4e3-47df-4657-8c17-1853c9807986', grants: [{ id: 'living-hair', level: 1, ref: { id: 'pf2e:witchs-armament:living_hair' } }] },
  { entry_id: '3a6466d1-7671-4c8b-a155-4dcc82e48aaa', grants: [{ id: 'eldritch-nails', level: 1, ref: { id: 'pf2e:witchs-armament:eldritch_nails' } }], not_encoded: [
    'Eldritch Nails: "You can deliver hexes through your nails." The nails Strike as part of casting a hex isn\'t on the sheet',
    'Eldritch Nails: "You can etch your nails with runes with the same cost and restrictions as for etching runes onto *handwraps of mighty blows*". Not on the sheet'] },
  { entry_id: 'ec7edf30-85f6-41d0-8c53-78654fbe86ee', not_encoded: ['Familiar\'s Language: "You can ask questions of, receive answers from, and use the Diplomacy skill with creatures of the same family of animals as your familiar." Not on the sheet'] },
  // Improved Familiar (Witch), p. 102: "two lower than normal", which each specific familiar reads.
  { entry_id: '5e76425b-c1a0-41fe-927c-723b3d1cbbef', nodes: SPECIFIC_FEWER, effects: [{ target: 'familiar.specific_fewer', value: 1 }] },
  { entry_id: '83fac9d1-c21f-49c9-99e3-83365a8fa32f', not_encoded: ['Rites of Convocation: "Choose one *summon* spell (such as *summon animal*, *summon construct*, and so forth) that appears on the spell list of your spellcasting tradition." The spell, and the prepared spell you replace with it, aren\'t on the sheet'] },
];
