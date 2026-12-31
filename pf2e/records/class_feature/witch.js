// The Witch's class features (in its class record, Player Core p. 178), as the Wizard's (class_feature/wizard.js).
import { FAMILIAR, FAMILIAR_ABILITIES, spellList, spellCollection } from '../../rules.js';

const WITCH = { name: 'Witch', entry_id: '83e0336b-a7d3-4454-849c-053f085db34e', game_id: '88b7cecfd6d7e43e6b4f78e7fb08f364', version: '1.0', book: 'Player Core', page: 178 };
const feature = (id, name, rest = {}) => ({ id: `pf2e:class-feature:witch:${id}`, name, type: 'class_feature', class: WITCH, feature: name, ...rest });
const rank = (n, value) => ({ target: `rank.${n}`, op: 'rank', value });
const LEARNED = 'spellcasting.witch.learned';
const TRADITION = 'spellcasting.witch.tradition';
const ASK = ['uncommon', 'rare', 'unique'];
// A spell of the patron's tradition, which the patron puts on that list.
const OURS = { type: 'spell', any: spellList({ any_trait: { list: TRADITION, empty: 'choose a patron first' } }) };
const teach = (id, level, count, from) => ({ id, level, count, adds: LEARNED, from: { ...OURS, ...from, access: ASK } });
const SPELL = ['cantrip', 'focus'];
const hex = (id, name, aonid) => ({ id, name, effects: [{ target: 'spells.focus', op: 'add', entry: { id: `witch:${id}`, name: name.toLowerCase(), aonid, class: 'witch', block: 'Witch Hexes' } }] });

const COLLECTION = spellCollection('witch', { list: LEARNED, not_traits: ['cantrip'] });

export default [
  // A rare patron (Baba Yaga) is the GM's to allow.
  feature('patron', 'Patron', {
    nodes: { [TRADITION]: { list: true } },
    choices: [{ id: 'patron', level: 1, from: { type: 'subclass', class: 'witch', kind: 'patron', access: ASK } }],
  }),
  // The spells it knows, as the Wizard's book; the patron's lesson adds its own (records.js).
  feature('familiar', 'Familiar', {
    nodes: { [LEARNED]: { list: true }, ...FAMILIAR_ABILITIES },
    choices: [
      teach('familiar-cantrips', 1, 10, { traits: ['cantrip'], not_traits: ['focus'] }),
      teach('familiar-1', 1, 5, { not_traits: SPELL, level: { min: 1, max: 1 } }),
      ...Array.from({ length: 19 }, (_, i) => i + 2).map((l) => teach(`familiar-level-${l}`, l, 2, { not_traits: SPELL, level: { min: 1, max: Math.ceil(l / 2) } })),
      // "It can learn any spell on your tradition's spell list": as many as you like, so an uncommon one doesn't ask.
      { id: 'learned', level: 1, count: null, optional: true, adds: LEARNED, from: { ...OURS, not_traits: ['focus'] } },
    ],
    // One more to pick, beside the patron's; "another extra ability at 6th, 12th, and 18th levels".
    effects: [1, 6, 12, 18].map((level) => ({ target: 'familiar.abilities', value: 1, level })),
    grants: [{ id: 'familiar', level: 1, ref: FAMILIAR }],
    not_encoded: ['Familiar: "If your familiar dies, your patron replaces it during your next daily preparations." Not on the sheet'],
  }),
  // The numbers and slots are print's (pf2e/records.js, spellRules).
  feature('witch-spellcasting', 'Witch Spellcasting', {
    nodes: COLLECTION.nodes, effects: COLLECTION.effects,
    choices: [
      { id: 'prepare-cantrips', level: 1, daily: true, count: { node: 'spellcasting.witch.cantrips' }, prepares: { class: 'witch', cantrips: true }, from: { list: LEARNED, traits: ['cantrip'] } },
      ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((r) => ({ id: `prepare-${r}`, level: 2 * r - 1, daily: true, count: { node: `spellcasting.witch.slots.${r}` }, prepares: { class: 'witch', rank: r }, from: { list: LEARNED, level: { max: r }, not_traits: ['cantrip'] } })),
      ...COLLECTION.choices,
    ],
  }),
  feature('hexes', 'Hex Spells', {
    choices: [{ id: 'hex', level: 1, options: [hex('patrons_puppet', "Patron's Puppet", 1882), hex('phase_familiar', 'Phase Familiar', 1884)] }],
    effects: [{ target: 'abilities.automatic', op: 'add', entry: { id: 'hexes', name: 'Hexes', text: 'You can use only one hex each turn, and any attempts to use a second hex on that turn fail and the actions are lost.' } }],
  }),
  feature('magical-fortitude', 'Magical Fortitude', { effects: [rank('saves.fortitude', 2)] }),
  feature('expert-spellcaster', 'Expert Spellcaster', { effects: [rank('spellcasting.witch', 2)] }),
  feature('reflex-expertise', 'Reflex Expertise', { effects: [rank('saves.reflex', 2)] }),
  feature('perception-expertise', 'Perception Expertise', { effects: [rank('perception', 2)] }),
  feature('weapon-expertise', 'Weapon Expertise', { effects: [rank('weapons.simple', 2), rank('weapons.unarmed', 2)] }),
  feature('defensive-robes', 'Defensive Robes', { effects: [rank('armor.unarmored', 2)] }),
  feature('weapon-specialization', 'Weapon Specialization', { effects: [{ target: 'weapon_specialization', op: 'rank', value: 1 }] }),
  feature('master-spellcaster', 'Master Spellcaster', { effects: [rank('spellcasting.witch', 3)] }),
  feature('will-of-the-pupil', 'Will of the Pupil', {
    effects: [rank('saves.will', 3), { target: 'degrees.saves.will', op: 'add', entry: { id: 'will-of-the-pupil', from: 'success', to: 'critical_success', text: 'When you roll a success on a Will save, you get a critical success instead.' } }],
  }),
  feature('legendary-spellcaster', 'Legendary Spellcaster', { effects: [rank('spellcasting.witch', 4)] }),
  // The slot is the table's; the text has its limits.
  feature('patrons-gift', "Patron's Gift", { effects: [{ target: 'abilities.automatic', op: 'add', entry: { id: 'patrons_gift', name: "Patron's Gift", printed: true } }] }),
];
