// The Monk's class features (in its class record, Player Core 2 pp. 116-118), as the Ranger's (class_feature/ranger.js).
import { UNLESS_NODE } from '../../modules.js';

const MONK = { name: 'Monk', entry_id: '145e5bbf-5b4a-4f19-8965-22c8c0ff95c4', game_id: 'f63672b0a1d7f48b01c5dc19d1e2c93d', version: '1.0', book: 'Player Core 2', page: 114 };
const feature = (id, name, rest = {}) => ({ id: `pf2e:class-feature:monk:${id}`, name, type: 'class_feature', class: MONK, feature: name, ...rest });
const ranks = (value, ...names) => names.map((n) => ({ target: `rank.${n}`, op: 'rank', value }));
const text = (id, name, more = { printed: true }) => ({ target: 'abilities.automatic', op: 'add', entry: { id, name, ...more } });
const SAVES = [['fortitude', 'Fortitude'], ['reflex', 'Reflex'], ['will', 'Will']];
// What Monastic Weaponry and Monastic Archer Stance read: above 0 in critical, and the rank Expert and Master Strikes give.
const STRIKES = { 'monk.critical': { base: 0 }, 'monk.strikes': { base: 0, data: { fold: 'rank' } } };
const strikes = (value) => [...ranks(value, 'weapons.unarmed', 'weapons.simple'), { target: 'monk.strikes', op: 'rank', value }];
// The saves you've chosen, for the third path.
const PATHS = Object.fromEntries(SAVES.map(([s]) => [`monk.paths.${s}`, { base: 0 }]));
const path = (id, name) => feature(id, name, { nodes: PATHS, choices: [{ id: 'save', level: 1, distinct: 'path-to-perfection', options: SAVES.map(([s, title]) => ({ id: s, name: title,
  effects: [...ranks(3, `saves.${s}`), { target: `monk.paths.${s}`, value: 1 },
    { target: `degrees.saves.${s}`, op: 'add', entry: { id, from: 'success', to: 'critical_success', text: `When you roll a success on a ${title} save, you get a critical success instead.` } }] })) }] });

export default [
  feature('flurry-of-blows', 'Flurry of Blows', { effects: [text('flurry_of_blows', 'Flurry of Blows', { aonid: 2817, game_obj: 'Actions', text: 'Make two unarmed Strikes. If both hit the same creature, combine their damage for the purpose of resistances and weaknesses. Apply your multiple attack penalty to the Strikes normally. As a flourish ability, you can use Flurry of Blows only once per turn.' })] }),
  // A bigger fist is the same step as Deadly Simplicity's: "You can't increase your weapon damage die size more than once" (Player Core p. 276).
  feature('powerful-fist', 'Powerful Fist', { effects: [{ target: 'strikes.*.*.damage.0.die', value: 2, bonus_type: 'die_step', where: { weapon: 'fist', category: 'unarmed' } },
    text('powerful_fist', 'Powerful Fist', { text: "You don't take the normal –2 circumstance penalty when making a lethal attack with your fist or any other unarmed attacks." })] }),
  feature('incredible-movement', 'Incredible Movement', { effects: [[1, 10], [7, 15], [11, 20], [15, 25], [19, 30]].map(([level, value]) => ({ target: 'speed', compute: UNLESS_NODE, args: { node: 'armor.suit', value }, bonus_type: 'status', level })) }),
  feature('mystic-strikes', 'Mystic Strikes', { effects: [text('mystic_strikes', 'Mystic Strikes', { text: 'Your unarmed attacks become magical, allowing them to get past resistances to non-magical attacks. However, you still need an item such as handwraps of mighty blows to gain an item bonus to attack rolls or increase your attacks’ weapon damage dice.' })] }),
  feature('expert-strikes', 'Expert Strikes', { nodes: STRIKES, effects: [...strikes(2), { target: 'monk.critical', value: 1 },
    { target: 'strikes.*.*.critical_specialization', value: 1, bonus_type: 'critical_specialization', where: { category: 'unarmed', group: 'brawling' } }] }),
  feature('perception-expertise', 'Perception Expertise', { effects: ranks(2, 'perception') }),
  path('path-to-perfection', 'Path to Perfection'),
  feature('weapon-specialization', 'Weapon Specialization', { effects: [{ target: 'weapon_specialization', op: 'rank', value: 1 }] }),
  feature('metal-strikes', 'Metal Strikes', { effects: [text('metal_strikes', 'Metal Strikes')] }),
  feature('monk-expertise', 'Monk Expertise', { effects: ranks(2, 'class_dc') }), // and QI's (pf2e/rules.js)
  path('second-path-to-perfection', 'Second Path to Perfection'),
  feature('graceful-mastery', 'Graceful Mastery', { effects: ranks(3, 'armor.unarmored') }),
  feature('master-strikes', 'Master Strikes', { nodes: STRIKES, effects: strikes(3) }),
  feature('greater-weapon-specialization', 'Greater Weapon Specialization', { effects: [{ target: 'weapon_specialization', op: 'rank', value: 2 }] }),
  feature('third-path-to-perfection', 'Third Path to Perfection', { nodes: PATHS, choices: [{ id: 'save', level: 1, options: SAVES.map(([s, title]) => ({ id: s, name: title,
    when: { node: `monk.paths.${s}`, min: 1, off: 'not one you chose for your first two paths' },
    effects: [...ranks(4, `saves.${s}`),
      { target: `degrees.saves.${s}`, op: 'add', entry: { id: 'third-path-to-perfection', from: 'critical_failure', to: 'failure', text: `When you roll a critical failure on a ${title} save, you get a failure instead.` } },
      text('third_path_to_perfection', 'Third Path to Perfection', { text: `When you roll a failure on a ${title} save against an effect that deals damage, you take half damage.` })] })) }] }),
  feature('adamantine-strikes', 'Adamantine Strikes', { effects: [text('adamantine_strikes', 'Adamantine Strikes')] }),
  feature('graceful-legend', 'Graceful Legend', { effects: [...ranks(4, 'armor.unarmored'), ...ranks(3, 'class_dc')] }), // and QI's
  feature('perfected-form', 'Perfected Form', { effects: [text('perfected_form', 'Perfected Form', { text: 'On your first Strike of your turn, if you roll lower than 10, you can treat the attack roll as a 10. This is a fortune effect.' })] }),
];
