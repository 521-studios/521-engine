// The Seneschal, a Witch's class archetype (War of Immortals p. 62, fc82.66), as the Vindicator (vindicator.js). Its patron still gives its spell list,
// skill and familiar; "Instead of your patron's lesson" is the patron's hex cantrip and the spell the familiar learns.
const ref = (name, entry_id, game_id, page, book) => ({ name, entry_id, game_id, version: '1.0', book, page });
const [LEARNED, TRADITION] = ['spellcasting.witch.learned', 'spellcasting.witch.tradition'];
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
  // Patron's Glamour, p. 62.
  { entry_id: '79aeebe2-d474-4be0-854e-1443ad7e0c82', not_encoded: ['Patron\'s Glamour: "You gain illusory disguise as an innate spell of your patron’s tradition, automatically heightened to the rank of your witch cantrips". Not on the sheet'] },
];
