// Cleric (Player Core p. 108). Its printed fields give its numbers, feat slots and spell slots; this grants its named
// features. A doctrine's later parts
// are the doctrine's own (subclass/cleric.js).
const own = (id, level, feature) => ({ id, level, feature, ref: { id: `pf2e:class-feature:cleric:${id}` } });

export default {
  entry_id: '4edaa52d-92a0-45d9-8ad2-095324a2b43f',
  // The deity gives the first two (pf2e/records.js, deityRules), the doctrine the armor and its later features, and the
  // font and Miraculous Spell say how their slots differ (class_feature/cleric.js).
  encodes: ["trained in the favored weapon of your deity. If your deity's favored weapon is uncommon, you also gain access to that weapon.", 'trained in one skill determined by your choice of deity',
    'untrained in all armor, though your doctrine might alter this',
    'Spell slots: "* Your divine font gives you additional heal or harm spells of this rank. The number is 4 at 1st level, 5 at 5th level, and 6 at 15th level. † The miraculous spell class feature gives you a 10th-rank spell slot that works a bit differently from other spell slots."',
    'second doctrine (level 3)', 'third doctrine (level 7)', 'fourth doctrine (level 11)', 'fifth doctrine (level 15)', 'Final doctrine (level 19)'],
  grants: [
    own('deity', 1, 'deity'),
    own('cleric-spellcasting', 1, 'cleric spellcasting'),
    own('divine-font', 1, 'divine font'),
    own('doctrine', 1, 'doctrine'),
    own('perception-expertise', 5, 'perception expertise'),
    own('resolute-faith', 9, 'resolute faith'),
    own('reflex-expertise', 11, 'reflex expertise'),
    own('divine-defense', 13, 'divine defense'),
    own('weapon-specialization', 13, 'weapon specialization'),
    own('miraculous-spell', 19, 'miraculous spell'),
  ],
};
