// The Wizard's class features (in its class record, Player Core p. 192), as the Fighter's (class_feature/fighter.js).
import { WHEN_ELEMENTALIST, UNLESS_ELEMENTALIST, spellCollection, spellList } from '../../rules.js';

const WIZARD = { name: 'Wizard', entry_id: '94e5a738-8fdf-490d-9fa2-b5b381132730', game_id: '3751b83a465a39c13fc790ab2063a8b3', version: '1.0', book: 'Player Core', page: 192 };
const feature = (id, name, rest = {}) => ({ id: `pf2e:class-feature:wizard:${id}`, name, type: 'class_feature', class: WIZARD, feature: name, ...rest });
const rank = (n, value) => ({ target: `rank.${n}`, op: 'rank', value });
const ability = (id, name, text) => ({ target: 'abilities.automatic', op: 'add', entry: { id, name, text } });
const subclass = (id, kind) => ({ choices: [{ id, level: 1, from: { type: 'subclass', class: 'wizard', kind } }] });

const LEARNED = 'spellcasting.wizard.learned';
const ARCANE = { any: spellList({ traits: ['arcane'] }) };
const SPELL = { ...ARCANE, not_traits: ['cantrip', 'focus'] };
const book = (id, level, rest, from) => ({ id, level, ...rest, adds: LEARNED, from: { type: 'spell', not_traits: ['focus'], ...from, access: ['uncommon', 'rare', 'unique'] } });

// "If you're a wizard, you can either choose to be a universalist or to follow an arcane school dedicated to one element from your elemental
// philosophy" (Rage of Elements p. 58; subclass/elemental_schools.js).
const SCHOOLS = [{ when: { ...UNLESS_ELEMENTALIST, off: "an elementalist's school is an element of its philosophy, or Unified Magical Theory" }, not_traits: ['runelord', 'elemental_school'] },
  { traits: ['runelord'], on_list: { list: 'wizard.runelord', off: 'for runelords' } },
  { when: WHEN_ELEMENTALIST, names: ['School of Unified Magical Theory', 'Universalist'] }, { when: WHEN_ELEMENTALIST, traits: ['elemental_school'], any_trait: { list: 'spells.elements' } }];

const COLLECTION = spellCollection('wizard', { list: LEARNED, not_traits: ['cantrip'] });

export default [
  // The numbers and slots are print's (pf2e/records.js, spellRules).
  // The spellbook (p. 194) is a list, so a spell from anywhere can be prepared; the school adds its curriculum's (records.js).
  feature('wizard-spellcasting', 'Wizard Spellcasting', {
    nodes: { [LEARNED]: { list: true }, ...COLLECTION.nodes }, effects: COLLECTION.effects,
    choices: [
      book('book-cantrips', 1, { count: 10 }, { any: spellList({ traits: ['arcane', 'cantrip'] }), traits: ['cantrip'] }),
      book('book-1', 1, { count: 5 }, { ...SPELL, level: { min: 1, max: 1 } }),
      ...Array.from({ length: 19 }, (_, i) => i + 2).map((l) => book(`book-level-${l}`, l, { count: 2 }, { ...SPELL, level: { min: 1, max: Math.ceil(l / 2) } })),
      // Learn a Spell: as many as you like, of any rank; "You can gain access to a new spell of your tradition" by it, so an
      // uncommon one doesn't ask.
      { id: 'learned', level: 1, count: null, optional: true, adds: LEARNED, from: { type: 'spell', ...ARCANE, not_traits: ['focus'] } },
      { id: 'prepare-cantrips', level: 1, daily: true, count: { node: 'spellcasting.wizard.cantrips' }, prepares: { class: 'wizard', cantrips: true }, from: { list: LEARNED, traits: ['cantrip'] } },
      ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((r) => ({ id: `prepare-${r}`, level: 2 * r - 1, daily: true, count: { node: `spellcasting.wizard.slots.${r}` }, prepares: { class: 'wizard', rank: r }, from: { list: LEARNED, level: { max: r }, not_traits: ['cantrip'] } })),
      ...COLLECTION.choices,
    ],
  }),
  feature('arcane-thesis', 'Arcane Thesis', subclass('thesis', 'arcane_thesis')),
  // The School of Thassilonian Rune Magic is a runelord's (archetype/runelord.js), whose fix fills it in, so nothing here puts it on the list.
  feature('arcane-school', 'Arcane School', {
    nodes: { 'wizard.runelord': { list: true } },
    choices: [{ id: 'school', level: 1, from: { type: 'subclass', class: 'wizard', kind: 'arcane_school', any: SCHOOLS } }],
  }),
  feature('arcane-bond', 'Arcane Bond', {
    effects: [ability('drain_bonded_item', 'Drain Bonded Item', "Free action, once per day. Requirements: Your bonded item is on your person. You expend the magical power stored in your bonded item. During the current turn, you can cast one spell you prepared today and already cast, without spending a spell slot. You must still Cast the Spell and meet the spell's other requirements.")],
  }),
  feature('reflex-expertise', 'Reflex Expertise', { effects: [rank('saves.reflex', 2)] }),
  feature('expert-spellcaster', 'Expert Spellcaster', { effects: [rank('spellcasting.wizard', 2)] }),
  feature('magical-fortitude', 'Magical Fortitude', { effects: [rank('saves.fortitude', 2)] }),
  feature('perception-expertise', 'Perception Expertise', { effects: [rank('perception', 2)] }),
  feature('weapon-expertise', 'Weapon Expertise', { effects: [rank('weapons.simple', 2), rank('weapons.unarmed', 2)] }),
  feature('defensive-robes', 'Defensive Robes', { effects: [rank('armor.unarmored', 2)] }),
  feature('weapon-specialization', 'Weapon Specialization', { effects: [{ target: 'weapon_specialization', op: 'rank', value: 1 }] }),
  feature('master-spellcaster', 'Master Spellcaster', { effects: [rank('spellcasting.wizard', 3)] }),
  feature('prodigious-will', 'Prodigious Will', {
    effects: [rank('saves.will', 3), { target: 'degrees.saves.will', op: 'add', entry: { id: 'prodigious-will', from: 'success', to: 'critical_success', text: 'When you roll a success at a Will save, you get a critical success instead.' } }],
  }),
  // The slot is the table's; the text has its limits.
  feature('archwizards-spellcraft', "Archwizard's Spellcraft", { effects: [{ target: 'abilities.automatic', op: 'add', entry: { id: 'archwizards_spellcraft', name: "Archwizard's Spellcraft", printed: true } }] }),
  feature('legendary-spellcaster', 'Legendary Spellcaster', { effects: [rank('spellcasting.wizard', 4)] }),
];
