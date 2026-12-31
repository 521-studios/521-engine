import { SKILL_ATTRIBUTES } from '../../rules.js';

// The Rogue's rackets (Player Core pp. 166–167). A skill a racket trains is one the class trains: it sets both counts, the
// shared one (Elven Lore) and the Rogue's own (its free picks), as the class's printed skills do (pf2e/records.js).
const trains = (s) => [{ target: `rank.skills.${s}`, op: 'rank', value: 1 }, { target: `skills.class_trains.${s}`, value: 1 }, { target: `class.rogue.trains.${s}`, value: 1 }];
// "You can choose <attribute> as your key attribute": opens that option of the class's choice.
const key = (attribute) => ({ target: `class.rogue.key.${attribute}`, value: 1 });
const rule = (id, name, text) => ({ target: 'abilities.automatic', op: 'add', entry: { id, name, text } });
const medium = (value, level) => ({ target: 'rank.armor.medium', op: 'rank', value, level });

export default [
  // Mastermind
  { entry_id: '6bdd685c-eeb2-45e7-a5f9-9ac14c5c3c47',
    choices: [{ id: 'skill', level: 1, options: ['arcana', 'nature', 'occultism', 'religion'], effects: trains('{pick}') }],
    effects: [key('int'), ...trains('society'), rule('mastermind', 'Mastermind', "If you successfully identify a creature using Recall Knowledge, that creature is off-guard against your attacks until the start of your next turn; if you critically succeed, it's off-guard against your attacks for 1 minute.")] },
  // Ruffian: each Strike checks its own die against the limit (pf2e/strikes.js). Medium armor follows light armor
  // expertise (13th) and mastery (19th).
  { entry_id: '2de628d9-6429-40b3-8e99-4b03442afccc',
    effects: [key('str'), ...trains('intimidation'), { target: 'sneak_attack.any_weapon', value: 1 }, { target: 'critical_specialization.small_die', value: 1 },
      medium(1, 1), medium(2, 13), medium(3, 19)] },
  // Scoundrel
  { entry_id: '17fad04b-065d-4589-b7f2-f583c4852a02',
    effects: [key('cha'), ...trains('deception'), ...trains('diplomacy'), rule('scoundrel', 'Scoundrel', "When you successfully Feint, the target is off-guard against your melee attacks until the end of your next turn. On a critical success, the target is off-guard against all melee attacks until the end of your next turn, not just yours. If you Feint while wielding an agile or finesse melee weapon, you can Step immediately after the Feint as a free action.")] },
  // Thief
  { entry_id: 'e6ff37eb-e1d0-493d-8aac-1384d3ab23b3', effects: [...trains('thievery'), { target: 'finesse_damage.dex', value: 1 }] },
  // Avenger (War of Immortals p. 58), for Avengers, whose archetype has its deity. The trait is ours, for the choice's filter. The deity's
  // skill is one the class trains, and its favored weapon has the rank of simple and martial ones, which the Rogue raises at 5th and 13th.
  { entry_id: '943f24e2-1d20-452b-8355-5ce0eb32f043', traits: ['avenger'],
    effects: [key('str'), ...Object.keys(SKILL_ATTRIBUTES).flatMap((s) => ['skills.class_trains', 'class.rogue.trains'].map((n) => ({ target: `${n}.${s}`, from: `deity.trains.${s}` }))),
      medium(1, 1), medium(2, 13), medium(3, 19), ...[[2, 5], [3, 13]].map(([value, level]) => ({ target: 'rank.weapons.favored', op: 'rank', value, level })),
      rule('avenger', 'Avenger', "You can deal sneak attack damage to your prey with your deity's favored weapon, in addition to the weapons listed in the sneak attack class feature.")] },
];
