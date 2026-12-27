// Hand-written records for the format 0.1 fighter (labs.md §13 step 3). They stand in for the overlays of labs.md §6,
// which come later (§13 step 5), and carry only what this one build needs: a fighter's choices, grants and numbers.
// The shapes are doc 14's (choices, grants, {pick}, ops rank and increase), so test/character-format.test.js can
// replay a character file's steps through the DAG with them.
import { createHash } from 'node:crypto';
import { SKILL_ATTRIBUTES } from '../../../pf2e/rules.js';
import { mergeOverlay } from '../../../pf2e/records.js';

const ATTRIBUTES = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const SKILLS = Object.keys(SKILL_ATTRIBUTES);
const GROUPS = ['axe', 'bow', 'brawling', 'club', 'flail', 'hammer', 'knife', 'pick', 'polearm', 'shield', 'spear', 'sword'];

// Compute modules, keyed cmp:<sha256 of a name> as the registry asks. Test-only, so a name stands in for the source.
export const MODULES = {};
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

// The module a skill expansion names: it gets the effect's filled-in args (doc 14 §2), so one module serves every skill.
export const PROFICIENCY = module('proficiency(args.rank)', ({ graph, args }) => {
  const r = graph.resolve(args.rank);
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
  id, level, count, distinct: true, options, effects: [{ target: 'attributes.{pick}', value: 1 }],
});
// feat_kind: the slot's kind, for the character document (an archetype feat in a class slot is a class feat).
const feat = (id, level, filter, feat_kind) => ({ id, level, feat_kind, from: { type: 'feat', ...filter } });
const skillIncrease = (id, level) => ({ id, level, from: { list: 'skills' }, effects: [{ target: 'rank.skills.{pick}', op: 'increase' }] });
// A rank node folds (doc 14 §3), so every rank the build reads is declared here, at untrained.
const RANK = { base: 0, data: { fold: 'rank' } };
const rank = (names) => Object.fromEntries(names.map((n) => [`rank.${n}`, RANK]));

// pf2e:rules:character (labs.md §5): the root every character is the answers to.
const CHARACTER = {
  id: 'pf2e:rules:character', name: 'Character', type: 'rule',
  stacking: { status: 'highest', circumstance: 'highest', item: 'highest' },
  nodes: {
    // What the character holds (fc82.2): published fields and overlays add entries; ancestry.senses is only the
    // ancestry's, for a heritage's 'or darkvision if your ancestry already has low-light vision'.
    languages: { list: true }, traits: { list: true }, senses: { list: true }, 'ancestry.senses': { list: true },
    level: { base: 1, pointer: '/stat_block/creature_type/level' },
    ...Object.fromEntries(ATTRIBUTES.map((a) => [`attributes.${a}`, { base: 0, pointer: `/stat_block/statistics/${a}` }])),
    ...rank(['perception', 'saves.fortitude', 'saves.reflex', 'saves.will', 'class_dc',
      ...['unarmored', 'light', 'medium', 'heavy'].map((a) => `armor.${a}`),
      ...['unarmed', 'simple', 'martial', 'advanced'].map((w) => `weapons.${w}`), ...GROUPS.map((g) => `weapon_groups.${g}`),
      ...SKILLS.map((s) => `skills.${s}`)]),
    perception: { base: 0, pointer: '/stat_block/senses/perception/value' },
    'saves.fortitude': { base: 0, pointer: '/stat_block/defense/saves/fort/value' },
    'saves.reflex': { base: 0, pointer: '/stat_block/defense/saves/ref/value' },
    'saves.will': { base: 0, pointer: '/stat_block/defense/saves/will/value' },
    ac: { base: 10, pointer: '/stat_block/defense/ac/value' },
    hp_max: { base: 0, pointer: '/stat_block/defense/hitpoints/0/hp' },
    speed: { base: 0, pointer: '/stat_block/offense/speed/movement/0/value' },
    class_dc: { base: 10, pointer: '/character/class_dc' },
    // A skill's modifier; the host gives each one it lists a pointer (labs.md §7: the creature's skills list).
    ...Object.fromEntries(SKILLS.map((s) => [`skills.${s}`, { base: 0 }])),
  },
  effects: [
    { target: 'perception', from: 'attributes.wis', bonus_type: 'ability' },
    { target: 'perception', compute: prof('rank.perception') },
    ...[['fortitude', 'con'], ['reflex', 'dex'], ['will', 'wis']].flatMap(([s, a]) => [
      { target: `saves.${s}`, from: `attributes.${a}`, bonus_type: 'ability' },
      { target: `saves.${s}`, compute: prof(`rank.saves.${s}`) },
    ]),
    { target: 'class_dc', compute: prof('rank.class_dc') },
    ...SKILLS.flatMap((s) => [
      { target: `skills.${s}`, from: `attributes.${SKILL_ATTRIBUTES[s]}`, bonus_type: 'ability' },
      { target: `skills.${s}`, compute: prof(`rank.skills.${s}`) },
    ]),
  ],
  choices: [
    { id: 'level', level: 1, number: { min: 1, max: 20 }, node: 'level' },
    { id: 'ancestry', level: 1, from: { type: 'ancestry' } },
    { id: 'heritage', level: 1, from: { type: 'heritage' } },
    { id: 'background', level: 1, from: { type: 'background' } },
    { id: 'class', level: 1, from: { type: 'class' } },
    boosts('boosts-1', 1, 4), boosts('boosts-5', 5, 4),
    feat('ancestry-feat-1', 1, { traits: [{ node: 'ancestry.trait' }], level: { max: 1 } }, 'ancestry'),
    feat('ancestry-feat-5', 5, { traits: [{ node: 'ancestry.trait' }], level: { max: 5 } }, 'ancestry'),
  ],
  // How a skill no record declared is built, once, when a pick or an effect with new: 'skill' first names it
  // (doc 14 §2). {new} is the skill's name. A new skill is a Lore, so it uses Int. args are filled in the same way
  // and passed to the module, so one proficiency module serves every skill.
  expansions: {
    skill: {
      nodes: { 'rank.skills.{new}': RANK, 'skills.{new}': { base: 0 } },
      effects: [
        { target: 'skills.{new}', from: 'attributes.int', bonus_type: 'ability' },
        { target: 'skills.{new}', compute: PROFICIENCY, args: { rank: 'rank.skills.{new}' } },
      ],
    },
  },
};

const HUMAN = {
  id: 'pf2e:ancestry:human', name: 'Human', type: 'ancestry', source: REFS.human,
  json: published('human', { ancestry: {
    sizes: ['Medium'], traits: [{ name: 'Human', type: 'trait' }, { name: 'Humanoid', type: 'trait' }],
    languages: { granted: [{ name: 'Common', subtype: 'language', type: 'stat_block_section' }], additional: { base: 1 } },
  } }),
  // A filter value { node: 'ancestry.trait' } reads the node's data.value (doc 14 §4).
  nodes: { 'ancestry.trait': { base: 0, data: { value: 'human' } } },
  effects: [{ target: 'hp_max', value: 8 }, { target: 'speed', value: 25 }],
  choices: [
    boosts('boosts', 1, 2),
    // Additional languages: 1 + Intelligence, at least 1 (the published record's additional.base).
    { id: 'languages', level: 1, at: '/stat_block/statistics/languages', count: { node: 'attributes.int', plus: 1, min: 1 }, distinct: true, from: { list: 'languages' },
      effects: [{ target: 'languages', op: 'add', entry: { id: '{pick}' } }] },
  ],
};

const SKILLED_HUMAN = {
  id: 'pf2e:heritage:skilled-human', name: 'Skilled Human', type: 'heritage', source: REFS.skilled_human, json: published('skilled_human'),
  choices: [{
    id: 'skill', level: 1, from: { list: 'skills' },
    effects: [{ target: 'rank.skills.{pick}', op: 'rank', value: 1 }, { target: 'rank.skills.{pick}', op: 'rank', value: 2, level: 5 }],
  }],
};

const GUARD = {
  id: 'pf2e:background:guard', name: 'Guard', type: 'background', source: REFS.guard, json: published('guard'),
  effects: [{ target: 'rank.skills.intimidation', op: 'rank', value: 1 }],
  choices: [
    boosts('boost-str-cha', 1, 1, ['str', 'cha']), boosts('boost-free', 1, 1),
    { id: 'lore', level: 1, options: ['legal_lore', 'warfare_lore'], new: 'skill', effects: [{ target: 'rank.skills.{pick}', op: 'rank', value: 1 }] },
  ],
  grants: [{ id: 'quick-coercion', level: 1, ref: REFS.quick_coercion, feat_kind: 'skill' }],
};

const FIGHTER = {
  id: 'pf2e:class:fighter', name: 'Fighter', type: 'class', source: REFS.fighter, json: published('fighter'),
  nodes: { 'class.trait': { base: 0, data: { value: 'fighter' } } },
  effects: [
    { target: 'hp_max', compute: module('fighter:hp', ({ graph }) => (10 + graph.resolve('attributes.con')) * graph.resolve('level')) },
    ...[['perception', 2], ['saves.fortitude', 2], ['saves.reflex', 2], ['saves.will', 1], ['class_dc', 1],
      ['armor.unarmored', 1], ['armor.light', 1], ['armor.medium', 1], ['armor.heavy', 1],
      ['weapons.unarmed', 2], ['weapons.simple', 2], ['weapons.martial', 2], ['weapons.advanced', 1]]
      .map(([n, value]) => ({ target: `rank.${n}`, op: 'rank', value })),
  ],
  choices: [
    { id: 'key-attribute', level: 1, options: ['str', 'dex'], effects: [{ target: 'attributes.{pick}', value: 1 }, { target: 'class_dc', from: 'attributes.{pick}', bonus_type: 'ability' }] },
    { id: 'class-skill', level: 1, options: ['acrobatics', 'athletics'], effects: [{ target: 'rank.skills.{pick}', op: 'rank', value: 1 }] },
    { id: 'skills', level: 1, count: { node: 'attributes.int', plus: 3, min: 0 }, distinct: true, from: { list: 'skills' }, effects: [{ target: 'rank.skills.{pick}', op: 'rank', value: 1 }] },
    feat('fighter-feat-1', 1, { traits: ['fighter'], level: { max: 1 } }, 'class'),
    feat('fighter-feat-2', 2, { traits: ['fighter'], level: { max: 2 } }, 'class'),
    feat('fighter-feat-4', 4, { traits: ['fighter'], level: { max: 4 } }, 'class'),
    feat('skill-feat-2', 2, { traits: ['skill'], level: { max: 2 } }, 'skill'),
    feat('skill-feat-4', 4, { traits: ['skill'], level: { max: 4 } }, 'skill'),
    feat('general-feat-3', 3, { traits: ['general'], level: { max: 3 } }, 'general'),
    skillIncrease('skill-increase-3', 3), skillIncrease('skill-increase-5', 5),
  ],
  grants: [
    { id: 'reactive-strike', level: 1, ref: { id: 'pf2e:class-feature:fighter:reactive-strike' } },
    { id: 'shield-block', level: 1, ref: REFS.shield_block, feat_kind: 'general' },
    { id: 'bravery', level: 3, ref: { id: 'pf2e:class-feature:fighter:bravery' } },
    { id: 'weapon-mastery', level: 5, ref: { id: 'pf2e:class-feature:fighter:weapon-mastery' } },
  ],
};

// A class feature has no pfsrd2 record of its own: it names its class's record and the feature there, which holds its text.
const feature = (id, name, rest = {}) => ({ id: `pf2e:class-feature:fighter:${id}`, name, type: 'class_feature', class: REFS.fighter, feature: name, ...rest });
const FEATURES = [
  feature('reactive-strike', 'Reactive Strike'),
  feature('bravery', 'Bravery', { effects: [{ target: 'rank.saves.will', op: 'rank', value: 2 }] }),
  // Fighter weapon mastery: master in one weapon group's simple and martial weapons (Player Core p. 143). It also makes
  // that group's advanced weapons expert; that rank isn't recorded in 0.1 (see the schema's weapon_groups), so it's left out.
  feature('weapon-mastery', 'Fighter Weapon Mastery', {
    choices: [{ id: 'group', level: 5, options: GROUPS, effects: [{ target: 'rank.weapon_groups.{pick}', op: 'rank', value: 3 }] }],
  }),
];

const NATURAL_AMBITION = {
  id: 'pf2e:feat:natural-ambition', name: 'Natural Ambition', type: 'feat', source: REFS.natural_ambition, level: 1, traits: ['human'],
  choices: [feat('class-feat', 1, { traits: [{ node: 'class.trait' }], level: { max: 1 } }, 'class')],
};
const TOUGHNESS = { id: 'pf2e:feat:toughness', name: 'Toughness', type: 'feat', source: REFS.toughness, level: 1, traits: ['general'], effects: [{ target: 'hp_max', from: 'level' }] };
// Feats whose effects aren't numbers on the sheet: a record with no effects (labs.md §6, "not encoded").
const plain = (key, type = 'feat', rest = {}) => ({ id: `pf2e:${type}:${key.replaceAll('_', '-')}`, name: REFS[key].name, type, source: REFS[key], ...rest });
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
const item = (key, aonid, obj, stat_block) => ({ name: REFS[key].name, aonid, 'game-obj': obj, stat_block });
const SCALE_MAIL = {
  ...plain('scale_mail', 'armor'),
  json: item('scale_mail', 45, 'Armor', { defense: { ac_bonus: { bonus_type: 'armor', bonus_value: 3, subtype: 'ac', type: 'bonus' } } }),
  effects: [
    { target: 'ac', value: 3, bonus_type: 'item' },
    { target: 'ac', compute: module('armor:dex-cap-2', ({ graph }) => Math.min(graph.resolve('attributes.dex'), 2)), bonus_type: 'ability' },
    { target: 'ac', compute: prof('rank.armor.medium') },
    { target: 'speed', compute: module('armor:speed-5-str-2', ({ graph }) => (graph.resolve('attributes.str') >= 2 ? 0 : -5)) },
  ],
};
const LONGSWORD = {
  ...plain('longsword', 'weapon'),
  json: item('longsword', 386, 'Weapons', {
    traits: [{ name: 'Versatile', value: 'P', type: 'trait' }],
    offense: { weapon_modes: [{ subtype: 'melee', damage: [{ damage_type: 'slashing', dice_count: 1, die_size: 8, formula: '1d8' }] }] },
  }),
  // Each equipped weapon is its own Strike: {app} in every node (doc 14 §1). The character document places it.
  strikes: { melee: { mode: 'melee' } },
  nodes: {
    'strikes.{app}.melee.attack': { base: 0 },
    'strikes.{app}.melee.map2': { base: -5 },
    'strikes.{app}.melee.map3': { base: -10 },
  },
  damage: { 'strikes.{app}.melee.damage': { components: [{ count: 1, die: 8, flat: 0, type: 'slashing' }] } },
  effects: [
    { target: 'strikes.{app}.melee.attack', from: 'attributes.str', bonus_type: 'ability' },
    { target: 'strikes.{app}.melee.attack', compute: prof('rank.weapons.martial', 'rank.weapon_groups.sword') },
    { target: 'strikes.{app}.melee.map2', from: 'strikes.{app}.melee.attack' },
    { target: 'strikes.{app}.melee.map3', from: 'strikes.{app}.melee.attack' },
    { target: 'strikes.{app}.melee.damage.0.flat', from: 'attributes.str', bonus_type: 'ability' },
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

// Each record with a published one goes through mergeOverlay, as a host's loadRecord does (doc 14 §6).
export const RECORDS = [
  CHARACTER, HUMAN, SKILLED_HUMAN, GUARD, FIGHTER, ...FEATURES, NATURAL_AMBITION, TOUGHNESS, SCALE_MAIL, LONGSWORD, STEEL_SHIELD,
  ...Object.entries(FEATS).map(([k, [level, traits]]) => plain(k, 'feat', { level, traits })),
].map(({ json, ...overlay }) => (json ? mergeOverlay(json, overlay) : overlay));
