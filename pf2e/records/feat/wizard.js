// Wizard feats, levels 1 to 10 (Player Core pp. 101, 128-129, 186-187, 201-203, fc82.42 and fc82.99). Each was read in full; those that need
// nothing on the sheet are in review/no_rules.js.
import { FAMILIAR, FAMILIAR_ABILITIES } from '../../rules.js';

const says = (id, name, text) => ({ target: 'abilities.automatic', op: 'add', entry: { id, name, text } });
const SHORTHAND = { name: 'Magical Shorthand', entry_id: '7aec0f58-57d9-45f1-9859-eb1a678f1bb6', game_id: '899e9c0be8fccde0b2f8d9926d50715b', version: '1.0', book: 'Player Core', page: 258 };

export default [
  // Cantrip Expansion, p. 101: two more to prepare, or two more in a repertoire, which is the same number. Any class's: a
  // character has one that casts.
  // ponytail: one with two casting classes gets it on both; give it a choice of class when a build can have two.
  // The older one says the same (fc82.59).
  ...['7366f2e8-f2a5-4b53-bb8e-9d0b426a0004', 'cce60adc-e873-475c-9505-91e31ce54fbe'].map((entry_id) => ({ entry_id, effects: [{ target: 'spellcasting.*.cantrips', value: 2 }] })),
  // Bespell Strikes, p. 202. Arcana of Iron (Battlecry! p. 68; archetype/war_mage.js): "The extra damage you deal with Bespell Strikes increases to 1d8."
  { entry_id: '2c15ba47-cca3-4200-9a99-60a0adbdf9af',
    effects: [[6, 'if_off'], [8, 'if_on']].map(([die, when]) => ({ target: 'strikes.*.*.damage', op: 'append', value: { count: 1, die, type: 'force' }, situation: 'with Bespell Strikes', [when]: ['5737079c-bfc1-4f8e-bc8d-f5e3f11c5021'] })),
    not_encoded: ['Bespell Strikes: it "gains the associated trait (see below) if it didn’t have it already", and "If the spell dealt a different type of damage, the Strike deals this type of damage instead". The sheet shows force damage, and not the trait. It goes on "one weapon you’re wielding" or "one of your unarmed attacks", so turn the switch on only for that one'] },
  // Runelord Dedication, Rival Academies p. 116 (fc82.66).
  { entry_id: '82d069b2-7ca4-466d-8d3c-1e209931f7ab', effects: [{ target: 'abilities.automatic', op: 'add', entry: { id: 'runelord_dedication', name: 'Runelord Dedication', text: 'When you contemplate or indulge in your sin to Refocus, you can also exchange one spell you have prepared for one of your curriculum or sin spells of the same rank.' } }] },
  // Aeon Resonance, Rival Academies p. 116 (fc82.66).
  { entry_id: '2fbe0904-0257-4a93-9a85-4d7743fd4821', not_encoded: ['Aeon Resonance: "You gain the resonant power of one embedded aeon stone as if it were placed in a wayfinder. While you can embed multiple aeon stones in your flesh, you can gain the resonance power from only one embedded stone at a time, selected each day when you make your daily preparations." Not on the sheet'] },
  // Energy Ablation, p. 201.
  { entry_id: '4db0ddbf-1102-4a18-ae81-47cc4cf685b7', not_encoded: ['Energy Ablation: "you gain resistance to an energy damage type of your choice equal to the spell’s rank. The resistance lasts until the end of your next turn." Not on the sheet'] },
  // Familiar, p. 201, and Enhanced Familiar, p. 129, in both editions.
  { entry_id: '15a1fa59-5c91-4e36-965d-db8c05a2c37d', grants: [{ id: 'familiar', level: 1, ref: FAMILIAR }] },
  ...['f5b0961b-ed52-4759-b0ec-b9c4ce587557', 'db8bf26b-c31a-426c-990b-68e398116bc2'].map((entry_id) => ({ entry_id, nodes: FAMILIAR_ABILITIES, effects: [{ target: 'familiar.abilities', value: 2 }] })),
  // Spell Protection Array, p. 202.
  { entry_id: 'a195bf9c-57eb-4641-92c7-cdf7a18e2e6e', effects: ['fortitude', 'reflex', 'will'].map((s) => ({ target: `saves.${s}`, value: 1, bonus_type: 'status', situation: 'against magic, in a Spell Protection Array' })) },
  // Spellbook Prodigy, p. 201.
  { entry_id: '24b107bf-1a01-40ad-ab1a-712032d71e27', grants: [{ id: 'magical-shorthand', level: 1, ref: SHORTHAND, feat_kind: 'skill' }],
    not_encoded: ['Spellbook Prodigy: "when you roll a critical failure on your check to Learn a Spell, you get a failure instead." Not on the sheet'] },
  // Levels 6 to 10 (fc82.99). Irresistible Magic and Split Slot, p. 203.
  { entry_id: '6557b671-46f6-4296-82a6-405a84456895', effects: [says('irresistible_magic', 'Irresistible Magic', "Any creature that has a status bonus to saving throws against magic reduces that bonus by 1 against your spells.")] },
  { entry_id: '91ec45bc-2af5-404d-a6e2-8f27715128dc', effects: [says('split_slot', 'Split Slot', "When you prepare your spells for the day, you can choose one spell slot at least 1 rank lower than the highest-rank spell you can cast and prepare two spells in that slot. When you Cast a Spell from that slot, choose which spell to cast. Once you’ve chosen, the unused spell dissipates as though you hadn’t prepared it at all—for example, it isn’t available for use with Drain Bonded Item.")],
    not_encoded: ['Split Slot: "prepare two spells in that slot". The sheet takes one spell for a slot, so keep the other on your own'] },
  // Form Retention and Scroll Adept, p. 203.
  { entry_id: '2efd48fd-1599-4eda-b434-09de9cf6cd3e', effects: [says('form_retention', 'Form Retention', "When preparing a polymorph spell that lasts 1 minute and grants a battle form, you can prepare the spell in a slot 2 ranks higher than normal. This doesn’t grant any of the normal benefits of heightening a spell, but the spell lasts up to 10 minutes. For example, if you prepared animal form in a 4th-rank slot with Form Retention, you would cast a 2nd-rank animal form that lasts for up to 10 minutes. If the spell can be Dismissed, that doesn’t change.")] },
  { entry_id: 'f1f2c011-5e3f-450d-b8d4-073bd4897d49', effects: [says('scroll_adept', 'Scroll Adept', "During your daily preparations, you can create two temporary scrolls containing arcane spells from your spellbook. Each scroll must be of a different spell rank, and both spell ranks must be 2 or more ranks lower than your highest-rank spell. Any scrolls you create this way become non-magical the next time you make your daily preparations. A temporary scroll has no value if sold. As normal for a scroll, these are consumable items of light Bulk, and someone holding the item in one hand can Cast the Spell from it if it’s on their spell list, using their spell attack modifier and spell DC. If you have master proficiency in spell DC, you can create three temporary scrolls during your daily preparations, and if you have legendary proficiency, you can create four temporary scrolls.")] },
];
