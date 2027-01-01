// Sorcerer (Player Core 2 p. 144). Its printed fields give its numbers, feat slots and spell slots; this grants its named features. The
// bloodline is a subclass read from print (bloodlineRules in pf2e/records.js).
const own = (id, level, feature) => ({ id, level, feature, ref: { id: `pf2e:class-feature:sorcerer:${id}` } });

export default {
  entry_id: '86c6b11b-b63c-4795-bac1-477a220d8b29',
  // The bloodline trains the skills, and Bloodline Paragon says how its slot differs (class_feature/sorcerer.js).
  encodes: ['trained in two skills determined by your bloodline',
    'Spell slots: "* The bloodline paragon class feature gives you a 10th-level spell slot that works a bit differently from other spell slots."'],
  grants: [
    own('bloodline', 1, 'bloodline'),
    own('sorcerer-spellcasting', 1, 'sorcerer spellcasting'),
    own('spell-repertoire', 1, 'spell repertoire'),
    own('sorcerous-potency', 1, 'sorcerous potency'),
    own('signature-spells', 3, 'signature spells'),
    own('magical-fortitude', 5, 'magical fortitude'),
    own('expert-spellcaster', 7, 'expert spellcaster'),
    own('reflex-expertise', 9, 'reflex expert'),
    own('perception-expertise', 11, 'perception expert'),
    own('weapon-expertise', 11, 'weapon expertise'),
    own('defensive-robes', 13, 'defensive robes'),
    own('weapon-specialization', 13, 'weapon specialization'),
    own('master-spellcaster', 15, 'master spellcaster'),
    own('majestic-will', 17, 'majestic will'),
    own('bloodline-paragon', 19, 'bloodline paragon'),
    own('legendary-spellcaster', 19, 'legendary spellcaster'),
  ],
};
