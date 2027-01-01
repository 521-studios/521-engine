// Vetted compute modules, keyed by cmp:<first 12 hex of the sha256 of the function's source>
// (test/pf2e-modules.test.js checks the ids).

// HP follows Con: a creature's HP holds Con x level.
const conTimesLevel = ({ graph }) => graph.resolve('attributes.con') * graph.resolve('rules_level');

// Drained (Player Core p. 443): max HP down by level (minimum 1) times the drained value.
const drainedHp = ({ graph }) => -Math.max(1, graph.resolve('rules_level')) * graph.resolve('conditions.drained');

// A character's proficiency bonus (Player Core p. 13): 2 per rank plus level when trained, else 0. One module serves
// every ranked number: the effect names its rank node in args (doc 14 §2).
const proficiency = ({ graph, args }) => {
  const r = graph.resolve(args.rank);
  return r > 0 ? 2 * r + graph.resolve('level') : 0;
};

// An attribute modifier from its boosts less its flaws (Player Core p. 19): a boost to a modifier already +4 or higher
// is a partial boost, and two of them raise it by 1. Flaws come at 1st level, before any boost can pass +4.
const boosted = ({ graph, args }) => {
  const r = graph.resolve(args.raw);
  return r > 4 ? 4 + Math.floor((r - 4) / 2) : r;
};

// A level_value mark's number at the level (levelValueAt in level.js, which a test compares it with): a companion's resistance.
const levelValue = ({ graph, args }) => {
  const l = graph.resolve('level');
  return Math.max(args.minimum ?? 0, args.steps ? (args.steps.findLast(([from]) => from <= l) ?? args.steps[0])[1] : Math.floor(args.times * l));
};
// Arctic Elf (Player Core p. 47): cold resistance equal to half your level (minimum 1).
const halfLevelMin1 = ({ graph }) => Math.max(1, Math.floor(graph.resolve('level') / 2));

// A Strike's rank (Player Core p. 13): the better of its weapon category's and its group's. Familiarity (fc82.39: "you
// treat any of these that are martial weapons as simple weapons and any that are advanced weapons as martial weapons")
// adds the simpler category's ranks while the Strike's familiar node is above 0.
const strikeRank = ({ graph, args }) => Math.max(...[...args.ranks, ...(args.familiar && graph.resolve(args.familiar.node) > 0 ? args.familiar.ranks : [])].map((n) => graph.resolve(n)));

// A Strike's proficiency bonus: level + 2 per rank. Untrained it is 0, or the level while the untrained node is above 0
// (Martial Experience, Player Core p. 64).
const strikeProficiency = ({ graph, args }) => {
  const r = graph.resolve(args.rank);
  return r > 0 ? 2 * r + graph.resolve('level') : args.untrained !== undefined && graph.resolve(args.untrained) > 0 ? graph.resolve('level') : 0;
};

// Finesse (Player Core p. 282): the attack uses Strength or Dexterity, whichever is better. Damage stays Strength.
const finesse = ({ graph }) => Math.max(graph.resolve('attributes.str'), graph.resolve('attributes.dex'));

// A class's Hit Points: its printed number plus Con, "at 1st level and every level thereafter" (the Fighter, Player Core p. 137).
const classHp = ({ graph, args }) => (args.hp + graph.resolve('attributes.con')) * graph.resolve('level');

// Unarmored (Armor Class, Player Core p. 271): Dex and unarmored proficiency count only while no armor is worn; armor gives its own.
const whileUnarmored = ({ graph, args }) => (graph.resolve('armor.worn') > 0 ? 0 : graph.resolve(args.node));

// Weapon specialization (the Fighter, Player Core p. 139; 20 classes print it): extra damage by the Strike's rank,
// 2/3/4 at expert/master/legendary, and 4/6/8 with greater weapon specialization; nothing below expert.
const weaponSpecialization = ({ graph, args }) => [[0, 0, 0, 0, 0], [0, 0, 2, 3, 4], [0, 0, 4, 6, 8]][Math.min(2, graph.resolve('weapon_specialization') + (args.more ?? 0))]?.[graph.resolve(args.rank)] ?? 0;

// Armor's Dex cap (Armor Class, Player Core p. 271): Dex counts up to the cap.
const dexCap = ({ graph, args }) => Math.min(graph.resolve('attributes.dex'), args.cap);

// Armor's Speed penalty (Player Core p. 271): meeting its Strength value takes 5 feet off it, so -5 becomes 0 and -10
// becomes -5; with no printed Strength value it is never met. Each Speed node's data.min keeps it from going below 5 feet, and a Speed of 0 stays 0.
const armorSpeed = ({ graph, args }) => (args.strength !== undefined && graph.resolve('attributes.str') >= args.strength ? Math.min(0, args.penalty + 5) : args.penalty);

// A value that counts only while a node is above 0 (fc82.9: armor specialization, by its category's node).
const whenNode = ({ graph, args }) => (graph.resolve(args.node) > 0 ? args.value : 0);

// Armor's check penalty (Player Core p. 274): gone when you meet its Strength value, unless always is set (noisy, on
// Stealth). With no printed Strength value it is never met.
// quiet, on Stealth: the armor's rank node. Trained in it, Armored Stealth's armor.quiet (Player Core 2 p. 227) comes off the penalty, or noisy is ignored.
const armorCheck = ({ graph, args }) => {
  const quiet = args.quiet !== undefined && graph.resolve(args.quiet) > 0 ? graph.resolve('armor.quiet') : 0;
  if ((!args.always || quiet > 0) && args.strength !== undefined && graph.resolve('attributes.str') >= args.strength) return 0;
  return args.always ? args.penalty : Math.min(0, args.penalty + quiet);
};

// A grant that counts with a rank (fc82.17): value (1) while its node is set and the rank is at least min. Critical specialization
// for the Fighter's Weapon Mastery (critical_specialization.master, min 3), and Flurry's 17th-level penalties (fc82.64).
const whenRanked = ({ graph, args }) => (graph.resolve(args.node) > 0 && graph.resolve(args.rank) >= args.min ? (typeof args.value === 'string' ? graph.resolve(args.value) : args.value ?? 1) : 0);

// A finesse Strike under conditions (fc82.29 part 2, 521-Architect): the attack uses Strength or Dexterity, whichever is
// better after every penalty, and status penalties don't stack, so which is better depends on frightened and sickened too.
// With S the higher of those two, f(c, e) = max(str - max(S, e), dex - max(S, c)) is the book's attack attribute less its
// penalties. Clumsy's line is f(c, 0) - f(0, 0), enfeebled's f(c, e) - f(c, 0) (c from condition_value.clumsy); with
// FINESSE and frightened's own -S they add up to f(c, e), and each names its condition.
// ponytail: a status penalty a person adds to the attack by hand isn't in S, so the total can be off by it; read the
// node's other status lines if that matters.
const finesseClumsy = ({ graph, args }) => {
  const [str, dex, s] = [graph.resolve('attributes.str'), graph.resolve('attributes.dex'), Math.max(graph.resolve('condition_value.frightened'), graph.resolve('condition_value.sickened'))];
  const f = (c) => Math.max(str - s, dex - Math.max(s, c));
  return f(args.value) - f(0);
};
const finesseEnfeebled = ({ graph, args }) => {
  const [str, dex, s, c] = [graph.resolve('attributes.str'), graph.resolve('attributes.dex'), Math.max(graph.resolve('condition_value.frightened'), graph.resolve('condition_value.sickened')), graph.resolve('condition_value.clumsy')];
  const f = (e) => Math.max(str - Math.max(s, e), dex - Math.max(s, c));
  return f(args.value) - f(0);
};

// Drained on a character (fc82.29): max HP down by its level (minimum 1) times the value. Creatures keep drainedHp.
const drainedHpCharacter = ({ graph, args }) => -Math.max(1, graph.resolve('level')) * args.value;
// Propulsive (Player Core p. 283): half your Strength modifier to damage if it's positive, all of it if it's negative.
const propulsive = ({ graph }) => { const s = graph.resolve('attributes.str'); return s > 0 ? Math.floor(s / 2) : s; };
// A value from a level on (fc82.32: innate spell proficiency is expert from 12th, Player Core p. 298).
const fromLevel = ({ graph, args }) => (graph.resolve('level') >= args.level ? args.value : 0);
// A class's skill picks (fc82.38, 521-Architect): Intelligence plus its number, at least its floor, plus one for each
// time the class trains a skill that is already trained, before it or by the class itself, as a Cleric of a deity of Religion
// is (fc82.54): "you can select another skill" (Player Core p. 92).
const skillSlots = ({ graph, args }) => Math.max(args.min, graph.resolve('attributes.int') + args.plus)
  + args.skills.reduce((n, s) => { const t = graph.resolve(`${args.trains}.${s}`); return t > 0 ? n + t - 1 + (graph.resolve(`skills.before_class.${s}`) > 0 ? 1 : 0) : n; }, 0);
// A value by a rank node, untrained to legendary (fc82.39): Specialty Crafting's +1, +2 at master. With node and min, 0
// until that node reaches min (Intimidating Prowess's Strength +5).
const byRank = ({ graph, args }) => (args.node !== undefined && graph.resolve(args.node) < args.min ? 0 : args.by[graph.resolve(args.rank)]);
// Untrained Improvisation (Player Core p. 264): an untrained skill's proficiency bonus is level - 2, level - 1 from 5th,
// the full level from 7th.
const untrainedImprovisation = ({ graph, args }) => { const l = graph.resolve('level'); return graph.resolve(args.rank) > 0 ? 0 : Math.max(0, l >= 7 ? l : l >= 5 ? l - 1 : l - 2); };
// Elven Lore (Player Core p. 48): how many of its skills the background, heritage or class trains anyway, each giving
// another skill in its place. picks: the class's free picks count too (Ranger Dedication's "if you were already trained").
const alreadyTrained = ({ graph, args }) => args.skills.filter((s) => graph.resolve(`skills.before_class.${s}`) > 0 || graph.resolve(`skills.class_trains.${s}`) > 0
  || (args.picks === true && graph.resolve(`skills.class_picks.${s}`) > 0)).length;
// Sneak attack's dice on a Strike (Player Core p. 165): all of them if the Strike qualifies as printed, or, while any_weapon
// is above 0 (Ruffian), if its die is within the limit; else none.
// more: a feat's extra dice on sneak attack damage you deal (Analyze Weakness), apart from the dice you'd "normally deal", which Sly Striker counts.
const sneakAttack = ({ graph, args }) => ((args.qualifies || (args.max !== undefined && graph.resolve('sneak_attack.any_weapon') > 0 && graph.resolve(args.die) <= args.max)) && graph.resolve('sneak_attack.dice') > 0 ? graph.resolve('sneak_attack.dice') + graph.resolve('sneak_attack.more') : 0);
// Sly Striker's dice on a Strike (Player Core p. 174): while the Strike could deal sneak attack damage.
const slyStriker = ({ graph, args }) => (graph.resolve(args.sneak) > 0 ? graph.resolve('sneak_attack.sly_striker') : 0);
// Ruffian's critical specialization: a root node's value while the weapon's die is within the same limit.
const smallDie = ({ graph, args }) => (graph.resolve(args.die) <= args.max ? graph.resolve(args.node) : 0);
// A finesse melee Strike's damage: Strength, or the better of Strength and Dexterity while finesse_damage.dex is above 0
// (Thief, Player Core p. 167: "you can add your Dexterity modifier to the damage roll instead").
const finesseDamage = ({ graph }) => (graph.resolve('finesse_damage.dex') > 0 ? Math.max(graph.resolve('attributes.str'), graph.resolve('attributes.dex')) : graph.resolve('attributes.str'));
// That damage under clumsy and enfeebled, as the finesse attack's lines are: together they give the better attribute after
// both penalties. Frightened and sickened don't reach damage. Without Thief, enfeebled takes its whole value and clumsy nothing.
const finesseDamageClumsy = ({ graph, args }) => {
  if (graph.resolve('finesse_damage.dex') <= 0) return 0;
  const [str, dex] = [graph.resolve('attributes.str'), graph.resolve('attributes.dex')];
  return Math.max(str, dex - args.value) - Math.max(str, dex);
};
const finesseDamageEnfeebled = ({ graph, args }) => {
  if (graph.resolve('finesse_damage.dex') <= 0) return -args.value;
  const [str, dex] = [graph.resolve('attributes.str'), graph.resolve('attributes.dex') - graph.resolve('condition_value.clumsy')];
  return Math.max(str - args.value, dex) - Math.max(str, dex);
};

// Focus Points (Player Core p. 298): one for each focus spell known that costs a point, at most 3. A spell two
// classes give is one spell, by its aonid. One with no
// name or aonid isn't on the sheet, so it counts for nothing.
const focusPoints = ({ graph }) => Math.min(3, new Set(graph.resolve('spells.focus').filter((e) => e.cantrip !== true && Number.isInteger(e.aonid) && typeof e.name === 'string' && e.name.trim() !== '').map((e) => e.aonid)).size);

// So much for each die of the damage component whose flat it's on, however many it has now: a horse's support (fc82.76). plus: a number
// more (Advantageous Assault, Player Core p. 144: "that number + 2 if you're wielding the weapon in two hands").
const perDie = ({ graph, target, args }) => args.by * graph.resolve(target.replace(/flat$/, 'count')) + (args.plus ?? 0);

// A value that counts only while a node is 0 (fc82.98.2: Incredible Movement, "whenever you're not wearing armor").
const unlessNode = ({ graph, args }) => (graph.resolve(args.node) > 0 ? 0 : args.value);
// What a Dexterity cap of +0 takes off AC (Mountain Stance, Player Core 2 p. 119): the Dexterity that counts there now,
// which what you wear may cap already.
// cap: another cap (Scaly Hide's +3); suit: false, and it's nothing in armor. Each line has bonus_type dex_cap, so of several the lowest cap counts.
const dexLost = ({ graph, args }) => {
  if (args?.suit === false && graph.resolve('armor.suit') > 0) return 0;
  return -Math.max(0, Math.min(graph.resolve('attributes.dex'), graph.resolve('armor.worn') > 0 ? graph.resolve('armor.dex_cap') : Infinity) - (args?.cap ?? 0));
};
// An item bonus to AC beside Scaly Hide's or Mountain Stance's (Drakeheart Mutagen's): those add up only with what they name, so the higher of the two counts.
const acBeyond = ({ graph, args }) => Math.max(0, args.value - graph.resolve('armor.cumulative'));
// Untrained in a skill you're trained in (Silvertongue Mutagen): its proficiency bonus, taken off.
const untrainedNow = ({ graph, args }) => { const r = graph.resolve(args.rank); return r > 0 ? -(2 * r + graph.resolve('level')) : 0; };
// Dexterity-based attack rolls (Quicksilver Mutagen), on a finesse attack: while it uses Dexterity.
// ponytail: compares the modifiers alone; a bonus that would make the lower Dexterity the better choice isn't weighed.
const finesseDexOnly = ({ graph, args }) => (graph.resolve('attributes.dex') >= graph.resolve('attributes.str') ? args.value : 0);
// A bonus to a Strike's damage by the rank you have with that Strike (Smite, Player Core 2 p. 96): by, untrained to legendary.
const byStrikeRank = ({ graph, target, args }) => args.by[graph.resolve(target.replace(/\.damage\..*$/, '.rank'))];
// Half a node, rounded down (fc82.98.3: Rage's damage with an agile weapon).
const half = ({ graph, args }) => Math.floor(graph.resolve(args.node) / 2);

// A Bomber's splash damage (Player Core 2 p. 61): "equal to your Intelligence modifier (minimum 1) instead of the normal amount".
const splashInstead = ({ graph, args }) => (graph.resolve('alchemy.splash') > 0 ? Math.max(1, graph.resolve('attributes.int')) - graph.resolve(args.normal) : 0);

// Intelligence in place of Strength or Dexterity (fc82.98.6, Player Core 2 p. 103: an attack stratagem), even when it's lower. of: the attributes the
// number may use now, the better of them. As finesse's lines above, each is counted after its own condition's penalty: clumsy and enfeebled go, stupefied comes.
const intInstead = ({ graph, args }) => {
  const v = (c) => graph.resolve(`condition_value.${c}`);
  const s = Math.max(v('frightened'), v('sickened'));
  const now = Math.max(...args.of.map((a) => graph.resolve(`attributes.${a}`) - Math.max(s, v(a === 'str' ? 'enfeebled' : 'clumsy'))));
  return graph.resolve('attributes.int') - Math.max(s, v('stupefied')) - now;
};
// Keen Recollection (Player Core 2 p. 105): an untrained skill's proficiency bonus is your level.
const untrainedLevel = ({ graph, args }) => (graph.resolve(args.rank) > 0 ? 0 : graph.resolve('level'));

export const MODULES = { 'cmp:2df31b988d51': slyStriker, 'cmp:082031233884': conTimesLevel, 'cmp:fa8096a61188': drainedHp, 'cmp:19c6dca4defd': proficiency, 'cmp:ace8ac63bcab': boosted,
  'cmp:524521368d66': halfLevelMin1, 'cmp:82c58646b5cb': strikeRank, 'cmp:d83fea3f596e': strikeProficiency, 'cmp:1f4dc005fb0e': finesse,
  'cmp:63eecabb9533': classHp, 'cmp:71c41d23f5fe': whileUnarmored,
  'cmp:b06d357768fe': weaponSpecialization,
  'cmp:74d8361084bb': dexCap, 'cmp:171ff5eba391': armorSpeed,
  'cmp:3569ab09f1df': splashInstead, 'cmp:447aa816e94c': whenNode, 'cmp:5812672af5ba': whenRanked, 'cmp:ccb3cb8ff29f': armorCheck,
  'cmp:d52e2cb5e2b4': finesseClumsy, 'cmp:2cc420320f42': finesseEnfeebled, 'cmp:4f4994b40d66': drainedHpCharacter, 'cmp:9b916efabf3c': propulsive,
  'cmp:9a9f6d7a2dbd': fromLevel, 'cmp:a83b6db429f6': skillSlots,
  'cmp:00bbace46ba6': byRank, 'cmp:5fcac980cc19': untrainedImprovisation, 'cmp:b7796dca3a43': alreadyTrained,
  'cmp:26bf677ce61e': sneakAttack, 'cmp:fe09cd947d7c': smallDie, 'cmp:4df4d85ea58a': finesseDamage, 'cmp:379d7661e25f': finesseDamageClumsy, 'cmp:a5111249930e': finesseDamageEnfeebled,
  'cmp:3aaf6e0c0773': focusPoints, 'cmp:c5db5baa5915': perDie, 'cmp:3eb66b34aca4': byStrikeRank, 'cmp:633e45e7d9dd': levelValue, 'cmp:1eeeddf87235': unlessNode, 'cmp:28c43d58157c': dexLost, 'cmp:eb6870c366c5': half,
  'cmp:180217c2bb06': intInstead, 'cmp:f90c991262e7': untrainedLevel, 'cmp:8e6e00337df0': untrainedNow, 'cmp:c39a06e728f6': finesseDexOnly, 'cmp:6b76a0454eb7': acBeyond };
export const AC_BEYOND = 'cmp:6b76a0454eb7';
export const UNTRAINED_NOW = 'cmp:8e6e00337df0';
export const FINESSE_DEX_ONLY = 'cmp:c39a06e728f6';
export const INT_INSTEAD = 'cmp:180217c2bb06';
export const UNTRAINED_LEVEL = 'cmp:f90c991262e7';
export const SPLASH_INSTEAD = 'cmp:3569ab09f1df';
export const HALF = 'cmp:eb6870c366c5';
export const UNLESS_NODE = 'cmp:1eeeddf87235';
export const DEX_LOST = 'cmp:28c43d58157c';
export const LEVEL_VALUE = 'cmp:633e45e7d9dd';
export const BY_STRIKE_RANK = 'cmp:3eb66b34aca4';
export const PER_DIE = 'cmp:c5db5baa5915';
export const HP_CON_SHARE = 'cmp:082031233884';
export const DRAINED_HP = 'cmp:fa8096a61188';
export const PROFICIENCY = 'cmp:19c6dca4defd';
export const BOOSTED = 'cmp:ace8ac63bcab';
export const HALF_LEVEL_MIN_1 = 'cmp:524521368d66';
export const STRIKE_RANK = 'cmp:82c58646b5cb';
export const STRIKE_PROFICIENCY = 'cmp:d83fea3f596e';
export const FINESSE = 'cmp:1f4dc005fb0e';
export const CLASS_HP = 'cmp:63eecabb9533';
export const WHILE_UNARMORED = 'cmp:71c41d23f5fe';
export const WEAPON_SPECIALIZATION = 'cmp:b06d357768fe';
export const DEX_CAP = 'cmp:74d8361084bb';
export const ARMOR_SPEED = 'cmp:171ff5eba391';
export const WHEN_NODE = 'cmp:447aa816e94c';
export const WHEN_RANKED = 'cmp:5812672af5ba';
export const ARMOR_CHECK = 'cmp:ccb3cb8ff29f';
export const FINESSE_CLUMSY = 'cmp:d52e2cb5e2b4';
export const FINESSE_ENFEEBLED = 'cmp:2cc420320f42';
export const DRAINED_HP_CHARACTER = 'cmp:4f4994b40d66';
export const PROPULSIVE = 'cmp:9b916efabf3c';
export const FROM_LEVEL = 'cmp:9a9f6d7a2dbd';
export const SKILL_SLOTS = 'cmp:a83b6db429f6';
export const BY_RANK = 'cmp:00bbace46ba6';
export const UNTRAINED_IMPROVISATION = 'cmp:5fcac980cc19';
export const ALREADY_TRAINED = 'cmp:b7796dca3a43';
export const SLY_STRIKER = 'cmp:2df31b988d51';
export const SNEAK_ATTACK = 'cmp:26bf677ce61e';
export const SMALL_DIE = 'cmp:fe09cd947d7c';
export const FINESSE_DAMAGE = 'cmp:4df4d85ea58a';
export const FINESSE_DAMAGE_CLUMSY = 'cmp:379d7661e25f';
export const FINESSE_DAMAGE_ENFEEBLED = 'cmp:a5111249930e';
export const FOCUS_POINTS = 'cmp:3aaf6e0c0773';
