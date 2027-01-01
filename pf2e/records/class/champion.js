// Champion (Player Core 2 p. 86). Its printed fields give its numbers, feat slots and its spell attack and DC; this grants its named
// features. A cause is a subclass read from print (causeRules in pf2e/records.js), its two later reactions with it.
const own = (id, level, feature) => ({ id, level, feature, ref: { id: `pf2e:class-feature:champion:${id}` } });
const SHIELD_BLOCK = { name: 'Shield Block', entry_id: 'cbf01e14-deb2-4c12-8dd6-ed89c10e6f5c', game_id: '57a196f439c8ddbc5b0f51cca763b3c5', version: '1.0', book: 'Player Core', page: 262 };

export default {
  entry_id: 'c404899a-8b83-4177-9ba8-3fa413e809d0',
  // The deity trains the skill; the cause has the two reactions.
  encodes: ['trained in one skill determined by your choice of deity', 'relentless reaction (level 9)', 'exalted reaction (level 11)'],
  grants: [
    own('deity', 1, 'deity'),
    own('cause', 1, 'cause'),
    own('devotion-spells', 1, 'devotion spells'),
    { id: 'shield-block', level: 1, feature: 'shield block', ref: SHIELD_BLOCK, feat_kind: 'general' },
    own('blessing-of-the-devoted', 3, 'blessing of the devoted'),
    own('weapon-expertise', 5, 'weapon expertise'),
    own('armor-expertise', 7, 'armor expertise'),
    own('weapon-specialization', 7, 'weapon specialization'),
    own('champion-expertise', 9, 'champion expertise'),
    own('reflex-expertise', 9, 'reflex expertise'),
    own('sacred-body', 9, 'sacred body'),
    own('divine-will', 11, 'divine will'),
    own('perception-expertise', 11, 'perception expertise'),
    own('armor-mastery', 13, 'armor mastery'),
    own('weapon-mastery', 13, 'weapon mastery'),
    own('greater-weapon-specialization', 15, 'greater weapon specialization'),
    own('champion-mastery', 17, 'champion mastery'),
    own('legendary-armor', 17, 'legendary armor'),
    own('heros-defiance', 19, 'hero’s defiance'),
  ],
};
