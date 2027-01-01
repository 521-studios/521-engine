// Wizard feats, levels 1 to 5 (Player Core pp. 101, 128-129, 186-187, 201-202, fc82.42). Each was read in full; those that need
// nothing on the sheet are in review/no_rules.js.
import { FAMILIAR, FAMILIAR_ABILITIES } from '../../rules.js';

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
];
