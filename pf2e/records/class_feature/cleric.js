// The Cleric's class features (in its class record, Player Core p. 108), as the Wizard's (class_feature/wizard.js).
import { SKILL_ATTRIBUTES } from '../../rules.js';

const CLERIC = { name: 'Cleric', entry_id: '4edaa52d-92a0-45d9-8ad2-095324a2b43f', game_id: '9862df49d0a33cb2148cf72a9ef8a25f', version: '1.0', book: 'Player Core', page: 108 };
const feature = (id, name, rest = {}) => ({ id: `pf2e:class-feature:cleric:${id}`, name, type: 'class_feature', class: CLERIC, feature: name, ...rest });
const rank = (n, value) => ({ target: `rank.${n}`, op: 'rank', value });

export default [
  // The deity's own record gives the skill and the weapon; the skill is one this class trains, so one you had already
  // gives another pick (Player Core p. 92).
  feature('deity', 'Deity', {
    choices: [{ id: 'deity', level: 1, from: { type: 'deity' } }],
    effects: Object.keys(SKILL_ATTRIBUTES).flatMap((s) => ['skills.class_trains', 'class.cleric.trains'].map((n) => ({ target: `${n}.${s}`, from: `deity.trains.${s}` }))),
    not_encoded: ['Deity: "If the favored weapon is uncommon, you also get access to that weapon." Not checked'],
  }),
  feature('perception-expertise', 'Perception Expertise', { effects: [rank('perception', 2)] }),
  feature('resolute-faith', 'Resolute Faith', {
    effects: [rank('saves.will', 3), { target: 'degrees.saves.will', op: 'add', entry: { id: 'resolute-faith', from: 'success', to: 'critical_success', text: 'When you roll a success at a Will save, you get a critical success instead.' } }],
  }),
  feature('reflex-expertise', 'Reflex Expertise', { effects: [rank('saves.reflex', 2)] }),
  feature('divine-defense', 'Divine Defense', { effects: [rank('armor.unarmored', 2)] }),
  feature('weapon-specialization', 'Weapon Specialization', { effects: [{ target: 'weapon_specialization', op: 'rank', value: 1 }] }),
];
