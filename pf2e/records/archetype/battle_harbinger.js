// The Battle Harbinger, a Cleric's class archetype (Divine Mysteries p. 272, fc82.66), as the Vindicator (vindicator.js). What its creed gives is
// on the creed (subclass/cleric.js).
import { ALREADY_TRAINED, BY_RANK } from '../../modules.js';

const ref = (name, entry_id, game_id, page) => ({ name, entry_id, game_id, version: '1.0', book: 'Divine Mysteries', page });
const TRAIN = { target: 'rank.skills.{pick}', op: 'rank', value: 1 };
const SLOTS = (r) => `spellcasting.cleric.slots.${r}`;
const RANKS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const slot = (r, value, level) => ({ target: SLOTS(r), value, level });
// Battle Harbinger Spells per Day: two slots of each of your two highest ranks. The 1st and 2nd ranks come one at a time.
const table = RANKS.flatMap((r) => [...(r < 3 ? [slot(r, 1, 2 * r - 1), slot(r, 1, 2 * r)] : [slot(r, 2, 2 * r - 1)]), ...(r < 8 ? [slot(r, -2, 2 * r + 3)] : [])]);
const aura = (id, aonid) => ({ target: 'deity.font', op: 'add', entry: { id, name: id, aonid } });
const ENHANCED = 'cleric.aura_enhancement';

export default [
  { entry_id: '4a2644f6-a7b6-437f-a2f4-23613abf01a2', ends_with_parent: true,
    drops: [
      { name: 'Spell slots', effects: [...RANKS, 10].map(SLOTS) },
      { name: 'Divine font', at: 'deity/deity', effects: ['deity.font'] }, { name: 'Divine font', grant: 'divine-font', choice: 'font' },
      { name: 'Resolute Faith', grant: 'resolute-faith' }, { name: 'Miraculous Spell', grant: 'miraculous-spell' },
    ],
    // "Instead of choosing a doctrine, you follow the battle creed", and the dedication "as your 2nd-level class feat".
    fixes: [
      { id: 'creed', slot: 'doctrine/doctrine', ref: ref('Battle Creed', 'a4800303-2771-4300-80a6-6f993fa2cd74', '6727dfaf7b1d17cefbfa860ece0ea4f4', 272) },
      { id: 'dedication', slot: 'cleric-feat-2', ref: ref('Battle Harbinger Dedication', '34921528-0860-46e9-8476-4a6c4fd56063', 'fdd937fd01fb593b61d4c7574c697b38', 274) },
    ],
    // The class's own, declared again for one someone puts on another class.
    nodes: { 'cleric.battle_harbinger': { list: true }, [ENHANCED]: { base: 0 }, ...Object.fromEntries(['cleric.battle_font', 'spellcasting.cleric.font_slots', ...RANKS.map(SLOTS)].map((n) => [n, { base: 0 }])) },
    choices: [{ id: 'prepare-font', level: 1, daily: true, pool: 'spellcasting.cleric.font_slots', prepares: { class: 'cleric', font: true }, text: 'You can prepare only bane or bless in these slots.',
      options: ['bane', 'bless', ...['benediction', 'malediction'].map((id) => ({ id, when: { node: ENHANCED, min: 1, off: 'only with Aura Enhancement' } }))] }],
    effects: [...table, aura('bane', 1447), aura('bless', 1451), { target: 'cleric.battle_font', value: 1 },
      { target: 'cleric.battle_harbinger', op: 'add', entry: { id: 'battle_creed', name: 'Battle Creed' } },
      { target: 'abilities.automatic', op: 'add', entry: { id: 'battle_font', name: 'Battle Font',
        text: 'You can prepare only bane or bless in the additional slots from your divine font. Any feats and effects that refer to a battle aura refer to these spells, regardless of whether they were cast with your standard spell slots or your divine font spell slots. Your battle auras use your class DC instead of your spell DC.' } }] },
  // Battle Harbinger Dedication, p. 274.
  { entry_id: '34921528-0860-46e9-8476-4a6c4fd56063',
    nodes: Object.fromEntries(['trained', 'skill', 'other'].map((n) => [`feat.{app}.${n}`, { base: 0 }])),
    grants: [{ id: 'toughness', level: 1, feat_kind: 'general', instead: 'general-feat', ref: { ...ref('Toughness', 'abb4f413-cb7f-44e6-ad11-5bff25f2354b', '1e36e1844a395d7c04dd838c22eeaeb2', 263), book: 'Player Core' } }],
    effects: [{ target: 'feat.{app}.trained', compute: ALREADY_TRAINED, args: { skills: ['acrobatics', 'athletics'], picks: true } },
      ...[['skill', [1, 1, 0]], ['other', [0, 0, 1]]].map(([n, by]) => ({ target: `feat.{app}.${n}`, compute: BY_RANK, args: { rank: 'feat.{app}.trained', by } }))],
    choices: [
      { id: 'skill', level: 1, count: { node: 'feat.{app}.skill' }, options: ['acrobatics', 'athletics'], text: 'You become trained in your choice of Athletics or Acrobatics.', effects: [TRAIN] },
      { id: 'other-skill', level: 1, count: { node: 'feat.{app}.other' }, from: { list: 'skills' }, new: 'skill', text: 'If you are already trained in both Athletics and Acrobatics, you instead become trained in another skill of your choice.', effects: [TRAIN] },
      { id: 'general-feat', level: 1, feat_kind: 'general', from: { type: 'feat', traits: ['general'], level: { max: 2 } }, text: 'If you already have Toughness, you gain another general feat of your choice.' },
    ] },
  // Aura Enhancement, p. 274.
  { entry_id: '23ce84b6-5d29-43a7-a2d6-698c575811d2', nodes: { [ENHANCED]: { base: 0 } },
    effects: [{ target: ENHANCED, value: 1 }, ...[aura('benediction', 2345), aura('malediction', 2355)].map((e) => ({ ...e, if_on: ['4a2644f6-a7b6-437f-a2f4-23613abf01a2'] }))] },
];
