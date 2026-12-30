// Rogue (Player Core p. 164). Its printed fields give its numbers and slots, as the Fighter's do; this grants its named
// features. "Sneak attack 2d6" and so on are the one sneak attack, whose dice grow with level.
const own = (id, level, feature) => ({ id, level, feature, ref: { id: `pf2e:class-feature:rogue:${id}` } });

export default {
  entry_id: '0935cedd-f240-49ab-adf9-c0b7ecd29142',
  // The racket gives these two: it opens its key attribute's option and trains its skills.
  encodes: ["Key attribute: At 1st level, your class gives you an attribute boost to Dexterity or an option from rogue's racket.",
    "trained in one or more skills determined by your rogue's racket"],
  grants: [
    own('rogues-racket', 1, 'rogue’s racket'),
    own('sneak-attack', 1, 'sneak attack'),
    own('surprise-attack', 1, 'surprise attack'),
    own('deny-advantage', 3, 'deny advantage'),
    own('weapon-tricks', 5, 'weapon tricks'),
    own('evasive-reflexes', 7, 'evasive reflexes'),
    own('perception-mastery', 7, 'perception mastery'),
    own('weapon-specialization', 7, 'weapon specialization'),
    own('debilitating-strike', 9, 'debilitating strike'),
    own('rogue-resilience', 9, 'rogue resilience'),
    own('rogue-expertise', 11, 'rogue expertise'),
    own('greater-rogue-reflexes', 13, 'greater rogue reflexes'),
    own('light-armor-expertise', 13, 'light armor expertise'),
    own('master-tricks', 13, 'master tricks'),
    own('perception-legend', 13, 'perception legend'),
    own('double-debilitation', 15, 'double debilitation'),
    own('greater-weapon-specialization', 15, 'greater weapon specialization'),
    own('agile-mind', 17, 'agile mind'),
    own('light-armor-mastery', 19, 'light armor mastery'),
    own('master-strike', 19, 'master strike'),
  ],
};
