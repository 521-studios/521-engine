// Fighter (Player Core p. 136). Its Hit Points, key attribute, initial proficiencies, class skills and feat and
// skill-increase slots come from print (mergeOverlay); this grants its named features, each naming the feature print
// lists (a test checks every one up to 20th level is granted).
const SHIELD_BLOCK = { name: 'Shield Block', entry_id: 'cbf01e14-deb2-4c12-8dd6-ed89c10e6f5c', game_id: '57a196f439c8ddbc5b0f51cca763b3c5', version: '1.0', book: 'Player Core', page: 262 };
const own = (id, level, feature) => ({ id, level, feature, ref: { id: `pf2e:class-feature:fighter:${id}` } });

export default {
  entry_id: '7ecfd54a-8eda-4731-83a6-9a3917d45316',
  grants: [
    own('reactive-strike', 1, 'reactive strike'),
    { id: 'shield-block', level: 1, feature: 'shield block', ref: SHIELD_BLOCK, feat_kind: 'general' },
    own('bravery', 3, 'bravery'),
    own('weapon-mastery', 5, 'fighter weapon mastery'),
    own('battlefield-surveyor', 7, 'battlefield surveyor'),
    own('weapon-specialization', 7, 'weapon specialization'),
    own('battle-hardened', 9, 'battle hardened'),
    own('combat-flexibility', 9, 'combat flexibility'),
    own('armor-expertise', 11, 'armor expertise'),
    own('fighter-expertise', 11, 'fighter expertise'),
    own('weapon-legend', 13, 'weapon legend'),
    own('greater-weapon-specialization', 15, 'greater weapon specialization'),
    own('improved-flexibility', 15, 'improved flexibility'),
    own('tempered-reflexes', 15, 'tempered reflexes'),
    own('armor-mastery', 17, 'armor mastery'),
    own('versatile-legend', 19, 'versatile legend'),
  ],
};
