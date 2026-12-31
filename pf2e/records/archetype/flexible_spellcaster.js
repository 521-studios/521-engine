// The flexible spellcaster (Secrets of Magic p. 209, fc82.66), a class archetype for the Cleric, the Druid, the Witch and the Wizard. A legacy one with no
// remastered version, whose rules still work on the remastered classes (Devon): legacy: true says so. The day's collection is each class's own
// choice (spellCollection in pf2e/rules.js), from what it prepares from.
import { FLEXIBLE_SPELLCASTER } from '../../rules.js';

const CLASSES = ['cleric', 'druid', 'witch', 'wizard'];
const RANKS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
// "The following feats ... aren't available for a flexible spellcaster". Each has a remastered feat of the same name, which print links: both ids.
const DISALLOWED = [
  ["Call of the Wild", 'dc2acd70-867e-47c5-aead-30d157524dcf', 'ceb967c9-4633-46ad-9cfa-623ad75fd624'],
  ["Clever Counterspell", 'fa580662-fa1d-438d-baf4-b52025b5dfc7', 'de002e46-eb20-4278-bb16-a1e79a8476f3'],
  ["Infinite Possibilities", '262c1660-e74b-40ab-a165-96180e53b8d9', '1e0d3b0b-742e-403c-9ab6-0a59910ad6ba'],
  ["Reprepare Spell", 'ad45f659-be3d-437a-b57f-1c83b5d828c9', 'a1988225-8040-4822-8155-f121c8e958c6'],
  ["Spell Combination", 'eccc95e5-3105-4c63-bba5-884a1ea51a42', '5c8b1f7d-5a28-4b2d-b96b-179dbe4637f1'],
  ["Elemental Summons", '0a374968-5807-4ab3-996d-10db8a5277c2', '5c4c9745-5280-4a81-b71d-544668adac7c'],
  ["Miraculous Possibility", '6a9bac61-5684-40bf-9377-9533d379d5c8', '8be1dd0f-59af-4b8d-91ee-3d47cb00aee8'],
  ["Rites of Convocation", '83fac9d1-c21f-49c9-99e3-83365a8fa32f', '36457633-b75d-4c63-a88e-39801e1eaf2e'],
  ["Rites of Transfiguration", 'a76a1b53-710a-4504-8572-63fda23cac93', '6836a6b6-e336-4302-b93b-343b85b78487'],
];

export default [
  { entry_id: FLEXIBLE_SPELLCASTER, legacy: true, ends_with_parent: true, traits: [...CLASSES.map((c) => `for_${c}`), 'its prerequisite'],
    // The 10th-rank slot, the school's and the font's are prepared as before.
    drops: CLASSES.flatMap((c) => RANKS.map((r) => ({ name: 'Spells prepared in each slot', grant: `${c}-spellcasting`, choice: `prepare-${r}` }))),
    fixes: CLASSES.map((c) => ({ id: 'dedication', slot: `${c}-feat-2`, ref: { name: 'Flexible Spellcaster Dedication', entry_id: '2a8e5f13-3a74-40fd-a7d2-b0546bda54b8', game_id: '4b9bec6e967502e5eab10365b40e6c0b', version: '1.0', book: 'Secrets of Magic', page: 209 } })),
    effects: [
      // "Your number of spell slots per day don't advance from 2 to 3 spells at even levels"; "Reduce the number of cantrips you gain from your class by 2".
      ...RANKS.map((r) => ({ target: `spellcasting.*.slots.${r}`, value: -1, level: 2 * r })), { target: 'spellcasting.*.cantrips', value: -2 },
      ...DISALLOWED.flatMap(([name, ...ids]) => ids.map((id) => ({ target: 'feats.disallowed', op: 'add', entry: { id, name } }))),
      { target: 'abilities.automatic', op: 'add', entry: { id: 'flexible_spell_preparation', name: 'Flexible Spell Preparation', text: "You can cast any of the spells in your collection by using a spell slot of an appropriate level. Once you gain 2nd-level spells, you can heighten any spell in your spell collection to any level you can cast, similar to a spontaneous spellcaster's signature spells. Some of your class feats or features might rely on the fact that you prepare spells in spell slots: replace “a spell you have prepared” or “a prepared spell” for “a spell in your collection” or “a spell slot.” Extra spell slots you gain that have additional restrictions, like the wizard's specialist school spells or the cleric's divine font spells, don't change due to this archetype, nor do such spells count toward the number of spells you place in your spell collection. Spell Mastery provides additional restricted spells, like divine font or specialist spells; you can take it, but it doesn't add to your collection and works like normal prepared spells." } },
    ] },
  // Flexible Spellcaster Dedication: "You now have four cantrips per day instead of three. At 4th level, you have five cantrips per day instead of four."
  { entry_id: '2a8e5f13-3a74-40fd-a7d2-b0546bda54b8', legacy: true, effects: [1, 4].map((level) => ({ target: 'spellcasting.*.cantrips', value: 1, level, if_on: [FLEXIBLE_SPELLCASTER] })) },
];
