// The Wizard's arcane theses (Player Core p. 195) and the one school whose rules are its own text. Every other school's are
// read from print (schoolRules in pf2e/records.js).
import { HALF_LEVEL_MIN_1 } from '../../modules.js';
import { FAMILIAR_ABILITIES, spellList } from '../../rules.js';

const ability = (id, name, text) => ({ target: 'abilities.automatic', op: 'add', entry: { id, name, text } });
const FAMILIAR = { name: 'Familiar', entry_id: '15a1fa59-5c91-4e36-965d-db8c05a2c37d', game_id: '372ea947cdb0a74b282230be2ee5b91d', version: '1.0', book: 'Player Core', page: 201 };

const SLOT = (r) => `spellcasting.wizard.slots.${r}`;
const EXTRA = (r) => `spellcasting.wizard.curriculum_slots.${r}`;
// One of Spell Blending's trades: slots of your own and of the school's extra ones, of a rank, for more of a node.
const trade = (from, own, extra, to, gain) => ({ id: `rank_${from}${extra ? '_curriculum' : ''}`, name: `Rank ${from}${extra ? (own ? ', one from the curriculum' : ', from the curriculum') : ''}`,
  when: { node: extra ? EXTRA(from) : SLOT(from), min: 0, off: `you don't have ${extra ? `an extra rank ${from} slot from your school` : `enough rank ${from} slots`} to trade` },
  effects: [...(own ? [{ target: SLOT(from), value: -own }] : []), ...(extra ? [{ target: EXTRA(from), value: -1 }] : []), { target: to, value: gain }] });

export default [
  // Experimental Spellshaping: a daily feat "that has a level requirement of no more than half your level".
  { entry_id: '6f27b755-55d8-430e-a1d8-f2519d8f9252',
    nodes: { 'wizard.spellshape_level': { base: 0 } },
    effects: [{ target: 'wizard.spellshape_level', compute: HALF_LEVEL_MIN_1 }],
    choices: [
      { id: 'feat', level: 1, feat_kind: 'class', from: { type: 'feat', traits: ['spellshape', 'wizard'], level: { max: 1 } } },
      { id: 'daily-feat', level: 4, feat_kind: 'class', daily: true, from: { type: 'feat', traits: ['spellshape', 'wizard'], level: { max: { node: 'wizard.spellshape_level' } } } },
    ] },
  // Improved Familiar Attunement
  { entry_id: '19f0a504-4eea-479b-b49e-50b3d267abf0',
    grants: [{ id: 'familiar', level: 1, ref: FAMILIAR, feat_kind: 'class' }],
    effects: [...[1, 6, 12, 18].map((level) => ({ target: 'familiar.abilities', value: 1, level })), { target: 'abilities.automatic', op: 'remove', entry: { id: 'drain_bonded_item' } }, ability('drain_familiar', 'Drain Familiar', 'You store your magical energy in your familiar, rather than an item you own; you gain the Drain Familiar free action instead of Drain Bonded Item. Drain Familiar can be used any time an ability would allow you to use Drain Bonded Item and functions identically, except that you draw magic from your familiar instead of an item.')],
    nodes: FAMILIAR_ABILITIES },
  // Spell Blending: for each rank you can cast, up to one bonus slot, for two slots of a rank one or two lower; and one slot
  // for two cantrips. An option names the rank traded, _curriculum when one of its slots is the school's extra one. A trade of
  // slots you don't have leaves a rank below 0, and the option's when marks it. None uses or makes a 10th-rank
  // slot: "you can't use 10th-rank slots with abilities that give you more spell slots" (Archwizard's Spellcraft).
  { entry_id: '9bbeaae4-5a05-4f2d-a7e2-ef2a9f0a80e0',
    // The school's, declared here too: one without a curriculum has none, so its trades are marked, not left waiting.
    nodes: Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9].map((r) => [EXTRA(r), { base: 0 }])),
    choices: [
      ...[2, 3, 4, 5, 6, 7, 8, 9].map((r) => ({ id: `blend-${r}`, level: 2 * r - 1, daily: true, optional: true,
        options: [r - 2, r - 1].filter((from) => from > 0).flatMap((from) => [trade(from, 2, 0, SLOT(r), 1), trade(from, 1, 1, SLOT(r), 1)]) })),
      { id: 'blend-cantrips', level: 1, daily: true, optional: true,
        options: [1, 2, 3, 4, 5, 6, 7, 8, 9].flatMap((from) => [trade(from, 1, 0, 'spellcasting.wizard.cantrips', 2), trade(from, 0, 1, 'spellcasting.wizard.cantrips', 2)]) },
    ] },
  // Spell Substitution: changes no number.
  { entry_id: '5e794e73-5c31-44bc-91bc-16d21c39a506',
    effects: [ability('spell_substitution', 'Spell Substitution', 'You can spend 10 minutes to empty one of your prepared spell slots and prepare a different spell from your spellbook in its place. If you are interrupted during such a swap, the original spell remains prepared and can still be cast. You can try again to swap out the spell later, but you must start the process over again.')] },
  // Staff Nexus
  { entry_id: '6cd1d1cc-c7f8-45c1-aabb-3e83b59e6ac5',
    not_encoded: ['Staff Nexus: "You begin play with a makeshift staff of your own invention. It has the magical trait and contains one cantrip and one 1st-rank spell, both from your spellbook. During your daily preparations, you can expend one spell to grant the staff a number of charges equal to that spell\'s rank, which dissipate after 24 hours. While you are holding the staff, you can Cast the Spells it contains. The 1st-rank spell consumes 1 charge but the cantrip doesn\'t require charges." Not on the sheet',
      'Staff Nexus: "You can Craft your makeshift staff into any other type of magical staff for the new staff\'s usual cost, adding the two spells you originally chose to the staff you Craft. This staff gains charges from preparing it along with expended spells." Not on the sheet',
      'Staff Nexus: "At 8th level, you can expend two spells instead of one when preparing any staff, adding additional charges equal to the combined ranks of the expended spells. At 16th level, you can expend up to a total of three spells to add charges to the staff, adding additional charges equal to the combined ranks of all three spells." Not on the sheet'] },
  // School of Thassilonian Rune Magic, for runelords (archetype/runelord.js). The trait is ours, for the choice's filter.
  { entry_id: '35bf8c37-27a1-4324-a25a-285e7493c859', traits: ['runelord'], ends_with_parent: true },
  // School of Rooted Wisdom. Its branch goes with it when it's crossed out, as a sin does with the school above.
  { entry_id: '6d33fbcf-b291-46ab-98ab-53d149b1a22d', ends_with_parent: true },
  // School of Unified Magical Theory
  { entry_id: '89146c15-bdc0-47f3-beb6-42c0e8e4b75c',
    choices: [{ id: 'feat', level: 1, feat_kind: 'class', from: { type: 'feat', traits: ['wizard'], level: { max: 1 } } },
      { id: 'book-1', level: 1, adds: 'spellcasting.wizard.learned', from: { type: 'spell', any: spellList({ traits: ['arcane'] }), not_traits: ['cantrip', 'focus'], level: { min: 1, max: 1 }, access: ['uncommon', 'rare', 'unique'] } }],
    effects: [ability('unified_magical_theory', 'School of Unified Magical Theory', 'Instead of using Drain Bonded Item only once per day, you can use it once per day for each rank of spell you can cast, recalling a spell of that rank each time.')],
    not_encoded: ['School of Unified Magical Theory: "you don\'t have curriculum spells and can\'t benefit from abilities that specifically affect them." Not checked'] },
];
