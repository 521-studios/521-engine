// pf2e:rules:character (labs.md §5): the root every character is the answers to. Its numbers, ranks and lists, the
// proficiency each ranked number takes, and the slots every character has (doc 14 §1, §2). Ancestries, heritages,
// backgrounds and classes fill it in through their overlays.
import { BOOSTED, FOCUS_POINTS, FROM_LEVEL, PROFICIENCY, WHEN_RANKED, WHILE_UNARMORED } from '../../modules.js';
import { RECALL_PREY, RESISTANCES, SKILL_ATTRIBUTES, SPEEDS, TRADITIONS, WEAPON_GROUPS } from '../../rules.js';
import { VALUED_CONDITIONS } from '../../conditions.js';

const ATTRIBUTES = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const SKILLS = Object.keys(SKILL_ATTRIBUTES);
// A rank node folds (doc 14 §3), so every rank the build reads is declared here, at untrained.
const RANK = { base: 0, data: { fold: 'rank' } };
const proficient = (target, rank) => ({ target, compute: PROFICIENCY, args: { rank } });
// A boost or flaw counts on boosts.<attribute>, and the modifier is worked out from it (Player Core p. 19).
const boosts = (id, level, count) => ({ id, level, count, distinct: true, options: ATTRIBUTES, effects: [{ target: 'boosts.{pick}', value: 1 }] });
// feat_kind: the slot's kind, for the character document (an archetype feat in a class slot is a class feat).
// A filter value { node: 'ancestry.trait' } reads the node's data.value (doc 14 §4).
// An ancestry feat has a trait the ancestry.feat_traits list holds (fc82.6): the ancestry's name, and a versatile
// heritage's own (Aiuvarin's aiuvarin and elf).
const ancestryFeat = (level) => ({ id: `ancestry-feat-${level}`, level, feat_kind: 'ancestry', from: { type: 'feat', any_trait: { list: 'ancestry.feat_traits', empty: 'choose an ancestry first' }, level: { max: level } } });


// Every character's Fist (Player Core p. 277), granted, shown while unarmed.fist is above 0: an animal attack replaces it.
const FIST = { name: 'Fist', entry_id: 'c01d2f4d-3983-4fe9-b945-8dd4ebdb6673', game_id: '41420393d7c15ebb1be50bdddce737fc', version: '1.0', book: 'Player Core', page: 277 };

export default {
  id: 'pf2e:rules:character', name: 'Character', type: 'rule',
  // A granted resistance is bonus_type resistance: two to one type don't add, the highest counts (Player Core p. 408).
  // multiple_attack is a lower multiple attack penalty (Flurry, fc82.64): two of them don't add, the lowest penalty counts.
  // A granted Speed is bonus_type speed: a second climb Speed is another way to climb, so the faster counts (521-Architect,
  // #115). An increase ("+10 feet") is untyped and adds on top.
  stacking: { dex_cap: 'highest', status: 'highest', striking: 'highest', circumstance: 'highest', item: 'highest', resistance: 'highest', speed: 'highest', familiar_abilities: 'highest', armor_specialization: 'highest', critical_specialization: 'highest', spell_rank: 'highest', strike_rank: 'highest', armor_rank: 'highest', multiple_attack: 'highest', snares: 'highest', die_step: 'highest', ancestry_speed: 'highest', condition_value: 'highest', finesse_clumsy: 'highest', untrained: 'highest', cursebound_max: 'highest' },
  nodes: {
    // What the character holds (fc82.2): published fields and overlays add entries; ancestry.senses is only the
    // ancestry's, for a heritage's 'or darkvision if your ancestry already has low-light vision'.
    'unarmed.fist': { base: 1 },
    // Weapon specialization's tier, not a proficiency: 0 none, 1 weapon specialization, 2 greater. It folds as a rank
    // does, so the higher feature wins whatever the order.
    'weapon_specialization': RANK,
    // Above 0, your level is your proficiency bonus with a weapon you're untrained in (Martial Experience, fc82.39).
    'weapons.untrained_level': { base: 0 },
    // Above 0: Haft Striker Stance lists a two-handed weapon's haft, Far Shot doubles weapons' range increments (fc82.64), and Far Lobber makes a bomb's 30 feet.
    // Snares (fc82.65): formulas is every formula known, snares or not; snares.access the traits of uncommon snares a feat gives
    // access to; dc_min the least save DC of a snare you set; survival above 0, Survival can stand for Crafting. The rest are switches a feat sets.
    formulas: { list: true }, 'snares.access': { list: true }, 'snares.crafting': { base: 0 }, 'snares.dc_min': { base: 0 }, 'snares.vicious': { base: 0 }, 'snares.survival': { base: 0 }, 'snares.ubiquitous': { base: 0 }, 'snares.plentiful': { base: 0 },
    // Alchemy (fc82.98.5): the day's items, the most vials and how many 10 minutes regain, your class DC once infused items can use it. The rest are a research field's.
    ...Object.fromEntries(['items', 'vials', 'vials_regained', 'save_dc', 'mutagen_hp', 'two_mutagens', 'mutant_physique', 'crafting_for_medicine', 'splash', 'poison_vial', 'bomber_vials'].map((n) => [`alchemy.${n}`, { base: 0 }])), 'alchemy.acid_vial': { base: 1 },
    // The Druid orders you're a member of: an animal companion's access reads it for anyone.
    'druid.orders': { list: true },
    // Above 0 for a Ranger, for a rule that only a Ranger uses.
    'class.ranger': { base: 0 },
    // Above 0 for a tradition a class of yours casts (Adapted Cantrip's "other than your own").
    ...Object.fromEntries(TRADITIONS.map((t) => [`tradition.${t}`, { base: 0 }])),
    'stance.haft_striker': { base: 0 }, 'weapons.far_shot': { base: 0 }, 'weapons.far_lobber': { base: 0 },
    // The rank in your deity's favored weapon, which the deity's own line gives its Strikes (records.js deityRules, fc82.54), and
    // 1 for the skill your deity trains, which each class with a deity counts as its own.
    'rank.weapons.favored': RANK,
    ...Object.fromEntries(SKILLS.map((s) => [`deity.trains.${s}`, { base: 0 }])),
    // Its granted spells and domains, for a class's choices to read, and the font: the spells you can put in its slots. Two
    // fonts are a choice, so deity.font_choices is 1 (the count of the class's font choice).
    'deity.spells': { list: true }, 'deity.domains': { list: true }, 'deity.alternate_domains': { list: true }, 'deity.font': { list: true }, 'deity.font_choices': { base: 0 }, 'deity.allows.heal': { base: 0 }, 'champion.causes': { list: true }, 'deity.allows.harm': { base: 0 },
    // What a doctrine or feat gives Strikes with the favored weapon, and above 0 in simple if one is simple or unarmed.
    'favored.critical': { base: 0 }, 'favored.die_step': { base: 0 }, 'favored.deific_step': { base: 0 }, 'favored.simple': { base: 0 },
    // 1 for each Multilingual feat, which gives a Nomadic Halfling another language (fc82.40).
    'feats.multilingual': { base: 0 },
    // Sneak attack (the Rogue, fc82.41): its dice, and above 0 in any_weapon, any weapon within the Ruffian's die limit takes it.
    'sneak_attack.dice': { base: 0 }, 'sneak_attack.more': { base: 0 }, 'sneak_attack.any_weapon': { base: 0 }, 'sneak_attack.sly_striker': { base: 0 },
    // Above 0, a finesse melee Strike's damage can use Dexterity (Thief).
    'finesse_damage.dex': { base: 0 },
    // Critical specialization for weapons within the Ruffian's die limit; each Strike reads it with its own die.
    'critical_specialization.small_die': { base: 0 },
    // A grant of critical specialization for Strikes at master or better (0 or 1): the Fighter's Weapon Mastery. Each
    // Strike reads it with its own ranks (pf2e/strikes.js, fc82.17).
    'critical_specialization.master': RANK, 'critical_specialization.expert_weapons': { base: 0 },
    // Elegant Buckler: what a raised buckler gives on top of its own bonus (pf2e/character.js).
    'shields.buckler': { base: 0 },
    // What Raise a Shield gives with the shield you have, for a feat that puts it on another number (Reflexive Shield).
    'shields.bonus': { base: 0 },
    // Whether armor specialization applies to medium and heavy armor (0 or 1): a class feature sets it, and each armor
    // reads its own category's (pf2e/armor.js).
    'armor_specialization.medium': RANK, 'armor_specialization.heavy': RANK,
    // Chain's and wood's numbers for when you're critically hit (fc82.18): bonus_type armor_specialization, the highest
    // counts. character.js shows each as an automatic ability; the consumer applies it.
    'armor_specialization.critical_reduction': { base: 0 }, 'armor_specialization.critical_retaliation': { base: 0 },
    // How many suits of armor are worn: each armor adds 1 (pf2e/armor.js), and the unarmored numbers count only at 0. You
    // wear one suit, so more is marked over_max (fc82.8). Explorer's Clothing counts too, so a "while unarmored" class
    // feature must read something else.
    'armor.worn': { base: 0, data: { max: 1 } },
    'armor.unarmored_bonus': { base: 0 },
    // Above 0 in light, medium or heavy armor.
    'armor.suit': { base: 0 },
    'armor.cumulative': { base: 0 }, // Scaly Hide's or Mountain Stance's bonus to AC, for another item bonus to compare with
    'armor.dex_cap': { base: 0 }, // what's worn caps Dexterity at, 99 if nothing; read only while armor.worn is above 0
    'armor.quiet': { base: 0 }, // Armored Stealth
    // Your rank in what you wear, or in unarmored defense (Outwit, fc82.64).
    'armor.rank': { base: 0 },
    // Above 0 from 17th level: Flurry's lower penalties with a weapon you're a master in, and Outwit's +4 with a Lore you are.
    'flurry.master': { base: 0 }, 'outwit.master': { base: 0 },
    // Innate spells (fc82.10): plain data, { id: '<tradition>:<spell>', name, tradition, cantrip, rank, uses, aonid, ref }, written by
    // character.js as '<Tradition> Innate Spells'. rank and uses (a day, 1 if left out) are a number or a number node's name; a cantrip without a rank is automatic.
    'spells.innate': { list: true },
    // Focus spells (fc82.42): plain data, { id: '<class>:<spell>', name, aonid, class, block, cantrip? }, written by character.js under block's
    // name. The focus pool is one point for each focus spell known that costs one, at most 3 (Player Core p. 298), worked
    // out from the list, so a spell two sources or classes give counts once; a focus cantrip costs none.
    'spells.focus': { list: true },
    // An elementalist's (fc82.66; archetype/elementalist.js): 1 for one, and the elements in its philosophy and outside it.
    'feats.disallowed': { list: true }, // by entry id: a class archetype's
    'spells.elementalist': { base: 0 }, 'spells.elements': { list: true }, 'spells.other_elements': { list: true },
    focus_points: { base: 0 },
    // Reactions (fc82.13): plain data, { id, name, aonid, game_obj }, written by character.js under reactive_abilities.
    'abilities.reactive': { list: true },
    // Automatic abilities (fc82.14): plain data, { id, name, text?, aonid?, game_obj?, on?, printed? }, written by
    // character.js under automatic_abilities, or the Hit Points line's when on is 'hitpoints'.
    'abilities.automatic': { list: true },
    // What gaining a condition with a value changes it by (fc82.29): Bravery's -1 to frightened. gaining() reads it.
    ...Object.fromEntries(VALUED_CONDITIONS.map((k) => [`condition_gained.${k}`, { base: 0 }])),
    // The highest cursebound value an Oracle can have (fc82.98.7); 0, no curse. play() reads it.
    'cursebound.max': { base: 0 },
    // A condition's value while one is on (fc82.29 part 2): only play() loads them. A finesse Strike's condition lines
    // read these, since its better attribute depends on every status penalty.
    ...Object.fromEntries(['clumsy', 'enfeebled', 'frightened', 'sickened', 'stupefied'].map((k) => [`condition_value.${k}`, { base: 0 }])),
    // 1 for the class's key attribute (records.js keyEffects): a condition on that attribute reaches the class DC.
    ...Object.fromEntries(ATTRIBUTES.map((a) => [`key_attribute.${a}`, { base: 0 }])),
    languages: { list: true }, traits: { list: true }, senses: { list: true }, 'ancestry.senses': { list: true }, 'ancestry.feat_traits': { list: true },
    // A save's degree entries { from, to, traits?, text } (fc82.11, pf2e/degrees.js): Bravery, Battle Hardened.
    'degrees.saves.fortitude': { list: true }, 'degrees.saves.reflex': { list: true }, 'degrees.saves.will': { list: true },
    ...Object.fromEntries(SPEEDS.map((s) => [`speed.${s}`, { base: 0, data: { min: 5 } }])),
    // Every effect on one is a bonus_type resistance, so the highest counts.
    ...Object.fromEntries(RESISTANCES.map((r) => [`resistances.${r}`, { base: 0 }])),
    level: { base: 1, pointer: '/stat_block/creature_type/level' },
    ...Object.fromEntries(ATTRIBUTES.map((a) => [`attributes.${a}`, { base: 0, pointer: `/stat_block/statistics/${a}` }])),
    ...Object.fromEntries(ATTRIBUTES.map((a) => [`boosts.${a}`, { base: 0 }])),
    ...Object.fromEntries(['perception', 'saves.fortitude', 'saves.reflex', 'saves.will', 'class_dc',
      ...['unarmored', 'light', 'medium', 'heavy'].map((a) => `armor.${a}`),
      ...['unarmed', 'simple', 'martial', 'advanced'].map((w) => `weapons.${w}`), ...WEAPON_GROUPS.flatMap((g) => [`weapon_groups.${g}`, `weapon_groups_advanced.${g}`]),
      ...SKILLS.map((s) => `skills.${s}`)].map((n) => [`rank.${n}`, RANK])),
    // data.attribute: the attribute a check or DC is built on, for the conditions on it (conditions.js, fc82.29).
    perception: { base: 0, pointer: '/stat_block/senses/perception/value', data: { attribute: 'wis' } },
    'saves.fortitude': { base: 0, pointer: '/stat_block/defense/saves/fort/value', data: { attribute: 'con' } },
    'saves.reflex': { base: 0, pointer: '/stat_block/defense/saves/ref/value', data: { attribute: 'dex' } },
    'saves.will': { base: 0, pointer: '/stat_block/defense/saves/will/value', data: { attribute: 'wis' } },
    ac: { base: 10, pointer: '/stat_block/defense/ac/value', data: { attribute: 'dex' } },
    hp_max: { base: 0, pointer: '/stat_block/defense/hitpoints/0/hp' },
    // A penalty never takes a Speed below 5 feet, and a Speed of 0 stays 0 (data.min; "Penalties can't reduce your Speeds below 5 feet", Player Core p. 420).
    speed: { base: 0, data: { min: 5 }, pointer: '/stat_block/offense/speed/movement/0/value' },
    class_dc: { base: 10, pointer: '/character/class_dc' },
    // Innate spells (fc82.32, Player Core p. 298): "When you gain an innate spell, you become trained in the spell attack
    // modifier and spell DC statistics. At 12th level, these proficiencies increase to expert. Unless noted otherwise,
    // Charisma is your spellcasting attribute modifier for innate spells." The rank is outside rank.*, so it isn't in
    // proficiencies; character.js writes the numbers only on an innate spells block.
    // A spellcasting class's rank counts too, and the highest is used, never the sum (521-Architect; fc82.42).
    'spells.innate_rank': { base: 0 },
    'spells.innate_attack': { base: 0, data: { attribute: 'cha' } },
    'spells.innate_dc': { base: 10, data: { attribute: 'cha' } },
    // A skill's modifier; the host gives each one it lists a pointer (labs.md §7: the creature's skills list).
    ...Object.fromEntries(SKILLS.map((s) => [`skills.${s}`, { base: 0, data: { attribute: SKILL_ATTRIBUTES[s] } }])),
    // A skill trained before the class (fc82.38, 521-Architect): a background, or Skilled Human's pick, adds 1. Only
    // records that print no "if you're already trained" rule of their own; a give doesn't. The class's skills choice
    // gains a pick for each it also trains (Player Core p. 92). A rank, so a pick that is the only one to train a skill
    // before the class gives something, and one the background already trained doesn't (fc82.44, nothing_new).
    ...Object.fromEntries(SKILLS.map((s) => [`skills.before_class.${s}`, RANK])),
    // A skill the class trains, fixed or picked from its "X or Y" (never its free picks): each adds 1.
    ...Object.fromEntries(SKILLS.map((s) => [`skills.class_trains.${s}`, { base: 0 }])),
    // Those free picks, for a feat that asks if you were already trained (fc82.71).
    ...Object.fromEntries(SKILLS.map((s) => [`skills.class_picks.${s}`, { base: 0 }])),
  },
  effects: [
    ...ATTRIBUTES.map((a) => ({ target: `attributes.${a}`, compute: BOOSTED, args: { raw: `boosts.${a}` } })),
    { target: 'perception', from: 'attributes.wis', bonus_type: 'ability' },
    proficient('perception', 'rank.perception'),
    // Unarmored AC (Player Core p. 271): Dex and unarmored defense, while no armor is worn; armor gives its own.
    proficient('armor.unarmored_bonus', 'rank.armor.unarmored'),
    { target: 'armor.rank', compute: WHILE_UNARMORED, args: { node: 'rank.armor.unarmored' }, bonus_type: 'armor_rank' },
    { target: 'ac', compute: WHILE_UNARMORED, args: { node: 'attributes.dex' }, bonus_type: 'ability' },
    { target: 'ac', compute: WHILE_UNARMORED, args: { node: 'armor.unarmored_bonus' } },
    ...[['fortitude', 'con'], ['reflex', 'dex'], ['will', 'wis']].flatMap(([s, a]) => [
      { target: `saves.${s}`, from: `attributes.${a}`, bonus_type: 'ability' },
      proficient(`saves.${s}`, `rank.saves.${s}`),
    ]),
    proficient('class_dc', 'rank.class_dc'),
    { target: 'focus_points', compute: FOCUS_POINTS },
    { target: 'spells.innate_rank', value: 1, bonus_type: 'spell_rank' },
    { target: 'spells.innate_rank', compute: FROM_LEVEL, args: { level: 12, value: 2 }, bonus_type: 'spell_rank' },
    ...['spells.innate_attack', 'spells.innate_dc'].flatMap((n) => [{ target: n, from: 'attributes.cha', bonus_type: 'ability' }, proficient(n, 'spells.innate_rank')]),
    ...SKILLS.flatMap((s) => [
      { target: `skills.${s}`, from: `attributes.${SKILL_ATTRIBUTES[s]}`, bonus_type: 'ability' },
      { ...proficient(`skills.${s}`, `rank.skills.${s}`), bonus_type: 'proficiency' }, // named, so Crafting's can take its place (a Chirurgeon)
    ]),
  ],
  choices: [
    { id: 'level', level: 1, number: { min: 1, max: 20 }, node: 'level' },
    { id: 'ancestry', level: 1, from: { type: 'ancestry' } },
    // The ancestry's heritages and every versatile heritage, which names no ancestry (doc 14 §11).
    { id: 'heritage', level: 1, from: { type: 'heritage', ancestry: { node: 'ancestry.trait' } } },
    { id: 'background', level: 1, from: { type: 'background' } },
    { id: 'class', level: 1, from: { type: 'class' } },
    // Player Core p. 23 (ancestry feats at 1st and every 4 levels from 5th) and p. 19 (four boosts at 5th and every
    // 5 levels after).
    boosts('boosts-1', 1, 4), ...[5, 10, 15, 20].map((l) => boosts(`boosts-${l}`, l, 4)),
    ...[1, 5, 9, 13, 17].map(ancestryFeat),
  ],
  grants: [{ id: 'fist', ref: FIST, shown_while: 'unarmed.fist' }],
  // How a skill no record declared is built, once, when a pick or an effect with new: 'skill' first names it
  // (doc 14 §2). {new} is the skill's name. A new skill is a Lore, so it uses Int, and its name ends in _lore (fc82.45).
  // No class trains a Lore, so its before_class starts at 1: training one before the class gives no other pick.
  expansions: {
    skill: {
      names: { end: '_lore', text: 'not a skill or a Lore' },
      nodes: { 'skills.before_class.{new}': { base: 1, data: { fold: 'rank' } }, 'skills.class_picks.{new}': { base: 0 }, 'rank.skills.{new}': RANK, 'skills.{new}': { base: 0, data: { attribute: 'int' } } },
      effects: [
        { target: 'skills.{new}', from: 'attributes.int', bonus_type: 'ability' },
        proficient('skills.{new}', 'rank.skills.{new}'),
        { target: 'skills.{new}', compute: WHEN_RANKED, args: { rank: 'rank.skills.{new}', min: 3, node: 'outwit.master', value: 4 }, bonus_type: 'circumstance', situation: RECALL_PREY },
      ],
    },
  },
};
