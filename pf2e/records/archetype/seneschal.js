// The Seneschal, a Witch's class archetype (War of Immortals p. 62, fc82.66), as the Vindicator (vindicator.js). Its patron still gives its spell list,
// skill and familiar; "Instead of your patron's lesson" is the patron's hex cantrip and the spell the familiar learns.
const ref = (name, entry_id, game_id, page, book) => ({ name, entry_id, game_id, version: '1.0', book, page });
const [LEARNED, TRADITION] = ['spellcasting.witch.learned', 'spellcasting.witch.tradition'];
const [GLAMOUR, USES] = ['innate.patrons_glamour.rank', 'innate.patrons_glamour.uses'];
const LESSON = { name: 'Patron’s lesson', at: 'patron/patron' };

export default [
  { entry_id: 'd85d6f34-147b-4749-ab3a-971a6091da17', ends_with_parent: true,
    drops: [{ ...LESSON, effects: ['spells.focus', LEARNED] }, { ...LESSON, choice: 'lesson-spell' }],
    // "You must select Seneschal Witch Dedication as your 2nd-level class feat."
    fixes: [{ id: 'dedication', slot: 'witch-feat-2', ref: ref('Seneschal Witch Dedication', '592791e8-0c13-4e7c-b3e8-915a06fa41f0', 'e60f3db5ace7fe2a8de7c6fe210c987b', 62, 'War of Immortals') }],
    // The class's own, declared again for one someone puts on another class.
    nodes: { [LEARNED]: { list: true }, [TRADITION]: { list: true } },
    // "one common 1st-rank spell of your choice from your spell list".
    choices: [{ id: 'familiar-spell', level: 1, adds: LEARNED, text: 'Your familiar learns one common 1st-rank spell of your choice from your spell list.',
      from: { type: 'spell', any_trait: { list: TRADITION, empty: 'choose a patron first' }, not_traits: ['cantrip', 'focus'], level: { min: 1, max: 1 }, access: ['uncommon', 'rare', 'unique'] } }],
    effects: [{ target: 'spells.focus', op: 'add', entry: { id: 'witch:manifest_will', name: 'manifest will', aonid: 2147, class: 'witch', block: 'Witch Hexes', cantrip: true } }] },
  // Seneschal Witch Dedication, p. 62: "You gain the Witch's Charge feat".
  { entry_id: '592791e8-0c13-4e7c-b3e8-915a06fa41f0', grants: [{ id: 'witchs-charge', level: 1, feat_kind: 'class', ref: ref("Witch's Charge", 'bbb09af6-fcf9-4898-bf00-3399413ba946', 'ffc26ccea15cf24233dfb8fd1ae5c886', 188, 'Player Core') }],
    not_encoded: ['Seneschal Witch Dedication: you "can’t choose your familiar or another creature with the minion trait as a charge". Not on the sheet',
    'Seneschal Witch Dedication: "When you cast or Sustain manifest will, as long as your charge is within 30 feet, you can choose to center the spell’s emanation on your charge instead of yourself." Not on the sheet'] },
  // Patron's Glamour, p. 62. A witch's cantrips are at half their level rounded up. Print gives no number of uses, and innate
  // spells are "usually once per day" (Player Core p. 298); the uses are a node, so a table that rules otherwise can change them.
  { entry_id: '79aeebe2-d474-4be0-854e-1443ad7e0c82', nodes: { [GLAMOUR]: { base: 1 }, [USES]: { base: 1 } },
    effects: [{ target: 'spells.innate', op: 'add', entry: { id: 'witch:illusory_disguise', name: 'illusory disguise', tradition: { list: TRADITION }, rank: GLAMOUR, uses: USES, aonid: 1568,
      ref: { game_id: '0c3b5406b49762677fd83b61369d327b', entry_id: '70cf6e08-0ca0-4103-ad46-ed8433e12f9f', version: '1.0' } } },
    ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => ({ target: GLAMOUR, value: n, level: 2 * n + 1, bonus_type: 'spell_rank' }))],
    not_encoded: ['Patron\'s Glamour: "you can use it only to disguise yourself as the humanoid representation of your patron. Detection spells of lower rank than this illusory disguise give your patron’s information rather than your own." Not on the sheet'] },
  // Its later feats (fc82.93); those not here are in review/no_rules.js. Multifaceted Will, p. 62: "you and allies in its area gain a +1 status bonus to saves against spells with that tradition trait".
  { entry_id: 'd5c9db2c-007f-4a0b-ae7a-26219d3bdf5b', effects: ['fortitude', 'reflex', 'will'].map((s) => ({ target: `saves.${s}`, value: 1, bonus_type: 'status', situation: "in manifest will's area, against spells with the tradition trait you chose" })),
    not_encoded: ['Multifaceted Will: "When you cast or Sustain manifest will, you can choose any tradition’s manifestation." Not on the sheet'] },
  // Patron's Whisper, p. 63: "You gain message as an innate cantrip of your former patron's tradition."
  { entry_id: '3425cfde-03ac-4989-8fc9-3f26ca677a3d', effects: [{ target: 'spells.innate', op: 'add', entry: { id: 'witch:message', name: 'message', tradition: { list: TRADITION }, cantrip: true, aonid: 1598,
    ref: { game_id: '8ff1d3f5da6c2e6002829bd623e5f9d1', entry_id: '8589a3a1-4b95-4bc4-9e02-9db2510dc6eb', version: '1.0' } } }],
    not_encoded: ['Patron\'s Whisper: "You can send a message to a creature regardless of range if they have ever been your charge. If you Lie as part of the message, the target receives a –2 circumstance penalty to their Perception DC and to Sense Motive checks to reveal the lie." Not on the sheet'] },
  // Patron Reborn, p. 63. Print gives its constant truesight no tradition, so it isn't among the innate spells.
  { entry_id: '15323be3-1827-420c-aabd-d007f8d89d59', effects: [{ target: 'senses', op: 'add', entry: { id: 'darkvision', name: 'Darkvision' } }],
    not_encoded: ['Patron Reborn: "You gain darkvision, constant truesight, and the ability to see into all other transitive planes that overlap the one you are in." Only the darkvision is on the sheet',
      'Patron Reborn: "An allied witch you can observe who has that patron counts as and gains the benefits of your Witch’s Charge feat, even if you did not select them as your charge during your daily preparations." Nor is the patron you choose. Not on the sheet',
      'Patron Reborn: "You learn the wish ritual and can impart that knowledge to your charges. Once per month, when one of your charges performs the wish ritual, you can roll the skill check in their place." Not on the sheet'] },
];
