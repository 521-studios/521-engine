// The Warrior of Legend, a Fighter's class archetype (War of Immortals p. 66, fc82.66), as the Vindicator (vindicator.js).
import { HALF_LEVEL_MIN_1 } from '../../modules.js';

const ref = (name, entry_id, game_id, page, book) => ({ name, entry_id, game_id, version: '1.0', book, page });
const feature = (id) => `pf2e:class-feature:fighter:${id}`;
const TRAINS = ['acrobatics', 'athletics'];
const TYPES = ['bludgeoning', 'piercing', 'slashing'];
// Its feats that change its weakness, or the other types' resistance (feat/fighter_human_elf.js has the rest).
const SPEAR_OF_DOOM = '71654fe1-79ca-45b9-a9fc-e82de70507fc';
const ONLY_MY_DOOM = 'd61ad7ca-ed08-4f6b-b773-7d3516a6ac99';
const HEAVY = { name: 'Heavy armor', effects: ['rank.armor.heavy'] };
const group = (id, level, value) => ['spear', 'polearm'].flatMap((g) => [['weapon_groups', value], ['weapon_groups_advanced', value - 1]].map(([n, v]) => ({ target: `rank.${n}.${g}`, op: 'rank', value: v, level, if_on: [feature(id)] })));

export default {
  entry_id: 'dc0e30c5-6e29-4c0d-b459-27463a6fa2e5', ends_with_parent: true, // so its weakness goes when it's crossed out
  drops: [
    // "The armor expertise and armor mastery class features only improve your proficiency rank for light armor, medium armor, and unarmored defense."
    HEAVY, { ...HEAVY, grant: 'armor-expertise' }, { ...HEAVY, grant: 'armor-mastery' },
    { name: 'Shield Block', grant: 'shield-block' },
    { name: 'Acrobatics or Athletics', choice: 'class-skill', gives: true },
    // "increased proficiency in both spears and polearms, but you can't choose any other weapon group".
    { name: 'Weapon group', grant: 'weapon-mastery', choice: 'group' }, { name: 'Weapon group', grant: 'weapon-legend', choice: 'group' },
  ],
  // "You must select Warrior of Legend Dedication as your 2nd-level class feat."
  fixes: [{ id: 'dedication', slot: 'fighter-feat-2', ref: ref('Warrior Of Legend Dedication', '02822996-4c02-4659-9a10-98191d2428ec', 'b708f0ef21ed0fc9b67d6947f0ec227c', 66, 'War of Immortals') }],
  // The class's own, declared again for one someone puts on another class; and the weaknesses.
  nodes: Object.fromEntries([...TRAINS.map((s) => `class.fighter.trains.${s}`), ...TYPES.map((t) => `weaknesses.${t}`)].map((n) => [n, { base: 0 }])),
  choices: [{ id: 'cursed-weakness', level: 1, text: 'Choose one physical damage type, which becomes your cursed weakness.', effects: [{ target: 'weaknesses.{pick}', compute: HALF_LEVEL_MIN_1, bonus_type: 'resistance' },
    // "While in spear of doom stance, your cursed weakness is equal to your level instead of half your level": the higher counts.
    { target: 'weaknesses.{pick}', from: 'level', bonus_type: 'resistance', situation: 'in Spear of Doom stance', if_on: [SPEAR_OF_DOOM] }],
    options: TYPES.map((id) => ({ id, effects: [...TYPES.filter((t) => t !== id).map((t) => ({ target: `resistances.${t}`, compute: HALF_LEVEL_MIN_1, bonus_type: 'resistance', situation: 'against weapon and unarmed attacks', if_on: [ONLY_MY_DOOM] })), { target: 'abilities.automatic', op: 'add', entry: { id: 'cursed_weakness', name: 'Cursed Weakness', text: `You become doomed 2 whenever you take damage from your cursed weakness, ${id} (unless your doomed value is already higher).` } }] })) }],
  effects: [
    ...TRAINS.flatMap((s) => [{ target: `rank.skills.${s}`, op: 'rank', value: 1 }, { target: `skills.class_trains.${s}`, value: 1 }, { target: `class.fighter.trains.${s}`, value: 1 }]),
    ...group('weapon-mastery', 5, 3), ...group('weapon-legend', 13, 4),
  ],
  grants: [{ id: 'diehard', level: 1, feat_kind: 'general', ref: ref('Diehard', '3885f116-af47-4f6b-b236-50ad6e8860f4', '7997399761c0c033bf148403c9380631', 254, 'Player Core') }],
};
