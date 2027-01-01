// Barbarian feats, levels 1 to 10 (Player Core 2 pp. 77-82). Each was read in full; those that are an action or reaction of their own are in
// review/no_rules.js, and Reactive Strike, Sudden Leap and Overpowering Charge, which other classes have too, are there as well.
import { condition } from '../../conditions.js';
import { BY_RANK, DEX_LOST, PER_DIE, UNLESS_NODE } from '../../modules.js';
import { RAGE_NODES, RAGING } from '../../rules.js';

const says = (name, text) => ({ target: 'abilities.automatic', op: 'add', entry: { id: name.toLowerCase().replaceAll(' ', '_'), name, text } });
const INTIMIDATION = 'rank.skills.intimidation';
const feature = (id) => `pf2e:class-feature:barbarian:${id}`;
const SCALY_HIDE = '556ac79e-cd5f-446f-91d1-02ad83c1468e';
const unarmored = (target, value, more) => ({ target, compute: UNLESS_NODE, args: { node: 'armor.suit', value }, situation: RAGING, ...more });
const GREATER = { if_on: [feature('greater-juggernaut')] };
const skillFeat = (id, name, entry_id, game_id, page, shown_while) => ({ id, level: 1, feat_kind: 'skill', shown_while, ref: { name, entry_id, game_id, version: '1.0', book: 'Player Core', page } });

export default [
  // Acute Vision, Acute Scent and Supernatural Senses: senses have no switch, so their text says when.
  { entry_id: '4cff8f0e-fab6-4555-87c0-294b0168a814', effects: [says('Acute Vision', 'When you are raging, your visual senses improve, granting you darkvision.')] },
  { entry_id: '3362b23d-b1aa-4a38-804d-cc92876f66bb', effects: [says('Acute Scent', 'While you’re raging, you gain imprecise scent with a range of 30 feet.')] },
  { entry_id: 'a6352fda-dde8-4d63-a20f-489599bccfa1', effects: [says('Supernatural Senses', 'When you target a concealed or hidden opponent while you are raging, you reduce the DC of the flat check to 3 for a concealed target or to 9 for a hidden one.')] },
  // Adrenaline Rush
  { entry_id: 'ef4650b1-4b47-495d-87bf-064fe3759c14', effects: [{ target: 'skills.athletics', value: 1, bonus_type: 'status', situation: 'to lift heavy objects, Escape, and Force Open, while raging' },
    says('Adrenaline Rush', 'While you are raging, increase your encumbered and maximum Bulk limits by 2.')] },
  // Draconic Arrogance
  { entry_id: '83bf1236-cb6a-4ba7-b12b-ae601940ed6d', effects: ['fortitude', 'reflex', 'will'].map((s) => ({ target: `saves.${s}`, value: 2, bonus_type: 'status', situation: 'against emotion effects, while raging' })) },
  // Raging Intimidation: each feat "as soon as you meet the prerequisites", trained and legendary in Intimidation.
  { entry_id: 'd6e7ff86-bff2-4225-b76d-7f4eb66171f0', nodes: { 'feat.{app}.scare': { base: 0 } },
    effects: [{ target: 'feat.{app}.scare', compute: BY_RANK, args: { rank: INTIMIDATION, by: [0, 0, 0, 0, 1] } },
      says('Raging Intimidation', 'While you are raging, your Demoralize and Scare to Death actions (from the Intimidation skill and an Intimidation skill feat, respectively) gain the rage trait, allowing you to use them while raging.')],
    grants: [skillFeat('intimidating-glare', 'Intimidating Glare', '3263e0c1-1e76-4361-8f05-b89483815eec', 'ba2f7b988d36aeb75bd81756c9d66227', 257, INTIMIDATION),
      skillFeat('scare-to-death', 'Scare to Death', '51aedddd-4197-44ab-94da-74a78b058d22', 'fe9989ac242f87350e1c8e2e6faedcad', 261, 'feat.{app}.scare')] },
  // Raging Thrower. An instinct's damage of another type reads rage.thrown (subclass/barbarian.js).
  { entry_id: '9acdd833-c0b4-425d-9bb9-26b0c16d41ec', nodes: RAGE_NODES, effects: [{ target: 'rage.thrown', value: 1 },
    ...[false, true].map((agile) => ({ target: 'strikes.*.*.damage.0.flat', from: agile ? 'rage.damage_agile' : 'rage.damage', situation: RAGING, where: { main: true, kind: 'ranged', traits: 'thrown', agile } })),
    says('Raging Thrower', 'If you have the Brutal Critical feat or the devastator class feature, apply their benefits to thrown weapon attacks.')] },
  // Second Wind
  { entry_id: 'f4d387b3-69c4-424d-afd7-da4a668428cc', effects: [says('Second Wind', 'When you Rage, you can choose to gain temporary HP from the Rage even if 1 minute hasn’t passed (or a full turn if you have the revitalizing rage class feature). If you do, once this Rage ends you become fatigued until you rest for 10 minutes.')] },
  // Oversized Throw
  { entry_id: 'a65f2886-a5a7-4dc2-b42b-2ecfa5737a2c',
    effects: [says('Oversized Throw', 'You must have one or more hands free. You seize a piece of your surroundings, such as a boulder, log, table, wagon, or chunk of earth, and hurl it at your foes. The object must be your size or one size smaller than you, and it must not have too much Bulk for you to lift it in the first place. Make a ranged Strike with the object; regardless of the result, the object takes the same amount of damage it would deal on a success.')],
    grants: [{ id: 'oversized-throw', level: 1, ref: { id: 'pf2e:feat-attack:oversized_throw' } }] },
  // Raging Athlete
  { entry_id: '20b57c61-d16f-4f43-854a-258a5f511be5', effects: [...['climb', 'swim'].map((s) => ({ target: `speed.${s}`, from: 'speed', includes: 'speed', bonus_type: 'speed', situation: RAGING })),
    says('Raging Athlete', 'While you are raging, the DC of High Jumps and Long Jumps decreases by 10, and you increase your distance on a successful Long Jump by 10 feet. Your distance for a vertical Leap increases to 5 feet vertically, and your distance for a horizontal Leap increases to 15 feet if your Speed is at least 15 feet, and to 20 feet if your Speed is at least 30 feet.')] },
  // Levels 6 to 10 (fc82.99). Animal Skin, p. 78: an item bonus "cumulative with" the ones you can have unarmored, so it has no type, as Scaly Hide's
  // (feat/ancestry_player_core_2.js); Scaly Hide's own is an item bonus too, and the higher counts, so the scales' +2 comes off.
  // ponytail: in Mountain Stance as well, both would count; take this one off there if a Monk's archetype ever gives it.
  { entry_id: 'a8a6f11a-ddca-48d7-ba45-972cd097599b', effects: [{ target: 'rank.armor.unarmored', op: 'rank', value: 2 },
    unarmored('ac', 2), unarmored('ac', 1, GREATER), unarmored('ac', -2, { if_on: [SCALY_HIDE] }),
    unarmored('armor.cumulative', 2, { bonus_type: 'item' }), unarmored('armor.cumulative', 3, { bonus_type: 'item', ...GREATER }),
    { target: 'ac', compute: DEX_LOST, args: { cap: 3, suit: false }, bonus_type: 'dex_cap', situation: RAGING }] },
  // Giant's Stature, p. 79.
  { entry_id: '8d31cd06-c223-4aab-9c3d-55279d72e971', effects: condition('clumsy', 1, {}, { nodes: 'character' }).effects.map((e) => ({ ...e, situation: "with Giant's Stature" })),
    not_encoded: ['Giant\'s Stature: "You become Large, increasing your reach by 5 feet". The sheet keeps your own size and reach'] },
  // Inner Strength, p. 79.
  { entry_id: '881a3030-6e79-428d-a398-41e28f668a7b', effects: [], not_encoded: ['Inner Strength: "You reduce your enfeebled condition\'s value by 1." Set your enfeebled value yourself'] },
  // Nocturnal Senses, p. 80.
  { entry_id: 'd0863450-e31a-4ef4-a08e-53dee0798b51', effects: [says('Nocturnal Senses', 'While raging, if you have low-light vision you gain darkvision, and if you have scent the range of your imprecise scent increases to 60 feet.')] },
  // Animalistic Brutality, p. 80.
  { entry_id: '3f129369-2424-4ca0-b8b7-16a160463540', effects: [], not_encoded: ['Animalistic Brutality: "Your unarmed attack from bestial rage gains one of the following traits until you stop raging: backswing, forceful, parry, razing, or sweep". The trait isn\'t on the Strike'] },
  // Follow-up Assault, p. 81: backswing after a Strike that missed, and forceful, whose damage goes by which attack of the turn this is (Player Core p. 282).
  { entry_id: '4153790d-441e-4b0a-b216-45e81995de65', effects: [{ target: 'strikes.*.*.attack', where: { kind: 'melee' }, value: 1, bonus_type: 'circumstance', situation: 'with Follow-up Assault' },
    ...[[1, 'your second attack this turn'], [2, 'your third or later attack this turn']].map(([by, which]) => ({ target: 'strikes.*.*.damage.0.flat', where: { kind: 'melee', main: true }, compute: PER_DIE, args: { by }, bonus_type: 'circumstance', situation: `with Follow-up Assault, ${which}` }))] },
  // Furious Bully, p. 81.
  { entry_id: 'a7eed92d-ae64-41d2-949a-da004a163dd3', effects: [{ target: 'skills.athletics', value: 2, bonus_type: 'circumstance', situation: 'for attack actions, while raging' }] },
  // Invulnerable Rager, p. 81: heavy armor goes up with the class features that raise medium armor.
  { entry_id: '178eb905-f127-4c79-a0b3-0b8db19fc2f6', effects: [{ target: 'rank.armor.heavy', op: 'rank', value: 1 },
    ...[['medium-armor-expertise', 13, 2], ['armor-mastery', 19, 3]].map(([id, level, value]) => ({ target: 'rank.armor.heavy', op: 'rank', value, level, if_on: [feature(id)] })),
    says('Invulnerable Rager', 'If you have the Quick-Tempered action, you can use it while wearing heavy armor.')] },
  // Renewed Vigor, p. 81.
  { entry_id: '1af3e841-a2c9-4d2e-8e42-28592512df19', effects: [], not_encoded: ['Renewed Vigor: "You gain temporary Hit Points equal to half your level plus your Constitution modifier", or your level plus it after an attack action this turn. Not on the sheet'] },
  // Come and Get Me, p. 81: off-guard is -2 to AC (Player Core p. 445).
  { entry_id: '2c9d9d2f-7171-4058-b968-18a316ee16d2', effects: [{ target: 'ac', value: -2, bonus_type: 'circumstance', situation: 'after Come and Get Me, until your rage ends' }],
    not_encoded: ['Come and Get Me: "damage rolls against you gain a +2 circumstance bonus", and the temporary Hit Points you gain when you hit back. Not on the sheet'] },
];
