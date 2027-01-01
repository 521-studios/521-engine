// Druid feats, levels 1 to 10 (Player Core pp. 127-133, fc82.61, fc82.99), and the older versions of them. Each was read in full; those that need nothing on the sheet are in review/no_rules.js, and Enhanced Familiar is in
// feat/wizard.js.
import { BY_RANK, HALF_LEVEL_MIN_1 } from '../../modules.js';
import { FAMILIAR } from '../../rules.js';

const SAVES = ['fortitude', 'reflex', 'will'];
const focus = (name, aonid) => ({ target: 'spells.focus', op: 'add', entry: { id: `druid:${name.replaceAll(' ', '_')}`, name, aonid, class: 'druid', block: 'Druid Order Spells' } });
const form = (entry_id, feat, name, aonid) => ({ entry_id, effects: [focus(name, aonid)], not_encoded: [`${feat}: a form's numbers show only while the spell is active (an active effect)`] });
const line = (entry_id, ...not_encoded) => ({ entry_id, not_encoded });
const resists = (entry_id, type, bonus_type, against) => ({ entry_id,
  effects: [{ target: `resistances.${type}`, compute: HALF_LEVEL_MIN_1, bonus_type: 'resistance' }, ...SAVES.map((s) => ({ target: `saves.${s}`, value: 1, bonus_type, against }))] });

// [id, name, its initial order spell, the spell's AoN id, remastered where there is one]
const ORDERS = [['animal', 'Animal', 'heal animal', 1855], ['cultivation', 'Cultivation', 'cornucopia', 1856], ['flame', 'Flame', 'wildfire', 1308], ['leaf', 'Leaf', 'cornucopia', 1856],
  ['spore', 'Spore', 'mushroom patch', 2442], ['stone', 'Stone', 'crushing ground', 1306], ['storm', 'Storm', 'tempest surge', 1860], ['untamed', 'Untamed', 'untamed shift', 1862], ['wave', 'Wave', 'rising surf', 1310]];
// The older orders' (Core Rulebook pp. 131-132): [spell, AoN id], where print's isn't the one above.
const OLDER_SPELLS = { animal: ['heal animal', 474], leaf: ['goodberry', 473], storm: ['tempest surge', 479], untamed: ['wild morph', 480] };
const each = (node) => Object.fromEntries(ORDERS.map(([id]) => [`druid.${node}.${id}`, { base: 0 }]));
const member = (id, name) => ({ target: 'druid.orders', op: 'add', entry: { id, name } });

// Leshy Familiar, p. 127, and Core Rulebook p. 133 ("a Tiny plant (or fungus for a fungus leshy)"): the ability it always has.
const leshy = (entry_id, text) => ({ entry_id, grants: [{ id: 'familiar', level: 1, ref: FAMILIAR }],
  choices: [{ id: 'body', level: 1, from: { type: 'familiar_ability', names: ['Plant', 'Fungus'] }, text }] });

// The feat's text is on the companion's sheet too (pf2e/companion.js).
const SAYS = { effects: [], says: true };
const specialized = (entry_id, more) => ({ entry_id, grants: [{ id: 'specialized', level: 1, ref: { id: 'pf2e:companion:specialized' } }], ...more,
  choices: [{ id: 'specialization', level: 1, distinct: 'companion-specialization', from: { type: 'companion_advancement', kind: 'specialization', access: ['uncommon', 'rare'] }, text: 'Your animal companion gains one specialization of your choice.' }] });
const says = (id, name, text, rest) => ({ target: 'abilities.automatic', op: 'add', entry: { id, name, text }, ...rest });
// Untamed Form, and Wild Shape, its older version.
const UNTAMED_FORMS = ['06a340a8-5b01-44c8-aea4-7731089c81d1', 'c1b004f7-8236-4c4d-9770-6ec1fa3a1b52'];
const SHAPED = 'polymorphed by untamed form';
const learned = (name, level, aonid) => ({ target: 'spellcasting.druid.learned', op: 'add', entry: { id: `spell_${name.replace(' ', '_')}`, name, level, aonid } });

export default [
  // Untamed Form, p. 128, and the Core Rulebook's Wild Shape, p. 134: a second order spell, so a second Focus Point.
  form('06a340a8-5b01-44c8-aea4-7731089c81d1', 'Untamed Form', 'untamed form', 1861),
  form('c1b004f7-8236-4c4d-9770-6ec1fa3a1b52', 'Wild Shape', 'wild shape', 481),
  leshy('1d726ecc-b3c5-4010-b3fe-9e7f37815638', "Your choice of either the plant or fungus familiar ability; this doesn't count against your usual limit of familiar abilities."),
  leshy('07bd1b6a-0904-4238-8c1f-c6adcea31190', 'A Tiny plant (or fungus for a fungus leshy).'),
  // Animal Companion, p. 127 and Core Rulebook p. 133, and Mature Animal Companion, p. 130 (bd_521Studios-fc82.56).
  ...['e34ad671-9c0d-4164-95ab-e8a428b9eaba', 'eca3dc31-8fac-4460-8abf-dcf28038a9ba'].map((entry_id) => ({ entry_id, grants: [{ id: 'companion', level: 1, ref: { id: 'pf2e:companion' } }],
    // "When you Hunt Prey, your animal companion gains the action's benefits and your hunter's edge benefit if you have one."
    companion_hunts: true })),
  // The Druid's at 4th and the Ranger's at 6th (p. 159), and the Core Rulebook's (pp. 135 and 173), with the same numbers. Its Stride or Strike without a command is the feat's words, on the companion (fc82.78): the legacy Ranger's is only against your prey.
  ...['3a5849e0-e8eb-4110-9e6a-f03b20beb907', '18d4ec6d-6336-408d-816b-a5edd6e32727', 'c0dc4d15-6058-4c81-a9bf-22349d21757a', '9c057a38-51ce-4023-890b-3948428c52b5'].map((entry_id) => ({ entry_id, grants: [{ id: 'mature', level: 1, ref: { id: 'pf2e:companion:mature' } }], companion: SAYS })),
  // Incredible Companion and Specialized Companion, the Druid's and the Ranger's, in both editions (fc82.74).
  ...['b15d5c47-d540-419f-93b0-5dcbf0575880', '2c14c73e-f75a-4a39-a4c3-1fefa0d49f8e', '13bc0cb9-2b6b-4915-af7a-a234e85a7a5c', '0a7d611f-c811-40dd-af82-cca3fcb927fa'].map((entry_id) => ({ entry_id,
    choices: [{ id: 'advancement', level: 1, from: { type: 'companion_advancement', kind: 'advanced', access: ['uncommon', 'rare'] }, text: 'It becomes a nimble or savage animal companion (your choice).' }] })),
  ...['09ccd16e-991c-465b-99e9-da4681080331', 'a9a056ec-e949-46a8-a7ed-778c33770a73', '6ff0a41b-ebce-430f-a996-2aebecbf4a1c', 'c1c11809-dabc-4386-87a9-ca99e6d4e4a4'].map((entry_id) => specialized(entry_id)),
  // The Animal Trainer's, Pathfinder #152.
  specialized('e109b8f6-fe74-48f4-8fb5-48bf6bab5215', { companion: { effects: [{ target: 'rank.skills.performance', op: 'rank', value: 4 }] },
    not_encoded: ['Specialized Companion: its Performance is legendary "instead of one of the specialization\'s skill increases". That skill increase isn\'t taken off'] }),
  // Companion's Cry, Side by Side (the Druid's and the Ranger's) and Instinctive Support: what they let the companion do is their words (fc82.79).
  ...['1bc92c6a-079d-4716-9e9e-3760a19a7a5f', '0f82039f-b123-4da0-9f4d-035bf99e8361', '9ee78acc-0b32-4898-b80f-737eba4ede58', 'a7183e6e-e12d-4d22-884f-73699d700452',
    '13a9ef9a-edc7-409d-b100-36ac28cec355', '15dfbca8-39eb-4427-9473-c955682d4622', '1d575ed7-3690-4edc-aa08-6d4380dee81b'].map((entry_id) => ({ entry_id, companion: SAYS })),
  // Animal Empathy and Plant Empathy, p. 127.
  { entry_id: '8fcbc7fc-971c-440d-a919-77e804f6730c', effects: [{ target: 'abilities.automatic', op: 'add', entry: { id: 'animal_empathy_druid', name: 'Animal Empathy', text: 'You can ask questions of, receive answers from, and use the Diplomacy skill with animals. In most cases, wild animals will give you time to make your case.' } }] },
  line('9dc18eaf-7da1-4417-8676-f210c3ad8dab', 'Plant Empathy: "You can ask questions of, receive answers from, and use the Diplomacy skill with plants and fungus." Not on the sheet'),
  // Verdant Weapon, p. 128.
  line('417945f3-4103-4f6c-a0ec-cb7af25ef24d', 'Verdant Weapon: "imprinting it with the potential of a single level 0 weapon you are trained with and that has no mechanical parts or metal components". Add that weapon as gear; the sheet doesn\'t check it'),
  // The Advanced Player's Guide's, p. 124.
  line('d2eb9c99-8136-47d9-b47c-027da824bc11', 'Verdant Weapon: "imprinting it with the potential of a single level 0 weapon you are trained with and that has no mechanical parts or metal components". Add that weapon as gear; the sheet doesn\'t check it',
    'Verdant Weapon: "It also becomes a primal focus." Not on the sheet'),
  // Order Explorer, p. 129, and Core Rulebook p. 134, in the same words. The feat's own prerequisite says whether it's of the order picked (pf2e/prerequisites.js).
  ...['f67f4843-843b-4201-882f-74e00b4fefd1', '760c2660-9e32-46e9-931f-cd84a2b5edd8'].map((entry_id) => ({ entry_id, repeatable: true,
    nodes: { 'druid.orders': { list: true }, ...each('own_order'), ...each('explored') },
    choices: [
      { id: 'order', level: 1, distinct: 'order-explorer', text: 'Choose an order other than your own.', options: ORDERS.map(([id, name]) => ({ id, name, when: { node: `druid.own_order.${id}`, max: 0, off: 'your own order' },
        effects: [member(id, name), ...(['cultivation', 'spore'].includes(id) ? [member('leaf', 'Leaf')] : []), { target: `druid.explored.${id}`, value: 1 }] })) },
      { id: 'feat', level: 1, feat_kind: 'class', text: 'You gain a 1st-level feat that lists that order as a prerequisite.',
        from: { type: 'feat', names: ['Animal Companion', 'Leshy Familiar', 'Storm Born', 'Untamed Form', 'Wild Shape', 'Fire Lung', 'Steadying Stone', 'Shore Step'] } },
    ],
    not_encoded: ['Order Explorer: "If you commit acts anathema to your new order, you lose all feats and abilities requiring that order but retain your other druid feats and abilities." Not on the sheet'] })),
  // Order Magic, p. 131, and Core Rulebook p. 135, with the older orders' spells.
  ...[['923b82fb-89fe-424f-859d-ad427afe3950', {}], ['5fd776dc-58e1-4545-a4ee-6fe9f1f48d56', OLDER_SPELLS]].map(([entry_id, older]) => ({ entry_id, repeatable: true, nodes: each('explored'),
    choices: [{ id: 'order', level: 1, distinct: 'order-magic', text: 'Choose an order you have selected with Order Explorer.',
      options: ORDERS.map(([id, name, ...spell]) => ({ id, name, when: { node: `druid.explored.${id}`, min: 1, off: 'not an order you selected with Order Explorer' }, effects: [focus(...(older[id] ?? spell))] })) }] })),
  // Poison Resistance, p. 129 and Core Rulebook p. 77, and Fire Resistance, Secrets of Magic p. 199.
  resists('e5aef90d-715d-430b-bfa2-3b96337fe890', 'poison', 'status', 'poisons'),
  resists('482c48b3-592d-4d51-8bca-8c6dfb06f17f', 'poison', 'status', 'poisons'),
  resists('c92f2706-5fd9-4b31-8f91-a1ba4f83c72e', 'fire', 'circumstance', 'fire effects'),
  // Leshy Familiar Secrets, p. 130, and Advanced Player's Guide p. 124: one more a day, from its own three (Purify Air isn't the same).
  ...[['66cc9635-53ce-4e28-bd45-d2963a2f8a6c', 'leshy_familiar'], ['94657c4b-1f2e-4f2f-b0ce-a5033ccfcb10', 'leshy_familiar_older']].map(([entry_id, trait]) => ({ entry_id, nodes: { 'familiar.abilities_per_day': { base: 0 } }, effects: [{ target: 'familiar.abilities_per_day', value: 1 }],
    choices: [{ id: 'ability', level: 1, daily: true, from: { type: 'familiar_ability', traits: [trait] }, text: 'You can select one additional familiar ability each day, which must be one of the leshy familiar abilities.' }] })),
  // Anthropomorphic Shape, p. 129.
  line('4f6fe91e-aa62-477f-b463-f3bb8d7d4707', 'Anthropomorphic Shape: "You add the shapes listed in *humanoid form* to your untamed form list." The forms aren\'t on the sheet'),
  // Thousand Faces, Core Rulebook p. 135.
  line('14df2268-bc1a-4662-84a0-dbad00f0100f', 'Thousand Faces: "You add the forms listed in *humanoid form* to your *wild shape* list." The forms aren\'t on the sheet'),
  // Fire Lung, Shore Step and Steadying Stone, Secrets of Magic p. 198.
  line('e9c3fe90-7af3-4ac2-8ebf-c7ad5fea59f8', 'Fire Lung: "You can breathe normally in areas of ash and smoke without risk of suffocation, and you ignore the concealed condition from smoke." Not on the sheet',
    'Fire Lung: "You need only a successful DC 10 flat check to recover from persistent fire damage, rather than DC 15 (and the DC when receiving particularly effective assistance is 5 instead of 10)." Not on the sheet'),
  line('b8d24f77-97ce-46d6-8721-fa725f17ea03', 'Shore Step: "You ignore difficult terrain resulting from shallow water. In addition, if you roll a success on an Acrobatics check to Balance on a slippery or wet surface, or on an Athletics check to Swim, you get a critical success instead." Not on the sheet'),
  // "If you're a rock dwarf, this bonus increases to +3."
  { entry_id: 'bc29644b-69c9-4866-9bfd-b8493ebbbcb0', nodes: { 'heritage.rock_dwarf': { base: 0 } },
    effects: [...['fortitude', 'reflex'].map((s) => [s, { situation: 'for your DC against Shove or Trip, on the ground' }]), ...SAVES.map((s) => [s, { against: 'effects that would knock you prone, on the ground' }])]
      .map(([s, when]) => ({ target: `saves.${s}`, compute: BY_RANK, args: { rank: 'heritage.rock_dwarf', by: [2, 3] }, bonus_type: 'circumstance', ...when })),
    not_encoded: ['Steadying Stone: "If you roll a success on an Acrobatics check made to Balance on uneven ground composed of earth or rock, you get a critical success instead." Not on the sheet'] },
  // Natural Swimmer, Secrets of Magic p. 199.
  { entry_id: '05335f06-17bc-46cb-a8e9-44f3680f1488', effects: [{ target: 'speed.swim', value: 15, bonus_type: 'speed' }],
    not_encoded: ['Natural Swimmer: "If you already have a permanent swim Speed, swimming up or down isn\'t difficult terrain." Not on the sheet'] },
  // Levels 6 to 10 (fc82.99). Grown of Oak, p. 131: one rank below your highest, which goes up at each odd level.
  { entry_id: '7f3ab833-618f-475b-815b-1637cb930455', nodes: { 'innate.grown_of_oak.rank': { base: 2 } },
    effects: [...[7, 9, 11, 13, 15, 17, 19].map((level) => ({ target: 'innate.grown_of_oak.rank', value: 1, level })),
      { target: 'spells.innate', op: 'add', entry: { id: 'primal:oaken_resilience', name: 'oaken resilience', tradition: 'primal', rank: 'innate.grown_of_oak.rank', aonid: 1617, ref: { game_id: '501a1203bbf02d08da50fbab84cf5a80', entry_id: 'a2f306e4-1897-47b4-8233-0a53ddd6d841', version: '1.0' } } },
      says('grown_of_oak', 'Grown of Oak', 'You can cast oaken resilience at will as an innate primal spell. This spell targets you, as well as your leshy familiar if it’s within 30 feet of you.')] },
  // Insect Shape, p. 131, Ferocious Shape, p. 131, Soaring Shape, p. 132, Elemental Shape and Plant Shape, p. 133.
  // ponytail: these forms aren't in pf2e/forms.js yet; once they are, each feat adds its shapes to Untamed Form's.
  line('6bf550c4-5295-4b27-9dc3-790526c690b1', 'Insect Shape: "Add the shapes in *insect form* to your untamed form list." Those forms aren\'t on the sheet',
    'Insect Shape: "Whenever you use untamed form to polymorph into the non-flying insect shapes listed in pest form, the duration is 24 hours instead of 10 minutes." The sheet says 10 minutes'),
  { entry_id: '365917cd-685a-419f-81ac-3241d9acf316', effects: [{ target: 'skills.athletics', value: 1, bonus_type: 'status', situation: `${SHAPED} into a shape with an Athletics modifier` }],
    not_encoded: ['Ferocious Shape: "Add the shapes listed in *dinosaur form* to your untamed form list." Those forms aren\'t on the sheet'] },
  { entry_id: '3df159a1-2fab-48f9-a9dd-01270d910e93', effects: [{ target: 'skills.acrobatics', value: 1, bonus_type: 'status', situation: `${SHAPED} into a shape with an Acrobatics modifier` }],
    not_encoded: ['Soaring Shape: "Add the bat and bird shapes in *aerial form* to your untamed form list", and the wasp and pterosaur with Insect Shape and Ferocious Shape. Those forms aren\'t on the sheet'] },
  { entry_id: '5dab0ab9-c766-48fb-9f85-deb653aa8fd9', effects: [{ target: 'resistances.fire', value: 5, bonus_type: 'resistance', situation: SHAPED }],
    not_encoded: ['Elemental Shape: "Add the shapes in *elemental form* to your untamed form list." Those forms aren\'t on the sheet'] },
  { entry_id: '19eeb6ee-0b9f-481e-a4c3-b2d50f9045f1', effects: [...UNTAMED_FORMS.map((form) => ({ target: 'resistances.poison', value: 5, bonus_type: 'resistance', situation: SHAPED, if_on: [form] })),
    says('plant_shape', 'Plant Shape', 'You can cast plant form once per day, heightened to the same rank as your highest-rank druid spell slot.', { if_off: UNTAMED_FORMS })],
    not_encoded: ['Plant Shape: with untamed form, "add the shapes listed in plant form to your untamed form list". Those forms aren\'t on the sheet'] },
  // Deimatic Display, p. 131.
  { entry_id: 'b12f73f6-4755-4ef4-ada5-4fca2d7ea24e', effects: [[2, 'animal, fungus, and plant creatures'], [-2, 'other creatures']].map(([value, whom]) => ({ target: 'skills.intimidation', value, bonus_type: 'circumstance', situation: `to Demoralize with Deimatic Display, against ${whom}` })) },
  // Fey Caller, p. 131: on your spell list, as what you learn is.
  { entry_id: '861394fb-e2de-4fb6-87b5-d17d5377cb0f', nodes: { 'spellcasting.druid.learned': { list: true } }, effects: [learned('illusory disguise', 1, 1568), learned('illusory object', 1, 1569), learned('illusory scene', 5, 1570)] },
  // Raise Menhir, p. 132: "all creatures within 15 feet", you too.
  { entry_id: '7333cda2-ba2c-4657-8e38-dd59765e1393', effects: SAVES.map((s) => ({ target: `saves.${s}`, value: 2, bonus_type: 'status', against: 'effects with the trait you chose for Raise Menhir, near the monument' })) },
  // Wind Caller, p. 132.
  { entry_id: '557292c7-01f7-4e44-a4a1-72559c7205f9', effects: [focus('stormwind flight', 1859)] },
  // Primal Howl, p. 133: the companion's.
  { entry_id: 'aaaa50a6-a24a-43c6-8325-6de5188b2205', companion: SAYS },
  // Pristine Weapon, p. 133.
  { entry_id: '5bd7fd12-1714-44a5-84f2-a4d512f7dcb9', effects: [says('pristine_weapon', 'Pristine Weapon', 'The weapon is treated as cold iron and silver. If you critically hit a creature that has a weakness to cold iron or silver, the target takes 1d6 persistent bleed damage as the primal energies within your weapon slow its natural healing.')] },
];
