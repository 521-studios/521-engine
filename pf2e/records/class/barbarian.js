// Barbarian (Player Core 2 p. 70). Its printed fields give its numbers and feat slots; this grants its named features. An instinct's text is read from
// print (instinctRules in pf2e/records.js), and its numbers are in subclass/barbarian.js.
const own = (id, level, feature) => ({ id, level, feature, ref: { id: `pf2e:class-feature:barbarian:${id}` } });

export default {
  entry_id: '8fcf76ee-340b-4947-9ef8-870a34fe12fd',
  grants: [
    own('rage', 1, 'rage'),
    own('quick-tempered', 1, 'quick-tempered'),
    own('instinct', 1, 'instinct'),
    own('furious-footfalls', 3, 'furious footfalls'),
    own('brutality', 5, 'brutality'),
    own('juggernaut', 7, 'juggernaut'),
    own('weapon-specialization', 7, 'weapon specialization'),
    own('raging-resistance', 9, 'raging resistance'),
    own('reflex-expertise', 9, 'reflex expertise'),
    own('mighty-rage', 11, 'mighty rage'),
    own('greater-juggernaut', 13, 'greater juggernaut'),
    own('medium-armor-expertise', 13, 'medium armor expertise'),
    own('weapon-mastery', 13, 'weapon mastery'),
    own('greater-weapon-specialization', 15, 'greater weapon specialization'),
    own('indomitable-will', 15, 'indomitable will'),
    own('perception-mastery', 17, 'perception mastery'),
    own('revitalizing-rage', 17, 'revitalizing rage'),
    own('armor-mastery', 19, 'armor mastery'),
    own('devastator', 19, 'devastator'),
  ],
};
