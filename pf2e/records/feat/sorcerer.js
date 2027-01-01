// Sorcerer feats, levels 1 to 4 (Player Core 2 pp. 152-154). Each was read in full; those that are an action or reaction of their own are in
// review/no_rules.js, and Familiar, Cantrip Expansion, Enhanced Familiar and Bespell Strikes are in feat/wizard.js.
const LEARNED = 'spellcasting.sorcerer.learned';
const BOOK = 'spellcasting.sorcerer.book';
const TOP = { nodes: { 'feat.{app}.daily': { base: 1 }, 'feat.{app}.top_rank': { base: 1 } }, effects: [3, 5, 7, 9, 11, 13, 15, 17, 19].map((level) => ({ target: 'feat.{app}.top_rank', value: 1, level })) };
const says = (id, name, text) => ({ target: 'abilities.automatic', op: 'add', entry: { id, name, text } });
const SKILL = { id: 'skill', level: 1, from: { list: 'skills' }, new: 'skill', text: 'You become trained in one skill of your choice.', effects: [{ target: 'rank.skills.{pick}', op: 'rank', value: 1 }] };
// A spell for the day that isn't in the repertoire.
const today = (id, from) => ({ id, level: 1, optional: true, daily: true, pool: 'feat.{app}.daily', adds: { list: LEARNED, rank: 'own', unranked: 'cantrip' },
  from: { type: 'spell', level: { max: { node: 'feat.{app}.top_rank' } }, ...from } });
// An additional slot, on the sheet under the feat's name.
const slot = (name, spells, holds) => ({ nodes: { 'spellcasting.sorcerer.extra_slots': { list: true } },
  effects: [{ target: 'spellcasting.sorcerer.extra_slots', op: 'add', entry: { id: name.toLowerCase().replace(' ', '_'), name, slots: 1, spells: holds.map(([spell, aonid, entry_id]) => ({ name: spell, aonid, entry_id })) } }, says(name.toLowerCase().replace(' ', '_'), name, `You gain an additional spell slot of your highest rank, which you can use only to cast ${spells}. You can cast either of these spells using that spell slot, even if they aren't in your spell repertoire.`)] });

export default [
  // Propelling Sorcery
  { entry_id: 'c76e6644-0eed-4549-b6c8-7f54d6b88899', effects: [says('blood_magic_propelling_sorcery', 'Blood Magic (Propelling Sorcery)', 'You channel your magic outward into a rush of movement. Either you Step as a free action or move the target 5 feet in a direction of your choice.')] },
  // Arcane Evolution, as the Bard's Esoteric Polymath: "one spell" is one pick over two choices.
  { entry_id: '2f8f1f80-b6e5-4a81-8eec-280785c883bb', nodes: { [BOOK]: { list: true }, ...TOP.nodes }, effects: TOP.effects,
    choices: [SKILL,
      { id: 'book', level: 1, optional: true, count: null, adds: BOOK, from: { type: 'spell', traits: ['arcane'], not_traits: ['cantrip', 'focus'] }, text: 'Arcane spells you added with the Learn a Spell activity.' },
      { id: 'evolution-signature', level: 1, optional: true, daily: true, pool: 'feat.{app}.daily', signature: true, from: { list: LEARNED, not_traits: ['cantrip'] } },
      today('evolution-spell', { not_traits: ['cantrip', 'focus'], not_on_list: { list: LEARNED, off: "already in your repertoire: choose it as the day's signature spell" }, on_list: { list: BOOK, off: "not a spell you've added with Learn a Spell" } })],
    not_encoded: ['Arcane Evolution: "you temporarily add it to your repertoire at the spell rank of your choice". The sheet uses the spell\'s own rank'] },
  // Divine Evolution, Primal Evolution
  { entry_id: 'c1c32c5b-d01b-4731-a09f-a041542edf7e', ...slot('Divine Evolution', 'your choice of heal or harm', [['heal', 1554, '5ec21688-672b-4547-a1ab-2eb3f366d3f7'], ['harm', 1552, 'ecc373a5-64e8-4da3-88f4-497fe3827835']]) },
  { entry_id: '92244542-5816-46c0-9818-8e18966ad486', ...slot('Primal Evolution', 'summon animal or summon plant or fungus', [['summon animal', 1694, '6a9f7fca-1c0f-497e-bfae-4b6002f17b69'], ['summon plant or fungus', 1705, 'f49b3aa5-b82c-4fa4-849d-2514cf356337']]) },
  // Occult Evolution
  { entry_id: 'b1fc140f-5890-4cec-9350-0dffde78bb57', ...TOP,
    choices: [SKILL, today('evolution-spell', { traits: ['mental', 'occult'], not_traits: ['focus'], access: ['uncommon', 'rare', 'unique'], not_on_list: { list: LEARNED, off: 'already in your repertoire' } })],
    not_encoded: ['Occult Evolution: print gives no rank for the spell you add. The sheet uses its own rank; ask your GM'] },
];
