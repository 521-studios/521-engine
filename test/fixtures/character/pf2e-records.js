// Hand-written records for the format 0.1 fighter (labs.md §13 step 3). They stand in for the overlays of labs.md §6,
// which come later (§13 step 5), and carry only what this one build needs: a fighter's choices, grants and numbers.
// The shapes are doc 14's (choices, grants, {pick}, ops rank and increase), so test/character-format.test.js can
// replay a character file's steps through the DAG with them. The root, pf2e:rules:character, is pf2e/records' own.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { mergeOverlay, overlayFor } from '../../../pf2e/records.js';
import { OVERLAYS } from '../../../pf2e/records/index.js';
import { MODULES as PF2E_MODULES, STRIKE_PROFICIENCY, STRIKE_RANK, WEAPON_SPECIALIZATION, WHEN_RANKED } from '../../../pf2e/modules.js';

const ATTRIBUTES = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const GROUPS = ['axe', 'bow', 'brawling', 'club', 'flail', 'hammer', 'knife', 'pick', 'polearm', 'shield', 'spear', 'sword'];

// Compute modules, keyed cmp:<sha256 of a name> as the registry asks. Test-only, so a name stands in for the source.
export const MODULES = { ...PF2E_MODULES };
const module = (name, fn) => {
  const id = `cmp:${createHash('sha256').update(name).digest('hex').slice(0, 12)}`;
  MODULES[id] = fn;
  return id;
};
// A proficiency bonus: 2 per rank plus level when trained, else 0 (Player Core p. 13). The rank is the highest of
// the nodes named, as a Strike's is the better of its category and its group.
export const prof = (...ranks) => module(`prof:${ranks.join('|')}`, ({ graph }) => {
  const r = Math.max(...ranks.map((n) => graph.resolve(n)));
  return r > 0 ? 2 * r + graph.resolve('level') : 0;
});

const ref = (name, entry_id, game_id, book, page) => ({ name, entry_id, game_id, version: '1.0', book, page });
export const REFS = {
  human: ref('Human', '0ebdec94-d0fc-41f9-947e-5ee069cfbf06', 'd93c1ebc7836c43872de3a8fbe3d508c', 'Player Core', 63),
  skilled_human: ref('Skilled Human', 'd8eeeb45-5435-4f0d-a2c6-25f836e6448d', '7aab2afb8dec6b71d0cbe9e1f6b432ed', 'Player Core', 63),
  guard: ref('Guard', '55812af6-55e0-4538-892c-1bf13a7d3855', 'e0705eb51ca3a3c2de3dd17195b3a86f', 'Player Core', 86),
  fighter: ref('Fighter', '7ecfd54a-8eda-4731-83a6-9a3917d45316', 'c6ee5aaa5b9003079e9408e18e639f2b', 'Player Core', 136),
  natural_ambition: ref('Natural Ambition', '4420f3da-a1ef-4f77-bb4c-025bcae8047d', 'b65b86ca682c133f8773cdfc0c4ba213', 'Player Core', 64),
  cooperative_nature: ref('Cooperative Nature', '29c23219-8d47-473b-96dc-c499a03f097f', 'c9d93da01e2c0ec30d61407eb9465f86', 'Player Core', 64),
  sudden_charge: ref('Sudden Charge', '60805fce-38a8-4df4-aec6-d1b289a6e18d', '73817d300467d662885afa946489e95b', 'Player Core', 141),
  reactive_shield: ref('Reactive Shield', '720d754f-a20d-4e9b-9503-00bf372e6c6a', 'e0d1b1a5f71fb9d3ac9ebd26d43673f7', 'Player Core', 140),
  intimidating_strike: ref('Intimidating Strike', '073d5f51-53f9-4ba2-b47b-13f80b7ef432', 'ae539cef470e9e1c2c82cb5256a775ba', 'Player Core', 141),
  swipe: ref('Swipe', '083dbcd0-8231-4586-bfe4-6926cba05188', 'c5fd0108bb5dfd049044237d70d51db7', 'Player Core', 144),
  quick_coercion: ref('Quick Coercion', '219495b3-d356-4a13-9542-9f4d315bdc0c', 'f79cb490e644e82bb3cad59913a5f795', 'Player Core', 260),
  intimidating_glare: ref('Intimidating Glare', '3263e0c1-1e76-4361-8f05-b89483815eec', 'ba2f7b988d36aeb75bd81756c9d66227', 'Player Core', 257),
  titan_wrestler: ref('Titan Wrestler', '98c3f7e3-51cc-4e1c-aa52-509e55a0bb19', '02921461d3ed0ba4ad7fd102d54aba4e', 'Player Core', 263),
  toughness: ref('Toughness', 'abb4f413-cb7f-44e6-ad11-5bff25f2354b', '1e36e1844a395d7c04dd838c22eeaeb2', 'Player Core', 263),
  shield_block: ref('Shield Block', 'cbf01e14-deb2-4c12-8dd6-ed89c10e6f5c', '57a196f439c8ddbc5b0f51cca763b3c5', 'Player Core', 262),
  longsword: ref('Longsword', 'f1f26751-97ee-43e1-b46c-e37d23b14bbc', 'f6e1f719db33c2eabd15f4c9bbb0c9a1', 'Player Core', 278),
  scale_mail: ref('Scale Mail', 'b6cbea8d-254c-4550-af36-9267e3915101', '355874a3ee82aede102a257dc93eec28', 'Player Core', 273),
  steel_shield: ref('Steel Shield', '7b81a7bb-bdf8-4c45-bb3a-ad5b7cde04e8', 'b1bb53879e212d0294505979985c8041', 'Player Core', 274),
};

// What the published record (pfsrd2-data) says, cut to what the character document reads: json, as a host serves it
// with the overlay. A Player Core source, as pfsrd2-data writes it.
const source = (page) => ({
  errata: { alt: '2.0', aonid: 216, 'game-obj': 'Sources', name: '2.0', type: 'link' },
  link: { alt: `Player Core pg. ${page}`, aonid: 216, 'game-obj': 'Sources', name: `Player Core pg. ${page}`, type: 'link' },
  name: 'Player Core', page, type: 'source',
});
const published = (key, rest = {}) => ({ name: REFS[key].name, sources: [source(REFS[key].page)], ...rest });

const boosts = (id, level, count, options = ATTRIBUTES) => ({
  id, level, count, distinct: true, options, effects: [{ target: 'boosts.{pick}', value: 1 }],
});
// feat_kind: the slot's kind, for the character document (an archetype feat in a class slot is a class feat).
const feat = (id, level, filter, feat_kind) => ({ id, level, feat_kind, from: { type: 'feat', ...filter } });
const skillIncrease = (id, level) => ({ id, level, from: { list: 'skills' }, effects: [{ target: 'rank.skills.{pick}', op: 'increase' }] });
const HUMAN = {
  id: 'pf2e:ancestry:human', name: 'Human', type: 'ancestry', source: REFS.human,
  // Hit Points, Speed, boosts and additional languages come from these printed fields (mergeOverlay, fc82.6).
  json: published('human', { ancestry: {
    hit_points: 8, speed: { movement: [{ movement_type: 'walk', value: 25 }] }, attribute_boosts: { free: 2 },
    sizes: ['Medium'], traits: [{ name: 'Human', type: 'trait' }, { name: 'Humanoid', type: 'trait' }],
    languages: { granted: [{ name: 'Common', subtype: 'language', type: 'stat_block_section' }], additional: { base: 1 } },
  } }),
};

const SKILLED_HUMAN = {
  id: 'pf2e:heritage:skilled-human', name: 'Skilled Human', type: 'heritage', source: REFS.skilled_human, json: published('skilled_human'),
  choices: [{
    id: 'skill', level: 1, from: { list: 'skills' }, new: 'skill',
    effects: [{ target: 'rank.skills.{pick}', op: 'rank', value: 1 }, { target: 'rank.skills.{pick}', op: 'rank', value: 2, level: 5 },
      { target: 'skills.before_class.{pick}', op: 'rank', value: 1 }],
  }],
};

const GUARD = {
  id: 'pf2e:background:guard', name: 'Guard', type: 'background', source: REFS.guard, json: published('guard'),
  effects: [{ target: 'rank.skills.intimidation', op: 'rank', value: 1 }, { target: 'skills.before_class.intimidation', op: 'rank', value: 1 }],
  choices: [
    boosts('boost-str-cha', 1, 1, ['str', 'cha']), boosts('boost-free', 1, 1),
    { id: 'lore', level: 1, options: ['legal_lore', 'warfare_lore'], new: 'skill', effects: [{ target: 'rank.skills.{pick}', op: 'rank', value: 1 }] },
  ],
  grants: [{ id: 'quick-coercion', level: 1, ref: REFS.quick_coercion, feat_kind: 'skill' }],
};

// The published Fighter with its overlay (pf2e/records/class/fighter.js), and its class features, records of our own.
const FIGHTER_JSON = JSON.parse(readFileSync(new URL('./published/classes/player_core/fighter.json', import.meta.url), 'utf8'));
const FIGHTER = { ...mergeOverlay(FIGHTER_JSON, overlayFor({ entry_id: FIGHTER_JSON['entry-id'] })), source: REFS.fighter };
const FEATURES = OVERLAYS.filter((o) => o.type === 'class_feature');

const plain = (key, type = 'feat', rest = {}) => ({ id: `pf2e:${type}:${key.replaceAll('_', '-')}`, name: REFS[key].name, type, source: REFS[key], ...rest });
// The real overlays (pf2e/records/feat, fc82.39) on a stand-in for the published feat.
const realFeat = (key, rest) => { const { entry_id: _id, ...overlay } = overlayFor({ entry_id: REFS[key].entry_id }); return { ...plain(key, 'feat', rest), ...overlay }; };
const NATURAL_AMBITION = realFeat('natural_ambition', { level: 1, traits: ['human'] });
const TOUGHNESS = realFeat('toughness', { level: 1, traits: ['general'] });
// Feats whose effects aren't numbers on the sheet: a record with no effects (labs.md §6, "not encoded").
const PRINTED_FEATS = Object.fromEntries(['shield_block', 'reactive_shield'].map((k) => [k, JSON.parse(readFileSync(new URL(`./published/feats/player_core/${k}.json`, import.meta.url), 'utf8'))]));
// A feat's level and traits, as Player Core prints them, for the slots' filters (doc 14 §4).
const FEATS = {
  cooperative_nature: [1, ['human']], sudden_charge: [1, ['fighter', 'flourish']], reactive_shield: [1, ['fighter']],
  intimidating_strike: [2, ['emotion', 'fear', 'fighter', 'mental']], swipe: [4, ['fighter', 'flourish']],
  quick_coercion: [1, ['general', 'skill']], intimidating_glare: [1, ['general', 'skill']], titan_wrestler: [1, ['general', 'skill']],
  shield_block: [1, ['general']],
};

// Gear. Scale mail: +3 item to AC, Dex cap +2, medium armor; Strength +2 meets its requirement, so its check and
// Speed penalties don't apply (Player Core p. 274). Longsword: martial, sword group, 1d8 slashing.
// The published item, cut to what the document reads (pfsrd2-data weapons, armor and shields, Player Core).
const item = (key, aonid, obj, stat_block) => ({ name: REFS[key].name, 'entry-id': REFS[key].entry_id, 'game-id': REFS[key].game_id, aonid, 'game-obj': obj, stat_block });
// The published Scale Mail; its rules come from print (pf2e/armor.js).
const SCALE_MAIL_JSON = JSON.parse(readFileSync(new URL('./published/armor/player_core/scale_mail.json', import.meta.url), 'utf8'));
const SCALE_MAIL = { ...mergeOverlay(SCALE_MAIL_JSON, null), source: REFS.scale_mail };
// The Strike's data (fc82.19), for where.
const SWORD_DATA = { group: 'sword', weapon: 'longsword', category: 'martial', traits: ['versatile'], agile: false, kind: 'melee' };
const LONGSWORD = {
  ...plain('longsword', 'weapon'),
  json: item('longsword', 386, 'Weapons', {
    traits: [{ name: 'Versatile', value: 'P', type: 'trait' }],
    offense: { weapon_modes: [{ subtype: 'melee', damage: [{ damage_type: 'slashing', dice_count: 1, die_size: 8, formula: '1d8' }] }] },
  }),
  // Each equipped weapon is its own Strike: {app} in every node (doc 14 §1). The character document places it.
  strikes: { melee: { mode: 'melee' } },
  // As strikeRules gives the published Longsword (test/character-format.test.js checks they match).
  nodes: {
    'strikes.{app}.melee.attack': { base: 0, data: { ...SWORD_DATA, attribute: 'str' } },
    'strikes.{app}.melee.map2': { base: -5, data: SWORD_DATA },
    'strikes.{app}.melee.map3': { base: -10, data: SWORD_DATA },
    'strikes.{app}.melee.familiar': { base: 0, data: SWORD_DATA },
    'strikes.{app}.melee.rank': { base: 0, data: SWORD_DATA },
    'strikes.{app}.melee.sneak_attack': { base: 0, data: { ...SWORD_DATA, sneaks: false } },
    'strikes.{app}.melee.sly_striker': { base: 0, data: SWORD_DATA },
    'strikes.{app}.melee.critical_specialization': { base: 0, data: { ...SWORD_DATA, text: 'The target is made off-balance by your attack, becoming off-guard until the start of your next turn.' } },
  },
  damage: { 'strikes.{app}.melee.damage': { components: [{ count: 1, die: 8, flat: 0, type: 'slashing', ...SWORD_DATA, main: true, printed_die: 8, attribute: 'str' },
    { count: 0, die: 6, flat: 0, type: 'precision', against: 'off-guard creatures', needs: 'strikes.{app}.melee.sneak_attack', ...SWORD_DATA },
    { count: 0, die: 6, flat: 0, type: 'precision', against: "creatures that aren't off-guard", needs: 'strikes.{app}.melee.sly_striker', ...SWORD_DATA }] } },
  effects: [
    { target: 'strikes.{app}.melee.attack', from: 'attributes.str', bonus_type: 'ability' },
    { target: 'strikes.{app}.melee.attack', compute: STRIKE_PROFICIENCY, args: { rank: 'strikes.{app}.melee.rank', untrained: 'weapons.untrained_level' } },
    { target: 'strikes.{app}.melee.rank', compute: STRIKE_RANK, args: { ranks: ['rank.weapons.martial', 'rank.weapon_groups.sword'],
      familiar: { node: 'strikes.{app}.melee.familiar', ranks: ['rank.weapons.simple', 'rank.weapon_groups.sword'] } } },
    { target: 'strikes.{app}.melee.map2', from: 'strikes.{app}.melee.attack' },
    { target: 'strikes.{app}.melee.map3', from: 'strikes.{app}.melee.attack' },
    { target: 'strikes.{app}.melee.damage.0.flat', from: 'attributes.str', bonus_type: 'ability' },
    { target: 'strikes.{app}.melee.damage.0.flat', compute: WEAPON_SPECIALIZATION, args: { rank: 'strikes.{app}.melee.rank' } },
    { target: 'strikes.{app}.melee.critical_specialization', compute: WHEN_RANKED, args: { rank: 'strikes.{app}.melee.rank', min: 3, node: 'critical_specialization.master' } },
  ],
};
// A shield's +2 counts only when raised; the sheet shows it as a note, not in AC.
const STEEL_SHIELD = {
  ...plain('steel_shield', 'shield'),
  json: item('steel_shield', 19, 'Shields', { defense: {
    ac_bonus: { bonus_type: 'shield', bonus_value: 2, subtype: 'ac', type: 'bonus' },
    hitpoints: { hardness: 5, hp: 20, break_threshold: 10 },
  } }),
};

// The published Fist the root grants, with its overlay (pf2e/records/weapon/fist.js), keyed by its game id.
const FIST_JSON = JSON.parse(readFileSync(new URL('./published/weapons/player_core/fist.json', import.meta.url), 'utf8'));
const FIST = { ...mergeOverlay(FIST_JSON, overlayFor({ entry_id: FIST_JSON['entry-id'] })), source: { game_id: FIST_JSON['game-id'] } };

// The stand-in Human's overlay, before mergeOverlay, for tests that change its published record.
export const HUMAN_OVERLAY = (({ json, ...overlay }) => overlay)(HUMAN);

// Each record with a published one goes through mergeOverlay, as a host's loadRecord does (doc 14 §6).
export { LONGSWORD };
export const RECORDS = [
  overlayFor({ id: 'pf2e:rules:character' }), HUMAN, SKILLED_HUMAN, GUARD, ...FEATURES, NATURAL_AMBITION, TOUGHNESS, LONGSWORD, STEEL_SHIELD,
  // Shield Block and Reactive Shield carry their published json: each is printed as a Reaction (fc82.31).
  ...Object.entries(FEATS).map(([k, [level, traits]]) => plain(k, 'feat', { level, traits, ...(PRINTED_FEATS[k] ? { json: PRINTED_FEATS[k] } : {}) })),
].map(({ json, ...overlay }) => (json ? mergeOverlay(json, overlay) : overlay)).concat([FIST, FIGHTER, SCALE_MAIL]);
