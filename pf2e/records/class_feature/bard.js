// The Bard's class features (in its class record, Player Core p. 94), as the Wizard's (class_feature/wizard.js).
const BARD = { name: 'Bard', entry_id: 'a31a72bd-2bec-4dde-bfff-349c08543f3e', game_id: '1b3e5c1aadd6a7d85a6b46e61de71ab7', version: '1.0', book: 'Player Core', page: 94 };
const feature = (id, name, rest = {}) => ({ id: `pf2e:class-feature:bard:${id}`, name, type: 'class_feature', class: BARD, feature: name, ...rest });
const rank = (n, value) => ({ target: `rank.${n}`, op: 'rank', value });
const each = (names, value) => names.map((n) => rank(n, value));
const degree = (id, from, to, text) => ({ target: 'degrees.saves.will', op: 'add', entry: { id, from, to, text } });
const composition = (id, name, aonid, rest) => ({ target: 'spells.focus', op: 'add', entry: { id: `bard:${id}`, name, aonid, class: 'bard', block: 'Bard Composition Spells', ...rest } });
const LEARNED = 'spellcasting.bard.learned';
const CANTRIP_PICKS = 'spellcasting.bard.cantrip_picks';
const WEAPONS = ['simple', 'martial', 'unarmed'];
const ASK = ['uncommon', 'rare', 'unique'];
// Spells learned at a rank: any spell of that rank or lower, heightened to it.
const learn = (id, level, count, r) => ({ id, level, count, adds: { list: LEARNED, rank: r }, from: { type: 'spell', traits: ['occult'], not_traits: ['cantrip', 'focus'], level: { min: 1, max: r }, access: ASK } });

export default [
  // The numbers and slots are print's (pf2e/records.js, spellRules).
  feature('bard-spellcasting', 'Bard Spellcasting'),
  // "Each time you get a spell slot (see the Bard Spells per Day table), you add a spell to your spell repertoire of the same
  // rank": the table's, which a test checks, never the slot nodes, since a feat's slot adds no spell. Cantrip Expansion adds
  // cantrips to both, so those are the node's. Swapping one is changing its pick.
  feature('spell-repertoire', 'Spell Repertoire', {
    // The cantrips to pick: as many as you know, less one Adapted Cantrip replaces.
    nodes: { [LEARNED]: { list: true }, [CANTRIP_PICKS]: { base: 0 } },
    effects: [{ target: CANTRIP_PICKS, from: 'spellcasting.bard.cantrips' }],
    choices: [
      { id: 'repertoire-cantrips', level: 1, count: { node: CANTRIP_PICKS }, adds: LEARNED, from: { type: 'spell', traits: ['occult', 'cantrip'], not_traits: ['focus'], access: ASK } },
      ...Array.from({ length: 18 }, (_, i) => i + 1).map((l) => learn(`repertoire-level-${l}`, l, l % 2 ? 2 : 1, Math.ceil(l / 2))),
    ],
  }),
  // The remastered spells: the class record's own links are to the legacy ones.
  feature('composition-spells', 'Composition Spells', { effects: [composition('counter_performance', 'counter performance', 1762), composition('courageous_anthem', 'courageous anthem', 1763, { cantrip: true })] }),
  feature('muse', 'Muses', { choices: [{ id: 'muse', level: 1, from: { type: 'subclass', class: 'bard', kind: 'muse' } }] }),
  feature('reflex-expertise', 'Reflex Expertise', { effects: [rank('saves.reflex', 2)] }),
  // One for each rank you have; a 10th-rank one can only go lower.
  feature('signature-spells', 'Signature Spells', {
    choices: Array.from({ length: 10 }, (_, i) => i + 1).map((r) => ({ id: `signature-${r}`, level: Math.max(3, 2 * r - 1), signature: true, from: { list: LEARNED, level: { min: r, max: r }, not_traits: ['cantrip'] } })),
  }),
  feature('expert-spellcaster', 'Expert Spellcaster', { effects: [rank('spellcasting.bard', 2)] }),
  feature('fortitude-expertise', 'Fortitude Expertise', { effects: [rank('saves.fortitude', 2)] }),
  feature('performers-heart', "Performer's Heart", { effects: [rank('saves.will', 3), degree('performers-heart', 'success', 'critical_success', 'When you roll a success on a Will save, you get a critical success instead.')] }),
  feature('bard-weapon-expertise', 'Bard Weapon Expertise', {
    effects: [...each(WEAPONS.map((w) => `weapons.${w}`), 2),
      ...WEAPONS.map((category) => ({ target: 'strikes.*.*.critical_specialization', value: 1, bonus_type: 'critical_specialization', where: { category }, situation: 'while one of your compositions is active' }))],
  }),
  feature('perception-mastery', 'Perception Mastery', { effects: [rank('perception', 3)] }),
  feature('light-armor-expertise', 'Light Armor Expertise', { effects: each(['armor.light', 'armor.unarmored'], 2) }),
  feature('weapon-specialization', 'Weapon Specialization', { effects: [{ target: 'weapon_specialization', op: 'rank', value: 1 }] }),
  feature('master-spellcaster', 'Master Spellcaster', { effects: [rank('spellcasting.bard', 3)] }),
  feature('greater-performers-heart', "Greater Performer's Heart", {
    effects: [rank('saves.will', 4), degree('greater-performers-heart', 'critical_failure', 'failure', 'When you roll a critical failure on a Will save, you get a failure instead.'),
      { target: 'abilities.automatic', op: 'add', entry: { id: 'greater_performers_heart', name: "Greater Performer's Heart", text: 'When you fail a Will save against an effect that deals damage, you take half damage.' } }],
  }),
  feature('legendary-spellcaster', 'Legendary Spellcaster', { effects: [rank('spellcasting.bard', 4)] }),
  // Two spells for its one slot, which is the table's; the text has the slot's limits.
  feature('magnum-opus', 'Magnum Opus', {
    choices: [learn('repertoire-level-19', 19, 2, 10)],
    effects: [{ target: 'abilities.automatic', op: 'add', entry: { id: 'magnum_opus', name: 'Magnum Opus', printed: true } }],
  }),
];
