// The Fighter's class features (Player Core pp. 138–140). A class feature has no pfsrd2 record of its own: it names its
// class's record and the feature there, which holds its text. Rank increases are rules; the rest is not_encoded.
import { WEAPON_GROUPS } from '../../rules.js';

const FIGHTER = { name: 'Fighter', entry_id: '7ecfd54a-8eda-4731-83a6-9a3917d45316', game_id: 'c6ee5aaa5b9003079e9408e18e639f2b', version: '1.0', book: 'Player Core', page: 136 };
const feature = (id, name, rest = {}) => ({ id: `pf2e:class-feature:fighter:${id}`, name, type: 'class_feature', class: FIGHTER, feature: name, ...rest });
const rank = (n, value) => ({ target: `rank.${n}`, op: 'rank', value });
const each = (names, value) => names.map((n) => rank(n, value));
// A save's success that becomes a critical success, with the printed sentence a host shows beside the save (fc82.11).
const better = (save, id, text, traits) => ({ target: `degrees.saves.${save}`, op: 'add', entry: { id, from: 'success', to: 'critical_success', ...(traits ? { traits } : {}), text } });
const ARMOR = ['armor.light', 'armor.medium', 'armor.heavy', 'armor.unarmored'];
const WEAPONS = ['weapons.simple', 'weapons.martial', 'weapons.unarmed'];
// One weapon group: its simple and martial weapons and unarmed attacks to one rank, its advanced weapons to another.
const group = (level, value, advanced, rest = {}) => ({ id: 'group', level, options: WEAPON_GROUPS, ...rest,
  effects: [rank('weapon_groups.{pick}', value), rank('weapon_groups_advanced.{pick}', advanced)] });

export default [
  // "You gain the Reactive Strike reaction": the action, Player Core p. 138 (fc82.13).
  feature('reactive-strike', 'Reactive Strike', { effects: [{ target: 'abilities.reactive', op: 'add', entry: { id: 'reactive_strike', name: 'Reactive Strike', aonid: 2256, game_obj: 'Actions' } }] }),
  feature('bravery', 'Bravery', {
    // "Anytime you gain the frightened condition, reduce its value by 1": gaining() reads it (fc82.29).
    effects: [rank('saves.will', 2), better('will', 'bravery', 'When you roll a success at a Will save against a fear effect, you get a critical success instead.', ['fear']),
      { target: 'condition_gained.frightened', value: -1 }],
  }),
  feature('weapon-mastery', 'Fighter Weapon Mastery', {
    choices: [group(5, 3, 2)],
    effects: [{ target: 'critical_specialization.master', op: 'rank', value: 1 }],
  }),
  // "+2 circumstance bonus to Perception checks for initiative": a switch. Every record meaning initiative keeps the label
  // 'for initiative', since switches are shared by label (521-Architect, fc82.12).
  feature('battlefield-surveyor', 'Battlefield Surveyor', { effects: [rank('perception', 3), { target: 'perception', value: 2, bonus_type: 'circumstance', situation: 'for initiative' }] }),
  feature('weapon-specialization', 'Weapon Specialization', { effects: [{ target: 'weapon_specialization', op: 'rank', value: 1 }] }),
  feature('battle-hardened', 'Battle Hardened', { effects: [rank('saves.fortitude', 3), better('fortitude', 'battle-hardened', 'When you roll a success on a Fortitude save, you get a critical success instead.')] }),
  // "During daily preparations, gain one fighter feat of 8th level or lower ... until your next daily preparations": a
  // fighter feat slot whose pick is meant to change daily (daily: true, fc82.13; 521-Architect). Feat prerequisites
  // aren't checked for any pick yet.
  feature('combat-flexibility', 'Combat Flexibility', {
    choices: [{ id: 'feat', level: 9, feat_kind: 'class', daily: true, from: { type: 'feat', traits: ['fighter'], level: { max: 8 } } }],
    not_encoded: ['The daily fighter feat must be one whose prerequisites you meet and that you don\'t already have.'],
  }),
  feature('armor-expertise', 'Armor Expertise', { effects: [...each(ARMOR, 2), ...['medium', 'heavy'].map((c) => ({ target: `armor_specialization.${c}`, op: 'rank', value: 1 }))] }),
  feature('fighter-expertise', 'Fighter Expertise', { effects: [rank('class_dc', 2)] }),
  feature('weapon-legend', 'Weapon Legend', { effects: [...each(WEAPONS, 3), rank('weapons.advanced', 2)], choices: [group(13, 4, 3, { optional: true, text: 'You can select one weapon group.' })] }),
  feature('greater-weapon-specialization', 'Greater Weapon Specialization', { effects: [{ target: 'weapon_specialization', op: 'rank', value: 2 }] }),
  // "you can gain two fighter feats instead of one. While the first feat must still be 8th level or lower, the second feat
  // can be up to 14th level": one more daily slot, this feature's.
  feature('improved-flexibility', 'Improved Flexibility', {
    choices: [{ id: 'feat', level: 15, feat_kind: 'class', daily: true, from: { type: 'feat', traits: ['fighter'], level: { max: 14 } } }],
    not_encoded: ['The second daily fighter feat must be one whose prerequisites you meet and that you don\'t already have; the first daily feat can meet its prerequisites.'],
  }),
  feature('tempered-reflexes', 'Tempered Reflexes', { effects: [rank('saves.reflex', 3), better('reflex', 'tempered-reflexes', 'When you roll a success on a Reflex save, you get a critical success instead.')] }),
  feature('armor-mastery', 'Armor Mastery', { effects: each(ARMOR, 3) }),
  feature('versatile-legend', 'Versatile Legend', { effects: [...each(WEAPONS, 4), rank('weapons.advanced', 3), rank('class_dc', 3)] }),
];
