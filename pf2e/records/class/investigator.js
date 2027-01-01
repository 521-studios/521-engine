// Investigator (Player Core 2 p. 100). Its printed fields give its numbers and feat slots; this grants its named features
// (class_feature/investigator.js). "Strategic strike 2d6" and so on are the one strategic strike, and every skillful lesson the one feature's slot.
const own = (id, level, feature = id.replaceAll('-', ' ')) => ({ id, level, feature, ref: { id: `pf2e:class-feature:investigator:${id}` } });

export default {
  entry_id: '62ce08b8-d14d-40d6-a898-954de25c44bb',
  encodes: ['trained in one or more skills determined by your methodology'],
  grants: [
    own('on-the-case', 1),
    own('devise-a-stratagem', 1),
    own('methodology', 1),
    own('strategic-strike', 1),
    own('keen-recollection', 3),
    own('skillful-lessons', 3, 'skillful lesson'),
    own('weapon-expertise', 5),
    own('vigilant-senses', 7),
    own('weapon-specialization', 7),
    own('fortitude-expertise', 9),
    own('investigator-expertise', 9),
    own('deductive-improvisation', 11),
    own('dogged-will', 11),
    own('incredible-senses', 13),
    own('light-armor-expertise', 13),
    own('weapon-mastery', 13),
    own('greater-weapon-specialization', 15),
    own('savvy-reflexes', 15),
    own('greater-dogged-will', 17),
    own('light-armor-mastery', 19),
    own('master-detective', 19),
  ],
};
