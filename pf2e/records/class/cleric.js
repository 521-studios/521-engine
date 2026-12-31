// Cleric (Player Core p. 108). Its printed fields give its numbers, feat slots and spell slots; this grants its named
// features. Its spellcasting, divine font and doctrine aren't read yet, and say so (fc82.54).
const own = (id, level, feature) => ({ id, level, feature, ref: { id: `pf2e:class-feature:cleric:${id}` } });

export default {
  entry_id: '4edaa52d-92a0-45d9-8ad2-095324a2b43f',
  // The deity gives these two (pf2e/records.js, deityRules).
  encodes: ["trained in the favored weapon of your deity. If your deity's favored weapon is uncommon, you also gain access to that weapon.", 'trained in one skill determined by your choice of deity'],
  grants: [
    own('deity', 1, 'deity'),
    own('perception-expertise', 5, 'perception expertise'),
    own('resolute-faith', 9, 'resolute faith'),
    own('reflex-expertise', 11, 'reflex expertise'),
    own('divine-defense', 13, 'divine defense'),
    own('weapon-specialization', 13, 'weapon specialization'),
  ],
};
