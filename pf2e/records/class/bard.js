// Bard (Player Core p. 94). Its printed fields give its numbers, feat slots and spell slots; this grants its named features.
const own = (id, level, feature) => ({ id, level, feature, ref: { id: `pf2e:class-feature:bard:${id}` } });

export default {
  entry_id: 'a31a72bd-2bec-4dde-bfff-349c08543f3e',
  // Magnum Opus says how its slot differs (class_feature/bard.js).
  encodes: ['Spell slots: "* The magnum opus class feature gives you a 10th-rank spell slot that works a bit differently from other spell slots."'],
  grants: [
    own('bard-spellcasting', 1, 'bard spellcasting'),
    own('spell-repertoire', 1, 'spell repertoire'),
    own('composition-spells', 1, 'composition spells'),
    own('muse', 1, 'muse'),
    own('reflex-expertise', 3, 'reflex expertise'),
    own('signature-spells', 3, 'signature spells'),
    own('expert-spellcaster', 7, 'expert spellcaster'),
    own('fortitude-expertise', 9, 'fortitude expertise'),
    own('performers-heart', 9, 'performer’s heart'),
    own('bard-weapon-expertise', 11, 'bard weapon expertise'),
    own('perception-mastery', 11, 'perception mastery'),
    own('light-armor-expertise', 13, 'light armor expertise'),
    own('weapon-specialization', 13, 'weapon specialization'),
    own('master-spellcaster', 15, 'master spellcaster'),
    own('greater-performers-heart', 17, 'greater performer’s heart'),
    own('legendary-spellcaster', 19, 'legendary spellcaster'),
    own('magnum-opus', 19, 'magnum opus'),
  ],
};
