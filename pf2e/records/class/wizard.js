// Wizard (Player Core p. 192). Its printed fields give its numbers, feat slots and spell slots; this grants its named
// features. "2nd-rank spells" and so on are the slot table's.
const own = (id, level, feature) => ({ id, level, feature, ref: { id: `pf2e:class-feature:wizard:${id}` } });

export default {
  entry_id: '94e5a738-8fdf-490d-9fa2-b5b381132730',
  // Archwizard's Spellcraft says how its slot differs (class_feature/wizard.js).
  encodes: ['Spell slots: "* The archwizard’s spellcraft class feature gives you a 10th-rank spell slot that works a bit differently from other spell slots."'],
  grants: [
    own('wizard-spellcasting', 1, 'wizard spellcasting'),
    own('arcane-thesis', 1, 'arcane thesis'),
    own('arcane-school', 1, 'arcane school'),
    own('arcane-bond', 1, 'arcane bond'),
    own('reflex-expertise', 5, 'reflex expertise'),
    own('expert-spellcaster', 7, 'expert spellcaster'),
    own('magical-fortitude', 9, 'magical fortitude'),
    own('perception-expertise', 11, 'perception expertise'),
    own('weapon-expertise', 11, 'wizard weapon expertise'),
    own('defensive-robes', 13, 'defensive robes'),
    own('weapon-specialization', 13, 'weapon specialization'),
    own('master-spellcaster', 15, 'master spellcaster'),
    own('prodigious-will', 17, 'prodigious will'),
    own('archwizards-spellcraft', 19, 'archwizard’s spellcraft'),
    own('legendary-spellcaster', 19, 'legendary spellcaster'),
  ],
};
