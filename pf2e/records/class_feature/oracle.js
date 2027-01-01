// The Oracle's class features (in its class record, Player Core 2 pp. 130-134), as the Sorcerer's (class_feature/sorcerer.js).
const ORACLE = { name: 'Oracle', entry_id: 'db0ee9fa-2bac-4072-83f5-e2d912ded957', game_id: 'c60c24e9baef1df47375646ae7539dd1', version: '1.0', book: 'Player Core 2', page: 128 };
const feature = (id, name, rest = {}) => ({ id: `pf2e:class-feature:oracle:${id}`, name, type: 'class_feature', class: ORACLE, feature: name, ...rest });
const rank = (n, value) => ({ target: `rank.${n}`, op: 'rank', value });
const says = (id, name, text) => ({ target: 'abilities.automatic', op: 'add', entry: { id, name, text } });
const printed = (id, name) => ({ target: 'abilities.automatic', op: 'add', entry: { id, name, printed: true } });
const degree = (id, from, to, text) => ({ target: 'degrees.saves.will', op: 'add', entry: { id, from, to, text } });
const SUCCESS = 'When you roll a success on a Will save, you get a critical success instead.';
const LEARNED = 'spellcasting.oracle.learned';
const CANTRIP_PICKS = 'spellcasting.oracle.cantrip_picks';
const ASK = ['uncommon', 'rare', 'unique'];
// On the divine list, or one Divine Access added.
const OURS = { type: 'spell', traits: ['divine'] };
const learn = (id, level, count, r) => ({ id, level, count, adds: { list: LEARNED, rank: r }, from: { ...OURS, not_traits: ['cantrip', 'focus'], level: { min: 1, max: r }, access: ASK } });
const CURSE = 'pf2e:class-feature:oracle:oracular-curse';
const limit = (value, rest = {}) => ({ target: 'cursebound.max', value, bonus_type: 'cursebound_max', ...rest });

export default [
  // The numbers and slots are print's (pf2e/records.js, spellRules).
  feature('oracle-spellcasting', 'Oracle Spellcasting'),
  // As Archives of Nethys' current Oracle page words it: "you learn three 1st-rank divine spells of your choice and five divine cantrips of your choice ... At 2nd
  // level, you select another 1st-rank spell; at 3rd level, you select three 2nd-rank spells, and so on." That's one for each slot in the table. The book's first
  // printing and pfsrd2-data (c2eb25020a) have the older "two" (pm-521-studios). The mystery's granted spells are on top.
  feature('spell-repertoire', 'Spell Repertoire', {
    nodes: { [LEARNED]: { list: true }, [CANTRIP_PICKS]: { base: 0 } },
    effects: [{ target: CANTRIP_PICKS, from: 'spellcasting.oracle.cantrips' }],
    choices: [
      { id: 'repertoire-cantrips', level: 1, count: { node: CANTRIP_PICKS }, adds: LEARNED, from: { type: 'spell', traits: ['divine', 'cantrip'], not_traits: ['focus'], access: ASK } },
      ...Array.from({ length: 18 }, (_, i) => i + 1).map((l) => learn(`repertoire-level-${l}`, l, l % 2 ? 3 : 1, Math.ceil(l / 2))),
    ],
  }),
  feature('mystery', 'Mystery', {
    nodes: { 'oracle.domains': { list: true } },
    choices: [{ id: 'mystery', level: 1, from: { type: 'subclass', class: 'oracle', kind: 'mystery', access: ASK } }],
    grants: [{ id: 'oracular-curse', level: 1, ref: { id: 'pf2e:class-feature:oracle:oracular-curse' } }],
    effects: [says('revelation_refocus', 'Refocus (Revelation Spells)', 'You can regain 1 Focus Point by spending 10 minutes using the Refocus activity to search for omens in a way befitting your mystery, like gazing into a fire, throwing bones and seeing how they fall, or meditating to hear the voices of those who came before you.')],
  }),
  // A part of Mystery in print, and a record of its own so that it can be crossed out: that lifts the whole curse (play() in pf2e/character.js). The app keeps
  // the value you have now, as it does Focus Points.
  feature('oracular-curse', 'Oracular Curse', { effects: [limit(2),
    says('oracular_curse', 'Oracular Curse', 'Immediately after the first time you use a cursebound ability, you become cursebound 1, and if you use a cursebound ability while you are already cursebound, you increase the value of your cursebound condition by 1 after the ability resolves. Your cursebound condition can’t increase beyond cursebound 2 (3 from 11th level, 4 from 17th), and you can’t use a cursebound ability if you are already at your maximum. The effects of being cursebound are cumulative as your curse progresses. You remain cursebound until you Refocus, which reduces your cursebound condition by 1 in addition to restoring a Focus Point. You cannot mitigate, reduce, or remove the effects of your curse or any ability with the cursebound trait by any means other than Refocusing. For example, if a cursebound effect makes creatures concealed from you, you can’t negate that concealed condition through a magic item or spell, such as sure strike (though you would still benefit from the other effects of that item or spell). Likewise, cleanse affliction and similar abilities don’t affect your curse at all. The effects of any cursebound ability end when you Refocus and remove the cursebound condition.')] }),
  // One for each rank you have, a granted spell included; a 10th-rank one can only go lower.
  feature('signature-spells', 'Signature Spells', {
    choices: Array.from({ length: 10 }, (_, i) => i + 1).map((r) => ({ id: `signature-${r}`, level: Math.max(3, 2 * r - 1), signature: true, from: { list: LEARNED, level: { min: r, max: r }, not_traits: ['cantrip'] } })),
  }),
  feature('expert-spellcaster', 'Expert Spellcaster', { effects: [rank('spellcasting.oracle', 2)] }),
  feature('mysterious-resolve', 'Mysterious Resolve', { effects: [rank('saves.will', 3), degree('mysterious-resolve', 'success', 'critical_success', SUCCESS)] }),
  feature('magical-fortitude', 'Magical Fortitude', { effects: [rank('saves.fortitude', 2)] }),
  // Only the deity's spells come with it: it's no deity of yours. A spell of a rank you can't cast yet is picked once you can.
  feature('divine-access', 'Divine Access', {
    nodes: { 'oracle.top_rank': { base: 6 } }, effects: [13, 15, 17].map((level) => ({ target: 'oracle.top_rank', value: 1, level })),
    choices: [
      { id: 'deity', level: 11, from: { type: 'deity', any_trait: { list: 'oracle.domains', of: 'domains', empty: 'choose a mystery first', off: 'grants none of your mystery’s domains' } }, entry_only: ['deity.spells'], text: 'Choose one deity who grants one of your mystery’s granted domains.' },
      { id: 'spells', level: 11, count: 3, optional: true, adds: { list: LEARNED, rank: 'own' }, from: { type: 'spell', not_traits: ['cantrip', 'focus'], on_list: { list: 'deity.spells', only: true, off: 'not a spell that deity grants' }, level: { max: { node: 'oracle.top_rank' } } },
        text: 'Add up to three cleric spells of your choice granted by that deity to your spell list, and to your spell repertoire as soon as you can cast spells of the appropriate rank.' },
    ],
  }),
  feature('major-curse', 'Major Curse', { effects: [limit(3, { if_on: [CURSE] })] }),
  feature('oracular-senses', 'Oracular Senses', { effects: [rank('perception', 2)] }),
  feature('weapon-expertise', 'Weapon Expertise', { effects: [rank('weapons.simple', 2), rank('weapons.unarmed', 2)] }),
  feature('light-armor-expertise', 'Light Armor Expertise', { effects: [rank('armor.light', 2), rank('armor.unarmored', 2)] }),
  feature('premonitions-reflexes', 'Premonition’s Reflexes', { effects: [rank('saves.reflex', 2)] }),
  feature('weapon-specialization', 'Weapon Specialization', { effects: [{ target: 'weapon_specialization', op: 'rank', value: 1 }] }),
  feature('master-spellcaster', 'Master Spellcaster', { effects: [rank('spellcasting.oracle', 3)] }),
  feature('extreme-curse', 'Extreme Curse', { effects: [limit(4, { if_on: [CURSE] })] }),
  feature('greater-mysterious-resolve', 'Greater Mysterious Resolve', { effects: [rank('saves.will', 4), degree('greater-mysterious-resolve', 'critical_failure', 'failure', 'When you roll a critical failure on a Will save, you get a failure instead.'),
    says('greater_mysterious_resolve', 'Greater Mysterious Resolve', 'When you fail a Will save against a damaging effect, you take half damage.')] }),
  feature('legendary-spellcaster', 'Legendary Spellcaster', { effects: [rank('spellcasting.oracle', 4)] }),
  // Two spells for its one slot, which is the table's; the text has the slot's limits.
  feature('oracular-clarity', 'Oracular Clarity', { choices: [{ ...learn('repertoire-level-19', 19, 2, 10), from: { ...OURS, not_traits: ['cantrip', 'focus'], level: { min: 10, max: 10 }, access: ASK } }], effects: [printed('oracular_clarity', 'Oracular Clarity')] }),
];
