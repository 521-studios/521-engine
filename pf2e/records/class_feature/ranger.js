// The Ranger's class features (Player Core pp. 154-156), as the Rogue's (class_feature/rogue.js). What depends on Hunt Prey is
// under one switch, HUNTED_PREY; a bonus to one action has a situation of its own.
import { BY_RANK } from '../../modules.js';
import { HUNTED_PREY } from '../../strikes.js';

const RANGER = { name: 'Ranger', entry_id: '6adeef88-33ae-44f3-aa02-f7228fccd372', game_id: '638739d6ceb8195e61454a34ee0f0bbb', version: '1.0', book: 'Player Core', page: 152 };
const feature = (id, name, rest = {}) => ({ id: `pf2e:class-feature:ranger:${id}`, name, type: 'class_feature', class: RANGER, feature: name, ...rest });
const rank = (n, value) => ({ target: `rank.${n}`, op: 'rank', value });
const each = (names, value) => names.map((n) => rank(n, value));
const degree = (save, id, from, to, text) => ({ target: `degrees.saves.${save}`, op: 'add', entry: { id, from, to, text } });
const text = (id, name, words) => ({ target: 'abilities.automatic', op: 'add', entry: { id, name, ...(words ? { text: words } : { printed: true }) } });
const ARMOR = ['armor.light', 'armor.medium', 'armor.unarmored'];
const WEAPONS = ['simple', 'martial', 'unarmed'];
const PREY_CHECKS = [['perception', 'to Seek your hunted prey'], ['skills.survival', 'to Track your hunted prey']];

export default [
  // Ranger Dedication and the Avenger give it too, and having it twice is no more.
  feature('hunt-prey', 'Hunt Prey', {
    repeatable: true,
    effects: [...PREY_CHECKS.map(([target, situation]) => ({ target, value: 2, bonus_type: 'circumstance', situation })),
      text('hunt_prey', 'Hunt Prey', "You ignore the penalty for making ranged attacks within your second range increment against the prey you're hunting.")],
  }),
  // The Vindication edge is for Vindicators: the archetype puts it on the list, and for any other Ranger it's the GM's call (521-Architect).
  feature('hunters-edge', "Hunter's Edge", {
    nodes: { 'ranger.vindicator': { list: true } },
    choices: [{ id: 'edge', level: 1, from: { type: 'subclass', class: 'ranger', kind: 'hunters_edge', any: [{ not_traits: ['vindicator'] }, { on_list: { list: 'ranger.vindicator', off: 'for Vindicators' } }] } }],
  }),
  feature('will-expertise', 'Will Expertise', { effects: [rank('saves.will', 2)] }),
  // "all such weapons and unarmed attacks when attacking your hunted prey": not advanced weapons.
  feature('ranger-weapon-expertise', 'Ranger Weapon Expertise', {
    effects: [...each(WEAPONS.map((w) => `weapons.${w}`), 2), ...WEAPONS.map((category) => ({ target: 'strikes.*.*.critical_specialization', value: 1, bonus_type: 'critical_specialization', where: { category }, against: HUNTED_PREY }))],
  }),
  feature('trackless-journey', 'Trackless Journey', { effects: [text('trackless_journey', 'Trackless Journey')] }),
  feature('natural-reflexes', 'Natural Reflexes', { effects: [rank('saves.reflex', 3), degree('reflex', 'natural-reflexes', 'success', 'critical_success', 'When you roll a success on a Reflex save, you get a critical success instead.')] }),
  feature('perception-mastery', 'Perception Mastery', { effects: [rank('perception', 3)] }),
  feature('weapon-specialization', 'Weapon Specialization', { effects: [{ target: 'weapon_specialization', op: 'rank', value: 1 }] }),
  feature('natures-edge', "Nature's Edge", { effects: [text('natures_edge', "Nature's Edge")] }),
  feature('ranger-expertise', 'Ranger Expertise', { effects: [rank('class_dc', 2)] }), // and WARDEN's (pf2e/rules.js)
  feature('wardens-endurance', "Warden's Endurance", { effects: [rank('saves.fortitude', 3), degree('fortitude', 'wardens-endurance', 'success', 'critical_success', 'When you roll a success on a Fortitude save, you get a critical success instead.')] }),
  feature('medium-armor-expertise', 'Medium Armor Expertise', { effects: each(ARMOR, 2) }),
  feature('unimpeded-journey', 'Unimpeded Journey', { nodes: { 'ranger.unimpeded_journey': { base: 0 } }, effects: [text('unimpeded_journey', 'Unimpeded Journey'), { target: 'ranger.unimpeded_journey', value: 1 }] }),
  feature('martial-weapon-mastery', 'Martial Weapon Mastery', { effects: each(WEAPONS.map((w) => `weapons.${w}`), 3) }),
  feature('greater-natural-reflexes', 'Greater Natural Reflexes', {
    effects: [rank('saves.reflex', 4), degree('reflex', 'greater-natural-reflexes', 'critical_failure', 'failure', 'When you roll a critical failure on a Reflex save, you get a failure instead.'),
      text('greater_natural_reflexes', 'Greater Natural Reflexes', 'When you fail a Reflex save against an effect that deals damage, you halve the damage you take.')],
  }),
  feature('greater-weapon-specialization', 'Greater Weapon Specialization', { effects: [{ target: 'weapon_specialization', op: 'rank', value: 2 }] }),
  feature('perception-legend', 'Perception Legend', { effects: [rank('perception', 4)] }),
  // "If you have master proficiency in Perception, you gain a +4 circumstance bonus ... when you Seek your prey", and so Survival.
  // Its warden spells are WARDEN's, and each edge has its own 17th-level part (subclass/ranger.js).
  feature('masterful-hunter', 'Masterful Hunter', {
    effects: [rank('class_dc', 3), ...PREY_CHECKS.map(([target, situation]) => ({ target, compute: BY_RANK, args: { rank: `rank.${target}`, by: [0, 0, 0, 4, 4] }, bonus_type: 'circumstance', situation })),
      text('masterful_hunter', 'Masterful Hunter', "When using a ranged weapon that you have master proficiency in, you can ignore the penalty if attacking your hunted prey within the weapon's second and third range increments.")],
  }),
  feature('medium-armor-mastery', 'Medium Armor Mastery', { effects: each(ARMOR, 3) }),
  feature('swift-prey', 'Swift Prey', { effects: [text('swift_prey', 'Swift Prey')] }),
];
