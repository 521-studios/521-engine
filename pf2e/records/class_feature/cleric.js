// The Cleric's class features (in its class record, Player Core p. 108), as the Wizard's (class_feature/wizard.js).
import { SKILL_ATTRIBUTES, spellCollection } from '../../rules.js';

const CLERIC = { name: 'Cleric', entry_id: '4edaa52d-92a0-45d9-8ad2-095324a2b43f', game_id: '9862df49d0a33cb2148cf72a9ef8a25f', version: '1.0', book: 'Player Core', page: 108 };
const feature = (id, name, rest = {}) => ({ id: `pf2e:class-feature:cleric:${id}`, name, type: 'class_feature', class: CLERIC, feature: name, ...rest });
const rank = (n, value) => ({ target: `rank.${n}`, op: 'rank', value });
const LEARNED = 'spellcasting.cleric.learned';
const ASK = ['uncommon', 'rare', 'unique'];
// "from the common spells on the divine spell list or from other divine spells to which you gain access and learn via
// Learn a Spell", and the deity's, "just like you can any spell on the divine spell list", each once you can prepare its rank.
const SPELLS = { type: 'spell', not_traits: ['cantrip', 'focus'], any: [{ traits: ['divine'], access: ASK }, { on_list: { list: 'deity.spells', only: true } }, { on_list: { list: LEARNED, only: true } }] };
const COLLECTION = spellCollection('cleric', SPELLS);
const prepare = (r) => ({ id: `prepare-${r}`, level: 2 * r - 1, daily: true, count: { node: `spellcasting.cleric.slots.${r}` }, prepares: { class: 'cleric', rank: r },
  from: { ...SPELLS, level: { max: r } } });
const font = (id, aonid) => ({ id, effects: [{ target: 'deity.font', op: 'add', entry: { id, name: id, aonid } }] });

export default [
  // The deity's own record gives the skill and the weapon; the skill is one this class trains, so one you had already
  // gives another pick (Player Core p. 92).
  feature('deity', 'Deity', {
    choices: [{ id: 'deity', level: 1, from: { type: 'deity' } }],
    effects: Object.keys(SKILL_ATTRIBUTES).flatMap((s) => ['skills.class_trains', 'class.cleric.trains'].map((n) => ({ target: `${n}.${s}`, from: `deity.trains.${s}` }))),
    not_encoded: ['Deity: "If the favored weapon is uncommon, you also get access to that weapon." Not checked'],
  }),
  // No spellbook: the whole divine list. The numbers and slots are print's (pf2e/records.js, spellRules).
  feature('cleric-spellcasting', 'Cleric Spellcasting', {
    nodes: { [LEARNED]: { list: true }, ...COLLECTION.nodes }, effects: COLLECTION.effects,
    choices: [
      { id: 'learned', level: 1, count: null, optional: true, adds: LEARNED, from: { type: 'spell', traits: ['divine'], not_traits: ['focus'] } },
      { id: 'prepare-cantrips', level: 1, daily: true, count: { node: 'spellcasting.cleric.cantrips' }, prepares: { class: 'cleric', cantrips: true },
        from: { type: 'spell', traits: ['cantrip'], not_traits: ['focus'], any: [{ traits: ['divine'], access: ASK }, { on_list: { list: LEARNED, only: true } }] } },
      ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(prepare), ...COLLECTION.choices,
    ],
  }),
  // Its slots are at your highest rank, never 10th (Miraculous Spell), and hold only the font's spell, so nothing is picked
  // for them: character.js writes the spell with their number.
  feature('divine-font', 'Divine Font', {
    nodes: { 'spellcasting.cleric.font_slots': { base: 0 }, 'cleric.battle_font': { base: 0 } },
    choices: [{ id: 'font', level: 1, count: { node: 'deity.font_choices' }, options: [font('heal', 1554), font('harm', 1552)] }],
    effects: [{ target: 'spellcasting.cleric.font_slots', value: 4 }, ...[5, 15].map((level) => ({ target: 'spellcasting.cleric.font_slots', value: 1, level }))],
  }),
  // The battle creed is a Battle Harbinger's (archetype/battle_harbinger.js).
  feature('doctrine', 'Doctrine', {
    nodes: { 'cleric.battle_harbinger': { list: true } },
    choices: [{ id: 'doctrine', level: 1, from: { type: 'subclass', class: 'cleric', kind: 'doctrine', any: [{ not_traits: ['battle_harbinger'] }, { on_list: { list: 'cleric.battle_harbinger', off: 'for Battle Harbingers' } }] } }],
  }),
  feature('perception-expertise', 'Perception Expertise', { effects: [rank('perception', 2)] }),
  feature('resolute-faith', 'Resolute Faith', {
    effects: [rank('saves.will', 3), { target: 'degrees.saves.will', op: 'add', entry: { id: 'resolute-faith', from: 'success', to: 'critical_success', text: 'When you roll a success at a Will save, you get a critical success instead.' } }],
  }),
  feature('reflex-expertise', 'Reflex Expertise', { effects: [rank('saves.reflex', 2)] }),
  feature('divine-defense', 'Divine Defense', { effects: [rank('armor.unarmored', 2)] }),
  feature('weapon-specialization', 'Weapon Specialization', { effects: [{ target: 'weapon_specialization', op: 'rank', value: 1 }] }),
  // The slot is the table's; the text has its limits.
  feature('miraculous-spell', 'Miraculous Spell', { effects: [{ target: 'abilities.automatic', op: 'add', entry: { id: 'miraculous_spell', name: 'Miraculous Spell', printed: true } }] }),
];
