// The Rogue's class features (Player Core pp. 166–169), as the Fighter's (class_feature/fighter.js). Debilitating Strike and
// Master Strike are triggered free actions: the sheet lists them from the class's record (pf2e/character.js).
import { OFF_GUARD } from '../../strikes.js';

const ROGUE = { name: 'Rogue', entry_id: '0935cedd-f240-49ab-adf9-c0b7ecd29142', game_id: 'dc82a534472888429a887479af51920e', version: '1.0', book: 'Player Core', page: 164 };
const feature = (id, name, rest = {}) => ({ id: `pf2e:class-feature:rogue:${id}`, name, type: 'class_feature', class: ROGUE, feature: name, ...rest });
const rank = (n, value) => ({ target: `rank.${n}`, op: 'rank', value });
const each = (names, value) => names.map((n) => rank(n, value));
const degree = (save, id, from, to, text) => ({ target: `degrees.saves.${save}`, op: 'add', entry: { id, from, to, text } });
const better = (save, id, text) => degree(save, id, 'success', 'critical_success', text);
// Rules that change no number: the feature's printed text.
const printed = (id, name) => ({ target: 'abilities.automatic', op: 'add', entry: { id, name, printed: true } });
const LIGHT = ['armor.light', 'armor.unarmored'];
const WEAPONS = ['weapons.simple', 'weapons.martial', 'weapons.unarmed'];

export default [
  // The Avenger racket is for Avengers, as the Ranger's Vindication edge is for Vindicators.
  feature('rogues-racket', "Rogue's Racket", {
    nodes: { 'rogue.avenger': { list: true } },
    choices: [{ id: 'racket', level: 1, from: { type: 'subclass', class: 'rogue', kind: 'racket', any: [{ not_traits: ['avenger'] }, { on_list: { list: 'rogue.avenger', off: 'for Avengers' } }] } }],
  }),
  // Each Strike it reaches reads the dice (pf2e/strikes.js).
  feature('sneak-attack', 'Sneak Attack', { effects: [1, 5, 11, 17].map((level) => ({ target: 'sneak_attack.dice', value: 1, level })) }),
  feature('surprise-attack', 'Surprise Attack', { effects: [printed('surprise_attack', 'Surprise Attack')] }),
  feature('deny-advantage', 'Deny Advantage', { effects: [printed('deny_advantage', 'Deny Advantage')] }),
  // "against an off-guard creature while using an agile or finesse weapon or an agile or finesse unarmed attack": a Strike
  // that's both counts once, by its type.
  feature('weapon-tricks', 'Weapon Tricks', {
    effects: [...each(WEAPONS, 2), ...['agile', 'finesse'].map((t) => ({ target: 'strikes.*.*.critical_specialization', value: 1, bonus_type: 'critical_specialization', where: { traits: t }, against: OFF_GUARD }))],
  }),
  feature('evasive-reflexes', 'Evasive Reflexes', { effects: [rank('saves.reflex', 3), better('reflex', 'evasive-reflexes', 'When you roll a success on a Reflex save, you get a critical success instead.')] }),
  feature('perception-mastery', 'Perception Mastery', { effects: [rank('perception', 3)] }),
  feature('weapon-specialization', 'Weapon Specialization', { effects: [{ target: 'weapon_specialization', op: 'rank', value: 1 }] }),
  feature('debilitating-strike', 'Debilitating Strike'),
  feature('rogue-resilience', 'Rogue Resilience', { effects: [rank('saves.fortitude', 2), better('fortitude', 'rogue-resilience', 'When you roll a success on a Fortitude save, you get a critical success instead.')] }),
  feature('rogue-expertise', 'Rogue Expertise', { effects: [rank('class_dc', 2)] }),
  // The half damage on a failure is text: it changes no roll.
  feature('greater-rogue-reflexes', 'Greater Rogue Reflexes', {
    effects: [rank('saves.reflex', 4), degree('reflex', 'greater-rogue-reflexes', 'critical_failure', 'failure', 'When you roll a critical failure on a Reflex save, you get a failure instead.'),
      { target: 'abilities.automatic', op: 'add', entry: { id: 'greater_rogue_reflexes', name: 'Greater Rogue Reflexes', text: 'When you roll a failure on a Reflex save against a damaging effect, you take half damage.' } }],
  }),
  feature('light-armor-expertise', 'Light Armor Expertise', { effects: each(LIGHT, 2) }),
  feature('master-tricks', 'Master Tricks', { effects: each(WEAPONS, 3) }),
  feature('perception-legend', 'Perception Legend', { effects: [rank('perception', 4)] }),
  feature('double-debilitation', 'Double Debilitation', { effects: [printed('double_debilitation', 'Double Debilitation')] }),
  feature('greater-weapon-specialization', 'Greater Weapon Specialization', { effects: [{ target: 'weapon_specialization', op: 'rank', value: 2 }] }),
  feature('agile-mind', 'Agile Mind', { effects: [rank('saves.will', 3), better('will', 'agile-mind', 'When you roll a success at a Will save, you get a critical success instead.')] }),
  feature('light-armor-mastery', 'Light Armor Mastery', { effects: each(LIGHT, 3) }),
  feature('master-strike', 'Master Strike', { effects: [rank('class_dc', 3)] }),
];
