// Witch (Player Core p. 178). Its printed fields give its numbers, feat slots and spell slots; this grants its named
// features. The patron is a subclass read from print (patronRules in pf2e/records.js).
const own = (id, level, feature) => ({ id, level, feature, ref: { id: `pf2e:class-feature:witch:${id}` } });

export default {
  entry_id: '83e0336b-a7d3-4454-849c-053f085db34e',
  // The patron trains the skill, Patron's Gift says how its slot differs, and the Familiar feature's line covers its later
  // abilities (class_feature/witch.js).
  encodes: ['trained in one skill determined by your patron',
    'Spell slots: "* The patron conduit class feature gives you a 10th-rank spell slot that works a bit differently from other spell slots."',
    'Familiar ability (level 6)', 'Familiar ability (level 12)', 'Familiar ability (level 18)'],
  grants: [
    own('patron', 1, 'patron'),
    own('familiar', 1, 'familiar'),
    own('witch-spellcasting', 1, 'witch spellcasting'),
    own('hexes', 1, 'hexes'),
    own('magical-fortitude', 5, 'magical fortitude'),
    own('expert-spellcaster', 7, 'expert spellcaster'),
    own('reflex-expertise', 9, 'reflex expertise'),
    own('perception-expertise', 11, 'perception expertise'),
    own('weapon-expertise', 11, 'weapon expertise'),
    own('defensive-robes', 13, 'defensive robes'),
    own('weapon-specialization', 13, 'weapon specialization'),
    own('master-spellcaster', 15, 'master spellcaster'),
    own('will-of-the-pupil', 17, 'will of the pupil'),
    own('legendary-spellcaster', 19, 'legendary spellcaster'),
    own('patrons-gift', 19, 'patron’s gift'),
  ],
};
