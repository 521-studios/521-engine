// General and skill feats, levels 1 to 10 (Player Core pp. 252-265, fc82.39 and fc82.99; Player Core 2 pp. 226-235), and the legacy Assurance that legacy
// backgrounds give. Each was read in full; those that need nothing on the sheet are in review/no_rules.js.
// A passive bonus in some situation is a switch, off until play() turns it on. Rules that grow go to 20th level.
import { FORMULAS } from '../../alchemy.js';
import { BY_RANK, UNTRAINED_IMPROVISATION, WHEN_RANKED } from '../../modules.js';
import { COMMON_LANGUAGES, RECALL_KNOWLEDGE, SKILL_ATTRIBUTES, UNCOMMON_LANGUAGES } from '../../rules.js';

const rank = (n, value, level) => ({ target: `rank.${n}`, op: 'rank', value, ...(level ? { level } : {}) });
const circumstance = (target, value, situation) => ({ target, value, bonus_type: 'circumstance', situation });
// "+1 circumstance ... If you are a master in <skill>, this bonus increases to +2."
const byRank = (skill, by, situation, more = {}) => ({ target: `skills.${skill}`, compute: BY_RANK, args: { rank: `rank.skills.${skill}`, by, ...more }, bonus_type: 'circumstance', situation });
const says = (id, name, text) => ({ target: 'abilities.automatic', op: 'add', entry: { id, name, text } });
const ONE_TWO = [1, 1, 1, 2, 2];
const SAVES = ['fortitude', 'reflex', 'will'];
// "Choose a skill you're trained in": the pick has no number of its own on the sheet. "Each time, choose a different
// skill": one distinct group for both editions.
const assurance = (entry_id) => ({ entry_id, choices: [{ id: 'skill', level: 1, from: { list: 'skills' }, made: 'skill', when: { node: 'rank.skills.{pick}', min: 1 }, distinct: 'assurance', text: "Choose a skill you're trained in." }],
  not_encoded: ['Assurance: "You can forgo rolling a skill check for that skill to instead receive a result of 10 + your proficiency bonus (do not apply any other bonuses, penalties, or modifiers)." Not on the sheet'] });

export default [
  // Additional Lore, p. 252. "At 3rd, 7th, and 15th levels, you gain an additional skill increase you can apply only to the chosen Lore subcategory."
  // Taken later, it has the increases of the levels already passed at once (at 8th, rank 3). Print doesn't settle that; it's our reading.
  // Core Rulebook p. 258 (legacy) says the same.
  ...['63c799b2-0e41-44e5-b6e1-59fcb03c5e6f', '655cba39-ecaf-42c1-b7b0-28123b1d01d6'].map((entry_id) => ({ entry_id,
    choices: [{ id: 'lore', level: 1, new: 'skill', distinct: 'additional_lore', text: 'Choose a Lore skill subcategory.', effects: [rank('skills.{pick}', 1),
      // Noted as the class's own picks are, for War Mage Dedication at 2nd level.
      { target: 'skills.class_picks.{pick}', value: 1, tally: true, taken_by: 1 },
      ...[3, 7, 15].map((level) => ({ target: 'rank.skills.{pick}', op: 'increase', level }))] }] })),
  // Adopted Ancestry, p. 252.
  { entry_id: '8c341888-6206-455c-bd9e-bc1249e2388d',
    nodes: { 'ancestry.adopted': { list: true } }, // Cultural Adaptability's feat comes from it
    choices: [{ id: 'ancestry', level: 1, access: true,
      options: ['Dwarf', 'Elf', 'Gnome', 'Goblin', 'Halfling', 'Human', 'Leshy', 'Orc'].map((name) => ({ id: name.toLowerCase(), name })),
      text: "Choose a common ancestry or another ancestry to which you have access. You can select its ancestry feats, as long as they don't require any physiological feature that you lack, as determined by the GM.",
      effects: ['ancestry.feat_traits', 'ancestry.adopted'].map((target) => ({ target, op: 'add', entry: { id: '{pick}' } })) }],
    not_encoded: ["Adopted Ancestry: a feat that needs a physical feature you lack isn't checked; the GM decides"] },
  // Alchemical Crafting, p. 252.
  { entry_id: '29922731-ff7e-4c83-9d7d-b728b0930133',
    choices: [FORMULAS('formulas', 4, 'Four common 1st-level alchemical items.')] },
  // Ancestral Paragon, p. 252.
  { entry_id: '95d2b332-98a0-4c52-a2fb-1aca0cfbf2ba',
    choices: [{ id: 'ancestry-feat', level: 1, feat_kind: 'ancestry', text: 'You gain a 1st-level ancestry feat.',
      from: { type: 'feat', any_trait: { list: 'ancestry.feat_traits', empty: 'choose an ancestry first' }, level: { max: 1 } } }] },
  // Arcane Sense, p. 252: "1st-rank detect magic at will ... If you’re a master in Arcana, the spell is heightened to 3rd rank; if you’re legendary, it is heightened to 4th rank."
  { entry_id: '373aef72-ada1-4d49-9d9f-1f1b2b497e35', nodes: { 'innate.arcane_sense.rank': { base: 1 } },
    effects: [{ target: 'spells.innate', op: 'add', entry: { id: 'arcane_sense:detect_magic', name: 'detect magic', tradition: 'arcane', cantrip: true, rank: 'innate.arcane_sense.rank', aonid: 1485,
      ref: { game_id: 'fffe93b42ee63fd14eb6c0a2741c77b4', entry_id: 'f99ef092-b18b-4ff5-b1d4-81971060e436', version: '1.0' } } },
    { target: 'innate.arcane_sense.rank', compute: BY_RANK, args: { rank: 'rank.skills.arcana', by: [0, 0, 0, 2, 3] }, bonus_type: 'spell_rank' }] },
  // Armor Proficiency, p. 252. Print gives the next type you lack; the player names it, and a type out of turn is marked.
  { entry_id: '6897ee66-cc90-44b2-8c76-d52f971a898b',
    choices: [{ id: 'armor', level: 1, options: ['light', { id: 'medium', when: { node: 'rank.armor.light', min: 1 } }, { id: 'heavy', when: { node: 'rank.armor.medium', min: 1 } }],
      text: 'You become trained in light armor. If you already were trained in light armor, you gain training in medium armor. If you were trained in both, you become trained in heavy armor.',
      effects: [rank('armor.{pick}', 1), rank('armor.{pick}', 2, 13)] }] },
  // Assurance, p. 252, and Core Rulebook p. 258 (legacy, the same words).
  assurance('a0d9e06f-9aa6-48e8-8c1e-304503884162'), assurance('960d3d79-fe50-4a50-95d3-868039463efd'),
  // Automatic Knowledge, p. 252.
  { entry_id: 'a2f2226b-0d56-4959-94ec-8ed18fd7f15e',
    choices: [{ id: 'skill', level: 1, options: ['arcana', 'crafting', 'medicine', 'nature', 'occultism', 'religion', 'society'], made: 'skill', when: { node: 'rank.skills.{pick}', min: 2 }, distinct: 'automatic_knowledge',
      text: "Choose a skill you're an expert in that has the Recall Knowledge action and for which you have the Assurance feat." }],
    not_encoded: ["Automatic Knowledge: whether you have Assurance with the skill isn't checked"] },
  // Bargain Hunter, p. 252.
  { entry_id: 'de0cd3de-464d-4c37-9a7c-f84e7a3cbef8',
    not_encoded: ['Bargain Hunter: "if you select Bargain Hunter during character creation at 1st level, you start play with an additional 2 gp." No money on the sheet'] },
  // Breath Control, p. 253.
  { entry_id: 'ccda23f7-b34f-4cd6-a23e-1ae6f230ab0f',
    effects: SAVES.flatMap((s) => [{ target: `saves.${s}`, value: 1, bonus_type: 'circumstance', against: 'inhaled threats' },
      { target: `degrees.saves.${s}`, op: 'add', entry: { id: 'breath-control', from: 'success', to: 'critical_success', traits: ['inhaled'],
        text: 'If you roll a success on a saving throw against an inhaled threat, such as an inhaled poison, you get a critical success instead.' } }]),
    not_encoded: ['Breath Control: "You can hold your breath for 25 times as long as usual before suffocating." Not on the sheet'] },
  // Canny Acumen, p. 253.
  { entry_id: '10da3f21-13ff-4bb0-8342-e50a3711e5aa',
    choices: [{ id: 'proficiency', level: 1, text: 'Choose Fortitude saves, Reflex saves, Will saves, or Perception.',
      options: [...SAVES.map((s) => [s, `saves.${s}`]), ['perception', 'perception']].map(([id, n]) => ({ id, effects: [rank(n, 2), rank(n, 3, 17)] })) }] },
  // Courtly Graces, p. 254. "If you use the normal skills in those situations, you receive a +1 circumstance bonus to the check instead."
  { entry_id: '015a57c3-1648-40cf-9386-4c368cd03a5c',
    effects: [circumstance('skills.diplomacy', 1, 'to Make an Impression on a noble'), circumstance('skills.deception', 1, 'to Impersonate a noble')],
    not_encoded: ['Courtly Graces: "You can use Society to Make an Impression on a noble, as well as with Impersonate to pretend to be a type of noble or a specific individual noble." Not on the sheet'] },
  // Diehard, p. 254.
  { entry_id: '3885f116-af47-4f6b-b236-50ad6e8860f4',
    not_encoded: ['Diehard: "You die from the dying condition at dying 5, rather than dying 4." Not on the sheet'] },
  // Fleet, p. 256.
  { entry_id: '594b65bb-8031-4046-9e03-6a1fde6f7a57',
    effects: [{ target: 'speed', value: 5 }] },
  // Hefty Hauler, p. 256.
  { entry_id: '6d57f57a-4747-4149-ae71-234269a75aac',
    not_encoded: ['Hefty Hauler: "Increase your maximum and encumbered Bulk limits by 2." No Bulk limits on the sheet'] },
  // Incredible Initiative, p. 256.
  { entry_id: '033dfe57-3fb1-4523-bc84-506968a21521',
    effects: [circumstance('perception', 2, 'for initiative')],
    not_encoded: ["Incredible Initiative: its +2 also counts when you roll a skill for initiative, such as Stealth; it's shown on Perception only"] },
  // Intimidating Prowess, p. 257. "If your Strength modifier is +5 or higher and you are a master in Intimidation, this bonus increases to +2."
  { entry_id: 'a54116fc-768a-4722-a910-b47cf3d6f1c4',
    effects: [circumstance('skills.intimidation', 1, 'to Coerce or Demoralize a target you can physically menace'),
      byRank('intimidation', [0, 0, 0, 2, 2], 'to Coerce or Demoralize a target you can physically menace', { node: 'attributes.str', min: 5 })] },
  // Lie to Me.
  { entry_id: '496ae2b7-edac-4ebf-bcad-521c6caee02b',
    not_encoded: ['Lie to Me: "If you can engage in conversation with someone trying to Lie to you, use your Deception DC if it is higher than your Perception DC to determine whether they succeed." Not on the sheet'] },
  // Magical Crafting, p. 258.
  { entry_id: '24efa599-dd8e-4c8b-8fa4-abc6f5c4cc2c',
    not_encoded: ['Magical Crafting: "you gain formulas for four common magic items of 2nd level or lower." No formula book on the sheet'] },
  // Multilingual, p. 258.
  { entry_id: 'c31c2ef7-4ef7-40f5-8683-cf1382457bb6',
    nodes: { 'feat.{app}.languages': { base: 0 } },
    effects: [{ target: 'feats.multilingual', value: 1 }, { target: 'feat.{app}.languages', compute: BY_RANK, args: { rank: 'rank.skills.society', by: [2, 2, 2, 3, 4] } }],
    choices: [{ id: 'languages', level: 1, count: { node: 'feat.{app}.languages' }, distinct: true, from: { list: 'languages' }, options: [...COMMON_LANGUAGES, ...UNCOMMON_LANGUAGES], access: true,
      text: 'You learn two new languages, chosen from common languages, uncommon languages, and any others you have access to. You learn an additional language if you are or become a master in Society and again if you are or become legendary.',
      effects: [{ target: 'languages', op: 'add', entry: { id: '{pick}' } }] }] },
  // Natural Medicine, p. 258.
  { entry_id: 'd2db1e0a-78ed-4bd7-a6fb-2437a0077c84',
    effects: [circumstance('skills.nature', 2, "to Treat Wounds in the wilderness, at the GM's determination")] },
  // Nimble Crawl, p. 259. Its Speeds are inside the Crawl action.
  { entry_id: 'bd570e45-6758-4bab-85a1-85551f95f7a3',
    not_encoded: ["Nimble Crawl: if you're legendary in Acrobatics, you aren't off-guard while prone; the prone condition still lowers your AC"] },
  // Oddity Identification, p. 259.
  { entry_id: '64c5a043-0839-4b53-9d32-9af5af07ccc2',
    effects: [circumstance('skills.occultism', 2, 'to Identify Magic or Recall Knowledge about magic that twists minds, fights against fortune, or reveals secrets')] },
  // Pet, p. 259, is in familiar_ability/abilities.js.
  // Recognize Spell, p. 261. "**Critical Success** You ... gain a +1 circumstance bonus to your saving throw or your AC against it."
  { entry_id: '30fe5986-49a4-4e88-b764-5556a8449095',
    effects: ['ac', ...SAVES.map((s) => `saves.${s}`)].map((n) => circumstance(n, 1, 'against a spell you critically succeeded at recognizing')) },
  // Robust Recovery. "When you Treat a Disease or a Poison, or someone else uses one of these actions on you, increase the circumstance bonus granted on a success to +4": your own next save, when you're the patient.
  { entry_id: 'b866cefd-fa0c-40aa-93be-c7fa6b2ec680',
    effects: [circumstance('saves.fortitude', 4, 'against a disease or poison successfully treated on you')],
    not_encoded: ['Robust Recovery: "if the result of the patient’s saving throw is a success, the patient gets a critical success." Not on the sheet'] },
  // Seasoned, p. 262.
  { entry_id: 'b61bc4d7-07d3-46ae-be23-ff369f3c8ba9',
    effects: [byRank('crafting', ONE_TWO, 'to Craft food and drink')],
    not_encoded: ["Seasoned: the bonus is also +2 if you're a master in Cooking Lore or Alcohol Lore, and covers elixirs if you have Alchemical Crafting and potions if you have Magical Crafting"] },
  // Sign Language, p. 262.
  { entry_id: '1b9963fd-7954-4fb2-af58-7cfe217c7983',
    not_encoded: ["Sign Language: the sign languages of the languages you know aren't in the languages line"] },
  // Skill Training, p. 262. It can be taken after the class, so it isn't training from before it (skills.before_class).
  { entry_id: '52e2d466-eb46-4244-b763-bf1d6f3b2679',
    choices: [{ id: 'skill', level: 1, from: { list: 'skills' }, new: 'skill', distinct: 'skill_training', text: 'You become trained in the skill of your choice.', effects: [rank('skills.{pick}', 1)] }] },
  // Specialty Crafting, p. 262.
  { entry_id: '2d091102-d073-4ecf-b76a-9f6ea9bb8fa7',
    choices: [{ id: 'specialty', level: 1, text: "Select one of the specialties. If it's unclear whether the specialty applies, the GM decides.", options: [
      ['alchemy', 'alchemical items such as elixirs'],
      ['artistry', 'fine art, including jewelry'],
      ['blacksmithing', 'durable metal goods, including metal armor'],
      ['bookmaking', 'books and paper'],
      ['glassmaking', 'glass, including glassware and windows'],
      ['leatherworking', 'leather goods, including leather armor'],
      ['pottery', 'ceramic goods'],
      ['shipbuilding', 'ships and boats'],
      ['stonemasonry', 'stone goods and structures'],
      ['tailoring', 'clothing'],
      ['weaving', 'textiles, baskets, and rugs'],
      ['woodworking', 'wooden goods and structures'],
    ].map(([id, items]) => ({ id, effects: [byRank('crafting', ONE_TWO, `to Craft ${items}`)] })) }] },
  // Terrain Expertise, p. 263.
  { entry_id: '46960020-566e-4dab-892d-3d1d497442c2',
    choices: [{ id: 'terrain', level: 1, distinct: 'terrain_expertise', options: ['aquatic', 'arctic', 'desert', 'forest', 'mountain', 'plains', 'sky', 'swamp', 'underground']
      .map((id) => ({ id, effects: [circumstance('skills.survival', 1, `in ${id} terrain`)] })), text: 'Choose one type of terrain.' }] },
  // Terrain Stalker, p. 263.
  { entry_id: '84c914c1-11c9-448f-b0a2-a49188e14750',
    choices: [{ id: 'terrain', level: 1, distinct: 'terrain_stalker', options: ['rubble', 'snow', 'underbrush'], text: 'Select one type of difficult terrain.' }] },
  // Untrained Improvisation, p. 264. "This doesn't allow you to use the skill's trained actions."
  { entry_id: '396a828d-5038-41d9-80d6-a74f68aa9428',
    effects: Object.keys(SKILL_ATTRIBUTES).map((s) => ({ target: `skills.${s}`, compute: UNTRAINED_IMPROVISATION, args: { rank: `rank.skills.${s}` }, bonus_type: 'untrained' })) },
  // Virtuosic Performer, p. 264.
  { entry_id: '7aa057cf-d698-42a4-9c89-bfba9f0dcc85',
    choices: [{ id: 'specialty', level: 1, text: "Select one specialty. If it's unclear whether the specialty applies, the GM decides.",
      options: ['acting', 'comedy', 'dance', 'keyboards', 'oratory', 'percussion', 'singing', 'strings', 'winds'].map((id) => ({ id, effects: [byRank('performance', ONE_TWO, `for ${id}`)] })) }] },
  // Wary Disarmament, p. 265.
  { entry_id: 'ece54eda-2193-4244-8376-c1f7b5408b42',
    effects: ['ac', ...SAVES.map((s) => `saves.${s}`)].map((n) => circumstance(n, 2, 'against a device or trap you trigger while disarming it')) },
  // Weapon Proficiency, p. 265.
  { entry_id: '9aefc55a-0765-4999-9822-c418ddaaa50b',
    choices: [{ id: 'weapons', level: 1, options: [{ id: 'martial', effects: [rank('weapons.martial', 1), rank('weapons.martial', 2, 11)] }, { id: 'advanced_weapon', when: { node: 'rank.weapons.martial', min: 1 } }],
      text: 'You become trained in all martial weapons. If you were already trained in all martial weapons, you become trained in one advanced weapon of your choice.' }],
    not_encoded: ["Weapon Proficiency: one advanced weapon of your choice, trained and expert from 11th level, isn't read: its Strike still shows as untrained in advanced weapons"] },
  // Player Core 2, pp. 226-235 (fc82.114), compared with Archives of Nethys on 2027-01-01. Snare Crafting is in snares.js, and Forensic Acumen in investigator.js.
  // Acrobatic Performer, p. 226. "If you are trained in both".
  { entry_id: '7fc4ddad-6c71-4bcc-9455-3998ae9d6aa0',
    effects: [byRank('acrobatics', [0, 1, 1, 1, 1], 'to Perform', { node: 'rank.skills.performance', min: 1 })],
    not_encoded: ['Acrobatic Performer: "You can roll an Acrobatics check instead of a Performance check when using the Perform action." Not on the sheet'] },
  // Armored Stealth, p. 227. The armor's own line on Stealth reads the node (pf2e/armor.js).
  { entry_id: '2c75bdd8-722c-4f01-b922-6d03cc59b611',
    effects: [{ target: 'armor.quiet', compute: BY_RANK, args: { rank: 'rank.skills.stealth', by: [1, 1, 1, 2, 3] } }] },
  // Assured Identification, p. 227.
  { entry_id: '92097a32-3e71-40b1-af84-d719985431bb',
    not_encoded: ['Assured Identification: "When using Arcana, Nature, Occultism, or Religion checks to Identify Magic, if you roll a critical failure, you get a failure instead." Not on the sheet'] },
  // Exhort the Faithful, p. 230.
  { entry_id: '268d0fcc-afbf-4a64-9917-425360726a08',
    effects: [circumstance('skills.religion', 2, 'to Request something of or Coerce members of your own faith')],
    not_encoded: ['Exhort the Faithful: "When you Request something of or Coerce members of your own faith, you can attempt a Religion check instead of Diplomacy or Intimidation". The +2 is on Religion', "Exhort the Faithful: \"On a critically failed attempt to make a Request, the target's attitude toward you doesn't worsen.\" Not on the sheet"] },
  // Eye for Numbers, p. 230. The +1 is on both skills: you "can use Society instead of Deception for the check".
  { entry_id: '6f77c9ca-060d-450c-9ca4-e1c0ca51a51e',
    effects: [...['deception', 'society'].map((s) => circumstance(`skills.${s}`, 1, 'to Feint or Create a Diversion, the next time within 1 minute of counting what the target has')), circumstance('skills.society', 2, 'to Decipher Writing that is primarily numerical or mathematical')] },
  // Glean Contents, p. 231.
  { entry_id: 'ff6ee386-8b0f-4da9-a16c-a1f88facc243',
    effects: [circumstance('skills.society', 1, 'to Decipher Writing that is partially glimpsed, upside down, or reversed')] },
  // Keen Follower, p. 232.
  { entry_id: '40c5adce-5106-49a5-b641-68b29816aad2',
    effects: [[3, 'an expert'], [4, 'a master']].map(([value, one]) => circumstance('skills.*', value, `to Follow the Expert, when your ally is ${one}`)),
    not_encoded: ["Keen Follower: \"If the ally you are following has Quiet Allies or another skill feat that allows the group to roll a single skill check for an exploration activity and use the lowest modifier, they can instead use your modifier, even if it's not the lowest.\" Not on the sheet"] },
  // Leverage Connections, p. 232.
  { entry_id: '56f6a8c9-510e-44ff-8d1d-7728cf84de47',
    effects: [circumstance('skills.*', 2, "on the first skill check to act on your connection's favor, after a critical success")],
    not_encoded: ['Leverage Connections: once per week, "you can use Society to Request a favor or aid from those people as if they were friendly to you." Not on the sheet'] },
  // Pilgrim's Token, p. 232.
  { entry_id: '1e69787f-4b65-43a1-a4fc-f71ed33c295e',
    not_encoded: ["Pilgrim's Token: the wooden religious symbol isn't added to your gear", "Pilgrim's Token: \"when you tie an adversary's initiative roll, you go first.\" Not on the sheet"] },
  // Risky Surgery, p. 233.
  { entry_id: 'b4e4896d-f651-46f3-b6c8-2ec166df5ee8',
    effects: [circumstance('skills.medicine', 2, 'to Treat Wounds, with Risky Surgery')],
    not_encoded: ['Risky Surgery: "if you roll a success, you get a critical success instead." Not on the sheet'] },
  // Robust Health, p. 233.
  { entry_id: 'd702fcea-27d0-4fbd-a6f6-065951c4fdf8',
    not_encoded: ['Robust Health: "You gain a circumstance bonus to the number of Hit Points you regain equal to your level from a successful attempt to Treat your Wounds or use Battle Medicine on you." Not on the sheet', 'Robust Health: "After you or an ally use Battle Medicine on you, you become temporarily immune to that Battle Medicine for only 1 hour, instead of 1 day." Not on the sheet'] },
  // Slippery Prey, p. 234.
  { entry_id: '7d865424-96e9-440e-bed5-00fd78ed9544',
    not_encoded: ["Slippery Prey: \"When you attempt to Escape using Acrobatics or Athletics, you reduce the multiple attack penalty for repeated attempts to –4 and –8 if you're trained in the skill. The penalty becomes –3 and –6 if you're a master in the appropriate skill.\" Legendary, none. Not on the sheet"] },
  // Sow Rumor, p. 234.
  { entry_id: 'd4da7fe0-28e3-4fb9-ad82-b8dd6e911ebe',
    effects: [...[[1, 'success'], [2, 'critical success']].flatMap(([value, degree]) => ['deception', 'diplomacy', 'intimidation'].map((s) => circumstance(`skills.${s}`, value, `when you invoke your rumor, after a ${degree}`))),
      circumstance('skills.deception', -4, 'to Sow Rumors about the same subject in the same region, for 1 week after a critical failure')] },
  // Terrifying Resistance, p. 234.
  { entry_id: '420b9fc0-1f9b-4a94-95a3-652d28b37b3a',
    effects: SAVES.map((s) => circumstance(`saves.${s}`, 1, 'against the spells of a creature you Demoralized in the last 24 hours')) },
  // Thorough Search, p. 234.
  { entry_id: '0ef5241b-4ccf-4efd-b596-0ee2cc59ff4c',
    effects: [circumstance('perception', 2, 'to Seek, when Searching at half the usual pace')],
    not_encoded: ['Thorough Search: "if you succeed, you get a critical success instead." Not on the sheet'] },
  // Underground Network, p. 235.
  { entry_id: '68b8efd9-2df1-47d9-b0bd-bd6d309d9c09',
    effects: [circumstance('skills.*', 1, 'to Recall Knowledge about a subject you consulted your network on')],
    not_encoded: ["Underground Network: the bonus is +2 if you're using Underworld Lore"] },

  // Level 7 (fc82.99), Player Core. Bizarre Magic, p. 253; Foil Senses, Impeccable Crafting, p. 256.
  { entry_id: 'e87fec01-1c5d-4bf4-af2f-ffa0429c275d', effects: [says('bizarre_magic', "Bizarre Magic", "The DCs to Recognize Spells you cast and Identify Magic you use increase by 5.")] },
  { entry_id: 'b1ef05bb-4da7-400f-b4f0-64983176fc3a', effects: [says('foil_senses', "Foil Senses", "Whenever you use the Avoid Notice, Hide, or Sneak actions, you are always considered to be taking precautions against special senses (see the Detecting with Other Senses sidebar on page 433).")] },
  { entry_id: 'fd30fda7-4f53-4fd7-af80-831d0d637f21', effects: [says('impeccable_crafting', "Impeccable Crafting", "Whenever you roll a success at a Crafting check to make an item of the type you chose with Specialty Crafting, you get a critical success instead.")] },
  // Quick Climb, Quick Swim, p. 260: a Speed if you're legendary in Athletics.
  { entry_id: '2acb8a21-d153-4fe5-9950-911f66845485', effects: [{ target: 'speed.climb', compute: WHEN_RANKED, args: { node: 'speed', rank: 'rank.skills.athletics', min: 4, value: 'speed' }, includes: 'speed', bonus_type: 'speed' }, says('quick_climb', 'Quick Climb', "When Climbing, you move 5 more feet on a success and 10 more feet on a critical success, up to your Speed.")] },
  { entry_id: 'bd7e6678-d859-4868-8585-e69cecc016d1', effects: [{ target: 'speed.swim', compute: WHEN_RANKED, args: { node: 'speed', rank: 'rank.skills.athletics', min: 4, value: 'speed' }, includes: 'speed', bonus_type: 'speed' }, says('quick_swim', 'Quick Swim', "You Swim 5 feet farther on a success and 10 feet farther on a critical success, to a maximum of your Speed.")] },
  // Expeditious Search, p. 254; Slippery Secrets, p. 262.
  { entry_id: '2832108f-3def-4a06-b54f-1589490a6b26', effects: [says('expeditious_search', "Expeditious Search", "When Searching, you take half as long as usual to Search a given area. This means that while exploring, you double the Speed you can move while ensuring you’ve Searched an area before walking into it (up to half your Speed). If you’re legendary in Perception, you instead Search areas four times as quickly.")] },
  { entry_id: '6ee7323b-b67c-4706-a282-14d314184655', effects: [says('slippery_secrets', "Slippery Secrets", "When a spell or magical effect tries to read your mind, detect whether you are lying, or reveal your identity, you can attempt a Deception check against the spell or effect’s DC. If you succeed, the effect reveals nothing.")] },
  // Player Core 2. Aerobatics Mastery, p. 226; Biographical Eye, p. 227.
  { entry_id: '9fe27d43-9976-4ab8-8faa-068ab660a127', effects: [circumstance('skills.acrobatics', 2, 'to Maneuver in Flight'), says('aerobatics_mastery', 'Aerobatics Mastery', "You can combine two maneuvers into a single action, such as reversing direction while making a steep ascent or descent or hovering in gale-force winds. The DC of the Acrobatics check is equal to the DC of the most difficult maneuver + 5. If you're legendary in Acrobatics, you can combine three such maneuvers into a single action; the DC of the Acrobatics check is equal to the DC of the most difficult maneuver + 10. Regardless of the combination, these maneuvers rarely allow you to move farther than your fly Speed.")] },
  { entry_id: 'f1a7339d-07e2-4da3-999f-3817be5271b4', effects: [circumstance('skills.society', 1, 'for Biographical Eye, if you engaged the person in conversation')] },
  // Consult the Spirits, p. 228: any of the three, whichever one you're a master in.
  { entry_id: '6138a491-26ed-4e6c-8e91-2cdcc7b31ca9', choices: [{ id: 'skill', level: 1, options: ['nature', 'occultism', 'religion'], text: 'Choose Nature, Occultism, or Religion when you select this feat.' }] },
  // Environmental Guide, p. 230; Numb to Death, p. 232.
  { entry_id: '78201aab-6249-490a-8bfc-a1c1583aa7db', effects: [says('environmental_guide', "Environmental Guide", "After an hour in an environment , you and up to five allies can treat the natural temperature effects of an environment as one step less severe (treat extreme cold as severe cold or extreme heat as severe heat, for instance). This reduction in severity is cumulative with any equipment (such as cold-weather gear) or spells (such as environmental endurance). If you're legendary in Survival, you may protect yourself and up to five allies, and you treat temperature effects as two steps less severe.")] },
  { entry_id: '5fde57da-6811-4e6a-90cc-6515fb7b6647', effects: [says('numb_to_death', "Numb to Death", "The first time each day that you regain Hit Points while you are dying, you gain a circumstance bonus to the number of Hit Points you regain equal to your level, and you neither gain the wounded condition nor increase the value of this condition.")] },
  // Supertaster, p. 234; Tumbling Theft, p. 235.
  { entry_id: 'd84012f2-db96-49c1-b9ff-8bba1a89b8d7', effects: [circumstance('perception', 2, 'to identify something you lick or taste'), ...RECALL_KNOWLEDGE.map(({ target, ...more }) => ({ ...circumstance(target, 2, 'to Recall Knowledge to identify something you lick or taste'), ...more })),
    says('supertaster', 'Supertaster', "When eating food or drinking a beverage, you automatically attempt to identify the ingredients, which might alert you to the presence of alterations or additives, such as poisons. The GM rolls a secret Perception check against a DC determined by the poison's level; if the food or drink is poisoned, on a success, you learn that the food or drink was poisoned, but not the specific poison used. If you successfully detect that the food or drink was poisoned, you can spit out the food or drink in time to not be exposed to that instance of the poison (unless you resume eating or drinking the poisoned food or beverage).")] },
  { entry_id: 'f0b315de-457e-4178-a957-79575b1fc6a3', effects: [circumstance('skills.thievery', 1, 'to Steal with Tumbling Theft')] },
];
