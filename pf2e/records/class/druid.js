// Druid (Player Core p. 122). Its printed fields give its numbers, feat slots and spell slots; this grants its named
// features. An order is a subclass read from print (orderRules in pf2e/records.js).
const own = (id, level, feature) => ({ id, level, feature, ref: { id: `pf2e:class-feature:druid:${id}` } });
const SHIELD_BLOCK = { name: 'Shield Block', entry_id: 'cbf01e14-deb2-4c12-8dd6-ed89c10e6f5c', game_id: '57a196f439c8ddbc5b0f51cca763b3c5', version: '1.0', book: 'Player Core', page: 262 };

export default {
  entry_id: '823fe315-d9ee-4184-9705-e940a65cbe7c',
  // The order trains the skill, and Primal Hierophant says how its slot differs (class_feature/druid.js).
  encodes: ['trained in one skill determined by your druidic order',
    'Spell slots: "* The primal hierophant class feature gives you a 10th-rank spell slot that works a bit differently from other spell slots."'],
  grants: [
    { id: 'shield-block', level: 1, feature: 'shield block', ref: SHIELD_BLOCK, feat_kind: 'general' },
    own('druid-spellcasting', 1, 'druid spellcasting'),
    own('anathema', 1, 'anathema'),
    own('druidic-order', 1, 'druidic order'),
    own('voice-of-nature', 1, 'voice of nature'),
    own('wildsong', 1, 'wildsong'),
    own('fortitude-expertise', 3, 'fortitude expertise'),
    own('perception-expertise', 3, 'perception expertise'),
    own('reflex-expertise', 5, 'reflex expertise'),
    own('expert-spellcaster', 7, 'expert spellcaster'),
    own('weapon-expertise', 11, 'weapon expertise'),
    own('wild-willpower', 11, 'wild willpower'),
    own('medium-armor-expertise', 13, 'medium armor expertise'),
    own('weapon-specialization', 13, 'weapon specialization'),
    own('master-spellcaster', 15, 'master spellcaster'),
    own('legendary-spellcaster', 19, 'legendary spellcaster'),
    own('primal-hierophant', 19, 'primal hierophant'),
  ],
};
