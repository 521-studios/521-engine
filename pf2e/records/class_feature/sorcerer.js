// The Sorcerer's class features (in its class record, Player Core 2 pp. 146-149), as the Bard's (class_feature/bard.js).
import { spellList } from '../../rules.js';

const SORCERER = { name: 'Sorcerer', entry_id: '86c6b11b-b63c-4795-bac1-477a220d8b29', game_id: 'eb53e67889d232341cc83b053ba21e23', version: '1.0', book: 'Player Core 2', page: 144 };
const feature = (id, name, rest = {}) => ({ id: `pf2e:class-feature:sorcerer:${id}`, name, type: 'class_feature', class: SORCERER, feature: name, ...rest });
const rank = (n, value) => ({ target: `rank.${n}`, op: 'rank', value });
const printed = (id, name) => ({ target: 'abilities.automatic', op: 'add', entry: { id, name, printed: true } });
const LEARNED = 'spellcasting.sorcerer.learned';
const TRADITION = 'spellcasting.sorcerer.tradition';
const CANTRIP_PICKS = 'spellcasting.sorcerer.cantrip_picks';
const ASK = ['uncommon', 'rare', 'unique'];
// A spell of the bloodline's tradition, which the bloodline puts on that list.
const OURS = { type: 'spell', any: spellList({ any_trait: { list: TRADITION, empty: 'choose a bloodline first, and its exemplar if it has one' } }) };
const learn = (id, level, count, r) => ({ id, level, count, adds: { list: LEARNED, rank: r }, from: { ...OURS, not_traits: ['cantrip', 'focus'], level: { min: 1, max: r }, access: ASK } });

export default [
  // An uncommon bloodline (Phoenix) is the GM's to allow.
  feature('bloodline', 'Bloodline', { nodes: { [TRADITION]: { list: true } },
    // P. 149, "Reading a Bloodline Entry"; the bloodline's own effect is beside it (bloodlineRules).
    effects: [{ target: 'abilities.automatic', op: 'add', entry: { id: 'blood_magic', name: 'Blood Magic', text: 'Whenever you cast a bloodline spell using a Focus Point or a sorcerous gift spell using a spell slot, you choose one blood magic effect you know to benefit from. If the blood magic effect offers a choice, make it before resolving the spell. The blood magic effect occurs after resolving any checks for the spell’s initial effects and, against a foe, applies only if the spell is a successful attack or the foe fails its saving throw. If the spell has an area, you must designate yourself or one target in the area when you cast the spell to be the target of the blood magic effect. All references to spell rank refer to the rank of the spell you cast. You can typically only benefit from one blood magic effect at a time, though some feats and abilities may change this.' } },
      { target: 'abilities.automatic', op: 'add', entry: { id: 'bloodline_refocus', name: 'Refocus (Bloodline)', text: 'Unlike other characters, you don’t need to do anything specific to Refocus, as the power flowing through your veins naturally replenishes your focus pool.' } }],
    choices: [{ id: 'bloodline', level: 1, from: { type: 'subclass', class: 'sorcerer', kind: 'bloodline', access: ASK } }] }),
  // The numbers and slots are print's (pf2e/records.js, spellRules).
  feature('sorcerer-spellcasting', 'Sorcerer Spellcasting'),
  // A spell for each slot the table gives, as the Bard's. The bloodline's gift is the first of each new rank and one of the table's cantrips,
  // so those are one fewer to pick. Swapping one is changing its pick; a gift can't be swapped.
  feature('spell-repertoire', 'Spell Repertoire', {
    nodes: { [LEARNED]: { list: true }, [CANTRIP_PICKS]: { base: -1 } },
    effects: [{ target: CANTRIP_PICKS, from: 'spellcasting.sorcerer.cantrips' }],
    choices: [
      { id: 'repertoire-cantrips', level: 1, count: { node: CANTRIP_PICKS }, adds: LEARNED, from: { ...OURS, traits: ['cantrip'], not_traits: ['focus'], access: ASK } },
      ...Array.from({ length: 18 }, (_, i) => i + 1).map((l) => learn(`repertoire-level-${l}`, l, l % 2 ? 2 : 1, Math.ceil(l / 2))),
    ],
  }),
  feature('sorcerous-potency', 'Sorcerous Potency', { effects: [printed('sorcerous_potency', 'Sorcerous Potency')] }),
  // One for each rank you have, a gift included; a 10th-rank one can only go lower.
  feature('signature-spells', 'Signature Spells', {
    choices: Array.from({ length: 10 }, (_, i) => i + 1).map((r) => ({ id: `signature-${r}`, level: Math.max(3, 2 * r - 1), signature: true, distinct: 'sorcerer-signature', from: { list: LEARNED, level: { min: r, max: r }, not_traits: ['cantrip'] } })),
  }),
  feature('magical-fortitude', 'Magical Fortitude', { effects: [rank('saves.fortitude', 2)] }),
  feature('expert-spellcaster', 'Expert Spellcaster', { effects: [rank('spellcasting.sorcerer', 2)] }),
  feature('reflex-expertise', 'Reflex Expertise', { effects: [rank('saves.reflex', 2)] }),
  feature('perception-expertise', 'Perception Expertise', { effects: [rank('perception', 2)] }),
  feature('weapon-expertise', 'Weapon Expertise', { effects: [rank('weapons.simple', 2), rank('weapons.unarmed', 2)] }),
  feature('defensive-robes', 'Defensive Robes', { effects: [rank('armor.unarmored', 2)] }),
  feature('weapon-specialization', 'Weapon Specialization', { effects: [{ target: 'weapon_specialization', op: 'rank', value: 1 }] }),
  feature('master-spellcaster', 'Master Spellcaster', { effects: [rank('spellcasting.sorcerer', 3)] }),
  feature('majestic-will', 'Majestic Will', { effects: [rank('saves.will', 3),
    { target: 'degrees.saves.will', op: 'add', entry: { id: 'majestic-will', from: 'success', to: 'critical_success', text: 'When you roll a success on a Will save, you get a critical success instead.' } }] }),
  // Two spells for its one slot, which is the table's; the text has the slot's limits.
  feature('bloodline-paragon', 'Bloodline Paragon', { choices: [learn('repertoire-level-19', 19, 2, 10)], effects: [printed('bloodline_paragon', 'Bloodline Paragon')] }),
  feature('legendary-spellcaster', 'Legendary Spellcaster', { effects: [rank('spellcasting.sorcerer', 4)] }),
];
