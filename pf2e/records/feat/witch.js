// Witch feats, levels 1 to 10 (Player Core pp. 186-189, Howl of the Wild p. 63, fc82.58 and fc82.99). Each was read in full; those that need
// nothing on the sheet are in review/no_rules.js, and Cantrip Expansion and Enhanced Familiar are in feat/wizard.js.
import { FAMILIAR_ABILITIES, FAMILIAR_FORMS, SPECIFIC_FEWER } from '../../rules.js';

// spellId's (pf2e/records.js), which can't be imported here: it imports this file.
const spellId = (name) => `spell_${name.toLowerCase().replaceAll(' ', '_')}`;
const says = (id, name, text) => ({ target: 'abilities.automatic', op: 'add', entry: { id, name, text } });
// As class_feature/witch.js's hexes.
const hex = (id, name, aonid) => ({ target: 'spells.focus', op: 'add', entry: { id: `witch:${id}`, name, aonid, class: 'witch', block: 'Witch Hexes' } });
// "Your familiar learns the associated spell", whatever its tradition, as the patron's (pf2e/records.js, patronRules).
const spell = (name, aonid, level = 1) => ({ target: 'spellcasting.witch.learned', op: 'add', entry: { id: spellId(name), name, level, aonid } });
const lesson = (id, name, ...effects) => ({ id, name: `Lesson of ${name}`, effects });
// Uncommon, in no core book (Pathfinder #169: Kindled Magic p. 75): the GM's to allow. illOmen: ill omen in the feat's own edition.
const calamity = (illOmen) => ({ ...lesson('calamity', 'Calamity', hex('stumbling_curse', 'stumbling curse', 854), spell('Ill Omen', illOmen)), access: ['uncommon'] });
const ELEMENTS = [['Breathe Fire', 1457], ['Gust of Wind', 1550], ['Hydraulic Push', 1561], ['Pummeling Rubble', 1642]];
// The Advanced Player's Guide's own four (p. 100).
const OLDER_ELEMENTS = [['Burning Hands', 30], ['Air Bubble', 5], ['Hydraulic Push', 154], ['Pummeling Rubble', 708]];
const ELEMENT = 'feat.{app}.element';
// The lessons of Player Core p. 185 and, for the greater and major, of later books. No published record has a lesson, so the hexes and spells are from each spell's own "lesson of"
// line, and the tiers from Archives of Nethys' lesson pages. A lesson is taken once, whichever feat it's from.
const BASIC = [
  lesson('dreams', 'Dreams', hex('veil_of_dreams', 'veil of dreams', 1886), spell('Sleep', 1675)),
  lesson('elements', 'the Elements', hex('elemental_betrayal', 'elemental betrayal', 1878), { target: ELEMENT, value: 1 }),
  lesson('life', 'Life', hex('life_boost', 'life boost', 1879), spell('Spirit Link', 1686)),
  lesson('protection', 'Protection', hex('blood_ward', 'blood ward', 1874), spell('Mystic Armor', 1611)),
  lesson('vengeance', 'Vengeance', hex('needle_of_vengeance', 'needle of vengeance', 1881), spell('Phantom Pain', 1632)),
  calamity(1566),
];
const GREATER = [
  lesson('mischief', 'Mischief', hex('deceivers_cloak', "deceiver's cloak", 1877), spell('Mad Monkeys', 1590, 3)),
  lesson('shadow', 'Shadow', hex('malicious_shadow', 'malicious shadow', 1880), spell('Chilling Darkness', 1464, 3)),
  lesson('snow', 'Snow', hex('personal_blizzard', 'personal blizzard', 1883), spell('Wall of Wind', 1753, 3)),
  // Howl of the Wild p. 62, Rival Academies p. 45, Dark Archive (Remastered) p. 159.
  lesson('decay', 'Decay', hex('mycological_malady', 'mycological malady', 1942), spell('Insect Form', 1575, 3)),
  lesson('flock', 'the Flock', hex('sheltering_wings', 'sheltering wings', 1943), spell('Levitate', 1584, 3)),
  lesson('shark', 'the Shark', hex('blood_in_the_water', 'blood in the water', 1941), spell('Feet to Fins', 1525, 3)),
  lesson('memory', 'Memory', hex('unravel_knowledge', 'unravel knowledge', 2301), spell('Hypercognition', 1563, 3)),
  lesson('vows', 'Vows', hex('censure_falsehoods', 'censure falsehoods', 2302), spell('Ring of Truth', 1656, 3)),
  lesson('favors', 'Favors', hex('return_the_favor', 'return the favor', 2598), spell('Mind of Menace', 949, 3)),
];
const MAJOR = [
  lesson('death', 'Death', hex('curse_of_death', 'curse of death', 1876), spell('Raise Dead', 1645, 6)),
  lesson('renewal', 'Renewal', hex('restorative_moment', 'restorative moment', 1885), spell('Field of Life', 1526, 6)),
  lesson('bargains', 'Bargains', hex('over_the_coals', 'over the coals', 2599), spell('Subconscious Suggestion', 1692, 5)),
  // Rare, with no remastered version (Legends p. 32): the GM's to allow.
  { ...lesson('frozen_queen', 'the Frozen Queen', hex('glacial_heart', 'glacial heart', 811), spell('Wall of Ice', 1750, 5)), access: ['rare'] },
];
const lessons = (entry_id, ...tiers) => ({ entry_id,
  nodes: { [ELEMENT]: { base: 0 } },
  choices: [
    { id: 'lesson', level: 1, distinct: 'witch-lesson', options: tiers.flat() },
    // The Lesson of the Elements' "your choice of": none for another lesson.
    { id: 'element-spell', level: 1, count: { node: ELEMENT }, options: ELEMENTS.map(([name, aonid]) => ({ id: spellId(name), name, effects: [spell(name, aonid)] })) },
  ] });
// An activity the familiar gains, on its own sheet.
const familiarDoes = (id, name, text) => ({ target: 'familiar.fixed', op: 'add', entry: { id, name, text } });
const ARMAMENTS = [['eldritch_nails', 'Eldritch Nails'], ['iron_teeth', 'Iron Teeth'], ['living_hair', 'Living Hair']];

export default [
  // Cackle, p. 186.
  { entry_id: 'f92da7d3-10e0-4098-9db3-0eb8c4764605', effects: [hex('cackle', 'cackle', 1875)] },
  // Basic Lesson, p. 186.
  lessons('54df3297-baec-487b-81ad-4635c681f184', BASIC),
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
  // Levels 6 to 10 (fc82.99). Ceremonial Knife, p. 188.
  { entry_id: '7b1f19ac-869a-4b50-b026-01e50ef485bb', effects: [says('ceremonial_knife', 'Ceremonial Knife', "During your daily preparations, you and your familiar can perform a short ritual over a weapon in the knife group—typically a dagger. This causes the knife to function as a magic wand, containing any one 1st-rank spell your familiar knows. You, and only you, can Activate the knife to Cast the Spell within it, as normal for a wand. You can attempt to overcharge the knife, and this can break or destroy the knife as normal. You can have only one ceremonial knife at a time. At 8th level, and every 2 levels thereafter, the maximum rank of spell your ceremonial knife can hold increases by 1.")] },
  // Greater Lesson, p. 188: "a greater or basic lesson"; Major Lesson, p. 189: "a major, greater, or basic lesson".
  lessons('9576de6b-6dc2-438d-9784-54eac9b0e26e', GREATER, BASIC),
  lessons('740fcfb3-5cc7-496e-b664-6c2903ccf831', MAJOR, GREATER, BASIC),
  // Incredible Familiar, p. 188: "a base of six ... instead of four", which Enhanced Familiar, its prerequisite, makes of two.
  { entry_id: 'c203a8f4-7f55-47ee-9426-8baf7eb05077', nodes: FAMILIAR_ABILITIES, effects: [{ target: 'familiar.abilities', value: 2 }] },
  // Murksight, p. 189.
  { entry_id: '9786d1f0-1927-40c5-8d0f-21eb94924b47', effects: [says('murksight', 'Murksight', "Your vision pierces through non-magical fog, mist, rain, and snow. You don’t take circumstance penalties to ranged attacks or Perception checks caused by non-magical precipitation, and your targeted attacks don’t require a flat check to succeed against a target concealed only by such effects.")] },
  // Spirit Familiar and Stitched Familiar, p. 189.
  { entry_id: '0a7b28a3-7971-43e2-a4a4-4f8243bcec37', effects: [familiarDoes('shed_spirit', 'Shed Spirit [two-actions] (spirit)', "Frequency once per 10 minutes. Effect Your familiar’s spirit exits its body, leaving its empty shell behind, before flying at an enemy within 20 feet and dealing 6d6 spirit damage, with a basic Will save against your spell DC. If the familiar dealt damage, it then flies to an ally within 30 feet of the enemy, restoring Hit Points equal to half the damage dealt. Your familiar then re-forms in its original square. At 9th level, and every 2 levels thereafter, the attack deals an additional 2d6 damage.")] },
  { entry_id: '1db0aae9-1f71-4db3-b539-565e2089b062', effects: [familiarDoes('stitching_strike', 'Stitching Strike [two-actions]', "Frequency once per 10 minutes. Effect Your familiar unravels into magical fibers that encompass an enemy within 30 feet and deal 6d6 slashing damage, with a basic Reflex save against your spell DC. On a failure, the target is also immobilized for 1 round or until it Escapes against your spell DC. Your familiar then re-forms in its original square. At 9th level, and every 2 levels thereafter, the attack deals an additional 2d6 damage.")] },
  // Double, Double and Witch's Communion, p. 189.
  { entry_id: '207f2575-0ad9-4c09-af48-8a4a45cb2c67', effects: [says('double_double', 'Double, Double', "For each temporary oil or potion you brew during your daily preparations, you brew two copies of it. This allows you to brew two temporary oils or potions each day, four if you have master proficiency in spell DC, or six if you have legendary proficiency.")] },
  { entry_id: 'de0725b0-1070-450c-abc5-014fd90d88b6', effects: [says('witchs_communion', "Witch's Communion", "You can keep watch over multiple charges. Each day during your preparations, you can designate a number of charges equal to your Intelligence modifier instead of just one.")] },
  // The Advanced Player's Guide's versions, pp. 100-102 (fc82.59), with the older spells they name. Basic Lesson, its lessons p. 100.
  { entry_id: '4981fbfe-a028-4e18-9912-c00283f59deb',
    nodes: { [ELEMENT]: { base: 0 } },
    choices: [
      { id: 'lesson', level: 1, distinct: 'witch-lesson', options: [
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
