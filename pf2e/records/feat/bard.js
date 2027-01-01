// Bard feats, levels 1 to 10 (Player Core pp. 100-105; Howl of the Wild p. 65, fc82.42, fc82.99). Each was read in full; those that need
// nothing on the sheet are in review/no_rules.js, and Cantrip Expansion is in feat/wizard.js.
import { BY_RANK, UNTRAINED_LEVEL } from '../../modules.js';
import { SKILL_ATTRIBUTES } from '../../rules.js';

const LEARNED = 'spellcasting.bard.learned';
const BOOK = 'spellcasting.bard.book';
// As class_feature/bard.js's compositions.
const gives = (entry_id, id, name, aonid, rest) => ({ entry_id, effects: [{ target: 'spells.focus', op: 'add', entry: { id: `bard:${id}`, name, aonid, class: 'bard', block: 'Bard Composition Spells', ...rest } }] });
const cantrip = { cantrip: true };
const says = (id, name, text) => ({ target: 'abilities.automatic', op: 'add', entry: { id, name, text } });
// Well-Versed's, which Educate Allies raises.
const VERSED = 'auditory, illusion, linguistic, sonic, or visual effects';

export default [
  gives('34d7ed68-10f8-4540-97e5-56fc8e07c4f4', 'hymn_of_healing', 'hymn of healing', 1768),
  gives('f1f2cf2e-7d71-4af1-99a8-83f203cdd030', 'lingering_composition', 'lingering composition', 1769),
  gives('a1778390-3bc9-4cab-b67b-9159c091c87f', 'loremasters_etude', "loremaster's etude", 1770),
  gives('57bfacd1-9609-4001-a420-23330b60cb94', 'rallying_anthem', 'rallying anthem', 1773, cantrip),
  gives('2cc6a2ba-f77a-4bd4-8d8d-7eeff5c6d989', 'song_of_strength', 'song of strength', 1775, cantrip),
  gives('61def10f-b5ec-480e-9728-22bc61724199', 'triple_time', 'triple time', 1778, cantrip),
  gives('27c6f0f7-7f96-4dab-a039-0c4993673789', 'uplifting_overture', 'uplifting overture', 1779, cantrip),
  // Bardic Lore, p. 100. A rank can't follow another rank, so with legendary Occultism the number has expert's 2 more.
  { entry_id: '0870295e-c5d7-4a46-ad2e-9cbe5bbe05fe',
    effects: [{ target: 'rank.skills.bardic_lore', op: 'rank', value: 1, new: 'skill', fixed: "Bardic Lore's rank can't be increased by any other means" },
      { target: 'skills.bardic_lore', compute: BY_RANK, args: { rank: 'rank.skills.occultism', by: [0, 0, 0, 0, 2] } },
      { target: 'abilities.automatic', op: 'add', entry: { id: 'bardic_lore', name: 'Bardic Lore', text: 'Bardic Lore can be used only to Recall Knowledge, but on any topic.' } }],
    not_encoded: ['Bardic Lore: "If you have legendary proficiency in Occultism, you gain expert proficiency in Bardic Lore". The sheet adds the 2 to its modifier, and still shows its rank as trained'] },
  // Multifarious Muse, p. 101: each muse has one 1st-level feat that requires it, so the feat says which muse. Your own muse's is
  // one you have, so it's repeated.
  { entry_id: '3eb28e24-dd4d-4c5e-8f2f-5fdd32af6bca', repeatable: true,
    choices: [{ id: 'feat', level: 1, feat_kind: 'class', from: { type: 'feat', names: ['Bardic Lore', 'Lingering Composition', 'Versatile Performance', 'Martial Performance', 'Zoophonic Communication'] } }] },
  // Esoteric Polymath, p. 101. The repertoire's spells are in the book by rule, so they aren't copied to it. "any one spell" is
  // one pick over two choices.
  { entry_id: '425dea19-5dd4-450f-add5-863a771b6b26',
    nodes: { [BOOK]: { list: true }, 'feat.{app}.daily': { base: 1 }, 'feat.{app}.top_rank': { base: 1 } },
    effects: [3, 5, 7, 9, 11, 13, 15, 17, 19].map((level) => ({ target: 'feat.{app}.top_rank', value: 1, level })),
    choices: [
      { id: 'book', level: 1, optional: true, count: null, adds: BOOK, from: { type: 'spell', traits: ['occult'], not_traits: ['focus'] } },
      { id: 'polymath-signature', level: 1, optional: true, daily: true, pool: 'feat.{app}.daily', signature: true, from: { list: LEARNED, not_traits: ['cantrip'] } },
      { id: 'polymath-spell', level: 1, optional: true, daily: true, pool: 'feat.{app}.daily', adds: { list: LEARNED, rank: 'own', unranked: 'cantrip' },
        from: { type: 'spell', not_traits: ['focus'], level: { max: { node: 'feat.{app}.top_rank' } }, not_on_list: { list: LEARNED, off: "already in your repertoire: choose it as the day's signature spell" }, on_list: { list: BOOK, off: 'not in your book of occult spells' } } },
    ],
    not_encoded: ['Esoteric Polymath: "If it isn’t in your repertoire, treat it as though it were until your next daily preparations." Print gives no rank for that spell. The sheet uses its own rank; ask your GM'] },
  // Ritual Researcher, p. 103.
  { entry_id: '4d6d3b97-6c3b-479a-b37a-423ab7e7ec7d', not_encoded: ['Ritual Researcher: "You gain a +2 circumstance bonus to all primary and secondary checks you attempt as part of casting a ritual." Not on the sheet'] },
  // Well-Versed, p. 101.
  { entry_id: '536fdad1-bd59-4c2c-b052-13b3e5101947',
    effects: ['fortitude', 'reflex', 'will'].map((s) => ({ target: `saves.${s}`, value: 1, bonus_type: 'circumstance', against: VERSED })) },
  // Levels 6 to 10 (fc82.99): the composition spells first.
  gives('b2091520-c0a1-434e-9ba2-41cb033d2c49', 'dirge_of_doom', 'dirge of doom', 1764, cantrip),
  gives('2bbb1074-bd16-44b5-b01a-950084b6ac9a', 'song_of_marching', 'song of marching', 1774, cantrip),
  gives('cbc397bd-d2f0-470b-8169-ae960d372284', 'fortissimo_composition', 'fortissimo composition', 1766),
  gives('f69f5be5-783c-45b4-83f8-1b9a70640ac7', 'house_of_imaginary_walls', 'house of imaginary walls', 1767, cantrip),
  gives('864740e5-b385-46a1-be5e-a4dee5e4ab62', 'ode_to_ouroboros', 'ode to ouroboros', 1771),
  gives('62fdee85-bf5d-48e3-999b-dc54ee78a246', 'symphony_of_the_unfettered_heart', 'symphony of the unfettered heart', 1777),
  // Assured Knowledge, p. 103.
  { entry_id: '4d9bcd88-4db8-4cf4-9378-6c741c651465', effects: [says('assured_knowledge', 'Assured Knowledge', 'Whenever you Recall Knowledge using any skill (including Bardic Lore), you can forgo rolling your check to instead receive a result of 10 + your proficiency bonus (don’t apply any other bonuses, penalties, or modifiers). As long as you are an expert in a skill, you meet the prerequisites for the Automatic Knowledge skill feat for that skill, even if you don’t have the Assurance feat for that skill.')] },
  // Educate Allies, p. 103: "your personal circumstance bonus from Well-Versed also increases to +2".
  { entry_id: '219f43e4-a8d2-4684-8923-bc47f69dcda2',
    effects: ['fortitude', 'reflex', 'will'].map((s) => ({ target: `saves.${s}`, value: 2, bonus_type: 'circumstance', situation: `against ${VERSED}, after Educate Allies` })) },
  // Eclectic Skill, p. 104.
  { entry_id: '608b7d26-d17c-42ce-b04f-7e905f551751',
    effects: [...Object.keys(SKILL_ATTRIBUTES).map((s) => ({ target: `skills.${s}`, compute: UNTRAINED_LEVEL, args: { rank: `rank.skills.${s}` }, bonus_type: 'untrained' })),
      says('eclectic_skill', 'Eclectic Skill', 'You can attempt any skill check that normally requires you to be trained, even if you are untrained. If you have legendary proficiency in Occultism, you can attempt any skill check that normally requires you to have expert proficiency, even if untrained or trained.')] },
  // Soulsight, p. 105, the Sorcerer's too.
  { entry_id: 'dcbc13d0-8df7-4b1e-b013-9fe62a72908e', effects: [{ target: 'senses', op: 'add', entry: { id: 'spiritsense', name: 'Spiritsense', acuity: 'imprecise', range: 60 } }] },
];
