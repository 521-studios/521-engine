// The Swashbuckler's class features (in its class record, Player Core 2 pp. 160-163), as the Investigator's (class_feature/investigator.js). Panache and
// finishers are switches in play; nothing of them is saved.
import { BRAVADO, EXPLORING, FINISHER, PANACHE, precise } from '../../swashbuckler.js';
import { INCREASE_LEVELS } from '../../rules.js';

const SWASHBUCKLER = { name: 'Swashbuckler', entry_id: '40ccf118-2505-435c-b939-6941727091fc', game_id: 'dd51fa9f6fa0395f8c5d5e2e98cc75b2', version: '1.0', book: 'Player Core 2', page: 158 };
const feature = (id, name, rest = {}) => ({ id: `pf2e:class-feature:swashbuckler:${id}`, name, type: 'class_feature', class: SWASHBUCKLER, feature: name, ...rest });
const ranks = (value, ...names) => names.map((n) => ({ target: `rank.${n}`, op: 'rank', value }));
const says = (id, name, text) => ({ target: 'abilities.automatic', op: 'add', entry: { id, name, text } });
const printed = (id, name) => ({ target: 'abilities.automatic', op: 'add', entry: { id, name, printed: true } });
const degree = (save, id, from, to, text) => ({ target: `degrees.saves.${save}`, op: 'add', entry: { id, from, to, text } });
const WEAPONS = ['weapons.simple', 'weapons.martial', 'weapons.unarmed'];
const LIGHT = ['armor.light', 'armor.unarmored'];
const bravado = (value, situation, level = 1) => ({ target: 'skills.*', value, bonus_type: 'circumstance', situation, level });
const status = (target, value, level, rest = {}) => ({ target, value, bonus_type: 'status', level, ...rest });
const panache = (value, level) => ['speed', 'speed.*'].map((target) => status(target, value, level, { situation: PANACHE }));
const TRICKS = [3, 7, 15];

export default [
  feature('panache', 'Panache', { effects: [
    says('panache', 'Panache', 'You gain panache by performing actions that have the bravado trait. Tumble Through and additional actions determined by your swashbuckler’s style gain the bravado trait when you use them. The GM might determine that a check to perform a particularly daring action, such as swinging on a chandelier or sliding down a drapery, can gain the bravado trait. These checks typically involve at least a single action and a non-trivial DC. Normally, you gain and use panache only in combat encounters; when an encounter ends, you lose panache. Powerful finisher actions can be used only while you have panache and cause you to lose your panache.'),
    says('bravado', 'Bravado', 'If you succeed at the check on a bravado action, you gain panache, and if you fail (but not critically fail) the check, you gain panache but only until the end of your next turn. These effects can be applied even if the action had no other effect due to a failure or a creature’s immunity.'),
    says('finisher', 'Finisher', 'Finishers can be used only with weapons that deal additional damage with precise strike. You can use a finisher only if you have panache, and you lose your panache immediately after performing a finisher. Once you use a finisher, you can’t use actions that have the attack trait for the rest of your turn. Some finisher actions also grant an effect on a failure. Effects added on a failure don’t apply on a critical failure. If your finisher action succeeds, you can still choose to apply the failure effect instead.'),
  ] }),
  // "2 additional precision damage. If the Strike is part of a finisher, the additional damage is 2d6 precision damage instead", 1 and 1d6 more at each later
  // level: one part of the damage, whose flat number the finisher's switch turns into dice.
  feature('precise-strike', 'Precise Strike', { effects: [
    ...precise((where) => ({ target: 'strikes.*.*.damage', op: 'append', id: `precise_${where.precise}`, value: { count: 0, die: 6, flat: 2, type: 'precision', precise_strike: true }, where })),
    ...[[2, 1], [1, 5], [1, 9], [1, 13], [1, 17]].flatMap(([value, level]) => [
      ...(level > 1 ? [{ target: 'strikes.*.*.damage.*.flat', value, level, where: { precise_strike: true } }] : []),
      { target: 'strikes.*.*.damage.*.flat', value: -value, level, where: { precise_strike: true }, situation: FINISHER },
      { target: 'strikes.*.*.damage.*.count', value, level, where: { precise_strike: true }, situation: FINISHER }]),
  ] }),
  // On every skill, since a GM can let any daring check have the trait.
  feature('stylish-combatant', 'Stylish Combatant', { effects: [bravado(1, BRAVADO), ...panache(5, 1)] }),
  feature('swashbucklers-style', "Swashbuckler's Style", {
    nodes: { 'swashbuckler.skills': { list: true } },
    effects: [{ target: 'swashbuckler.skills', op: 'add', entry: { id: 'acrobatics', name: 'Acrobatics' } }],
    choices: [{ id: 'style', level: 1, from: { type: 'subclass', class: 'swashbuckler', kind: 'swashbucklers_style' } }],
  }),
  feature('confident-finisher', 'Confident Finisher', { effects: [says('confident_finisher', 'Confident Finisher [one-action] (finisher)', 'You make an incredibly graceful attack, piercing your foe’s defenses. Make a Strike with the following failure effect. Failure: You deal half your precise strike damage to the target. This damage type is that of the weapon or unarmed attack you used for the Strike.')] }),
  feature('fortitude-expertise', 'Fortitude Expertise', { effects: ranks(2, 'saves.fortitude') }),
  // A reaction: the sheet lists it from the class's record.
  feature('opportune-riposte', 'Opportune Riposte'),
  // Acrobatics or the style's skill. skill_list is read in pf2e/prerequisites.js.
  feature('stylish-tricks', 'Stylish Tricks', { choices: TRICKS.flatMap((level) => [
    { id: `increase-${level}`, level, from: { list: 'swashbuckler.skills' }, rank_levels: INCREASE_LEVELS, text: 'A skill increase you can apply only to Acrobatics or the skill from your swashbuckler’s style.', effects: [{ target: 'rank.skills.{pick}', op: 'increase' }] },
    { id: `feat-${level}`, level, feat_kind: 'skill', skill_list: 'swashbuckler.skills', text: 'This feat must be for Acrobatics or the trained skill from your swashbuckler’s style.', from: { type: 'feat', traits: ['skill'], level: { max: level }, access: ['uncommon', 'rare', 'unique'] } }]) }),
  // With panache, "your Speeds"; without, half of that to "your Speed", the land one, down to the nearest 5 feet.
  feature('vivacious-speed', 'Vivacious Speed', { effects: [[3, 10, 5], [7, 15, 5], [11, 20, 10], [15, 25, 10], [19, 30, 15]].flatMap(([level, full, half]) => [status('speed', half, level), ...panache(full, level)]) }),
  // "the critical specialization effects of all weapons for which you have expert proficiency": not unarmed attacks (pf2e/strikes.js).
  feature('weapon-expertise', 'Weapon Expertise', { effects: [...ranks(2, ...WEAPONS), { target: 'critical_specialization.expert_weapons', value: 1 }] }),
  feature('confident-evasion', 'Confident Evasion', { effects: [...ranks(3, 'saves.reflex'), degree('reflex', 'confident-evasion', 'success', 'critical_success', 'When you roll a success on a Reflex save, you get a critical success instead.')] }),
  feature('weapon-specialization', 'Weapon Specialization', { effects: [{ target: 'weapon_specialization', op: 'rank', value: 1 }] }),
  // Each style's effect is the style's own (styleRules in pf2e/records.js), while you have this.
  feature('exemplary-finisher', 'Exemplary Finisher'),
  feature('swashbuckler-expertise', 'Swashbuckler Expertise', { effects: [...ranks(2, 'class_dc'), bravado(2, BRAVADO)] }),
  feature('continuous-flair', 'Continuous Flair', { effects: [bravado(2, EXPLORING)] }),
  feature('perception-mastery', 'Perception Mastery', { effects: ranks(3, 'perception') }),
  feature('assured-evasion', 'Assured Evasion', { effects: [...ranks(4, 'saves.reflex'), degree('reflex', 'assured-evasion', 'critical_failure', 'failure', 'When you roll a critical failure on a Reflex save, you get a failure instead.'),
    says('assured_evasion', 'Assured Evasion', 'When you roll a failure on a Reflex save against a damaging effect, you take half damage.')] }),
  feature('light-armor-expertise', 'Light Armor Expertise', { effects: ranks(2, ...LIGHT) }),
  feature('weapon-mastery', 'Weapon Mastery', { effects: ranks(3, ...WEAPONS) }),
  feature('greater-weapon-specialization', 'Greater Weapon Specialization', { effects: [{ target: 'weapon_specialization', op: 'rank', value: 2 }] }),
  feature('keen-flair', 'Keen Flair', { effects: [printed('keen_flair', 'Keen Flair')] }),
  feature('reinforced-ego', 'Reinforced Ego', { effects: [...ranks(3, 'saves.will'), degree('will', 'reinforced-ego', 'success', 'critical_success', 'When you roll a success on a Will save, you get a critical success instead.')] }),
  feature('eternal-confidence', 'Eternal Confidence', { effects: [...ranks(3, 'class_dc'),
    says('eternal_confidence', 'Eternal Confidence', 'When you Strike as part of a finisher or Opportune Riposte, you can give the Strike the failure effect from the Confident Finisher action, including the increase from Precise Finisher if you have that feat. You can do so only if the Strike uses a weapon or unarmed attack that you could use for Confident Finisher.')] }),
  feature('light-armor-mastery', 'Light Armor Mastery', { effects: ranks(3, ...LIGHT) }),
];
