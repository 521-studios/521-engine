// Witch feats, levels 1 to 4 (Player Core pp. 186-187, Howl of the Wild p. 63, fc82.58). Each was read in full; those that need
// nothing on the sheet are in review/no_rules.js, and Cantrip Expansion and Enhanced Familiar are in feat/wizard.js.

// spellId's (pf2e/records.js), which can't be imported here: it imports this file.
const spellId = (name) => `spell_${name.toLowerCase().replaceAll(' ', '_')}`;
// As class_feature/witch.js's hexes.
const hex = (id, name, aonid) => ({ target: 'spells.focus', op: 'add', entry: { id: `witch:${id}`, name, aonid, class: 'witch', block: 'Witch Hexes' } });
// "Your familiar learns the associated spell", whatever its tradition, as the patron's (pf2e/records.js, patronRules).
const spell = (name, aonid) => ({ target: 'spellcasting.witch.learned', op: 'add', entry: { id: spellId(name), name, level: 1, aonid } });
const lesson = (id, name, ...effects) => ({ id, name: `Lesson of ${name}`, effects });
const ELEMENTS = [['Breathe Fire', 1457], ['Gust of Wind', 1550], ['Hydraulic Push', 1561], ['Pummeling Rubble', 1642]];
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
      ] },
      // The Lesson of the Elements' "your choice of": none for another lesson.
      { id: 'element-spell', level: 1, count: { node: ELEMENT }, options: ELEMENTS.map(([name, aonid]) => ({ id: spellId(name), name, effects: [spell(name, aonid)] })) },
    ],
    // The one basic lesson in no core book. An option can't ask for access, so it's a line.
    not_encoded: ['Basic Lesson: the uncommon Lesson of Calamity (Pathfinder #169: Kindled Magic p. 75), "You gain the stumbling curse hex, and your familiar learns ill omen", isn\'t one of the options'] },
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
];
