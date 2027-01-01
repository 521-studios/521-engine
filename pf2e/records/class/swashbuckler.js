// Swashbuckler (Player Core 2 p. 158). Its printed fields give its numbers and feat slots; this grants its named features
// (class_feature/swashbuckler.js). "Precise strike 3 (3d6)" and so on are the one precise strike, and each later stylish tricks or vivacious speed the one feature.
const own = (id, level, feature = id.replaceAll('-', ' ')) => ({ id, level, feature, ref: { id: `pf2e:class-feature:swashbuckler:${id}` } });

export default {
  entry_id: '40ccf118-2505-435c-b939-6941727091fc',
  encodes: ["trained in one skill determined by your swashbuckler's style"],
  grants: [
    own('panache', 1),
    own('precise-strike', 1),
    own('stylish-combatant', 1),
    own('swashbucklers-style', 1, 'swashbuckler’s style'),
    own('confident-finisher', 1),
    own('fortitude-expertise', 3),
    own('opportune-riposte', 3),
    own('stylish-tricks', 3),
    own('vivacious-speed', 3),
    own('weapon-expertise', 5),
    own('confident-evasion', 7),
    own('weapon-specialization', 7),
    own('exemplary-finisher', 9),
    own('swashbuckler-expertise', 9),
    own('continuous-flair', 11),
    own('perception-mastery', 11),
    own('assured-evasion', 13),
    own('light-armor-expertise', 13),
    own('weapon-mastery', 13),
    own('greater-weapon-specialization', 15),
    own('keen-flair', 15),
    own('reinforced-ego', 17),
    own('eternal-confidence', 19),
    own('light-armor-mastery', 19),
  ],
};
