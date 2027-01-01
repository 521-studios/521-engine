// Monk feats, levels 1 to 10 (Player Core 2 pp. 118-124). Each was read in full; those that change only what happens inside an action are in
// review/no_rules.js. A stance's attack is on the sheet always, and its other numbers are switches, "in <the stance>".
import { BY_RANK, DEX_LOST, HALF_LEVEL_MIN_1, UNLESS_NODE } from '../../modules.js';
import { PICKED_QI, QI, SPEEDS, qiSpell } from '../../rules.js';

const says = (name, text) => ({ target: 'abilities.automatic', op: 'add', entry: { id: name.toLowerCase().replaceAll(' ', '_'), name, text } });
const UNARMORED = 'You must be unarmored to enter this stance.';
const stance = (entry_id, name, attack, text, effects = []) => ({ entry_id, ...(attack ? { grants: [{ id: attack.replace('_', '-'), level: 1, ref: { id: `pf2e:stance-attack:${attack}` } }] } : {}), effects: [...effects, says(name, text)] });
const on = (where, target, value, bonus_type, more = {}) => ({ target, value, ...(bonus_type ? { bonus_type } : {}), situation: `in ${where}`, ...more });
const MOUNTAIN = 'Mountain Stance';
const MOVED = 'in Mountain Stance, against Reposition, Shove, Trip, and other forced movement effects';
// What Expert and Master Strikes raise your other trained weapons to; they declare these too (class_feature/monk.js).
const NODES = { 'monk.critical': { base: 0 }, 'monk.strikes': { base: 0, data: { fold: 'rank' } } };
const trained = (rank, where) => ({ target: 'strikes.*.*.rank', compute: BY_RANK, args: { rank, by: [1, 1, 2, 3, 3] }, bonus_type: 'strike_rank', where });
const KINDS = ['simple', 'martial'];
const MONASTIC_WEAPONRY = '75c6adb5-031d-481e-956a-c644528e0271';
const [MOUNTAIN_STANCE, COBRA_STANCE, STRONGHOLD] = ['21c7c4cc-d859-4336-a93e-6157d4d6e975', 'a67befc6-3d1e-4cfc-969b-d3d6e2ce7d51', 'c2b8f24f-dd71-499c-9fd0-3a5618f933c7'];
const sized = (value, whom) => ({ target: 'skills.athletics', value, bonus_type: 'circumstance', situation: `with Whirling Throw, on a target ${whom}` });

export default [
  stance('31ce4890-e3f0-40eb-a49f-f8aa02d64075', 'Crane Stance', 'crane_wing', `${UNARMORED} The only Strikes you can make are crane wing attacks. While in Crane Stance, reduce the DC for High Jump and Long Jump by 5, and when you Leap, you can move an additional 5 feet horizontally or 2 feet vertically.`,
    [on('Crane Stance', 'ac', 1, 'circumstance')]),
  stance('9002a3d4-6c86-48a1-897d-a48e5997428a', 'Dragon Stance', 'dragon_tail', `${UNARMORED} While in Dragon Stance, you can make dragon tail attacks, and you can ignore the first square of difficult terrain while Striding.`),
  // Monastic Archer Stance: the longbow, the shortbow and any simple and martial bow with the monk trait.
  { ...stance('8d6d9d89-9103-449b-a455-de799e87fb8b', 'Monastic Archer Stance', undefined, 'You must be unarmored and wielding a longbow, a shortbow, or a bow with the monk trait to enter this stance. While in this stance, the only Strikes you can make are those using longbows, shortbows, or bows with the monk trait. You can use Flurry of Blows with these bows. You can use your other monk feats or monk abilities that normally require unarmed attacks with these bows when attacking within half the first range increment (normally 50 feet for a longbow and 30 feet for a shortbow), so long as the feat or ability doesn\'t require a single, specific Strike.',
    [{ weapon: 'longbow' }, { weapon: 'shortbow' }, ...KINDS.map((category) => ({ group: 'bow', traits: 'monk', category }))].map((where) => trained('monk.strikes', where))), nodes: NODES },
  // Monastic Weaponry
  { entry_id: '75c6adb5-031d-481e-956a-c644528e0271', nodes: NODES,
    effects: [...KINDS.map((category) => trained('rank.weapons.unarmed', { traits: 'monk', category })),
      { target: 'strikes.*.*.critical_specialization', from: 'monk.critical', bonus_type: 'critical_specialization', where: { traits: 'monk' } },
      says('Monastic Weaponry', 'You can use melee monk weapons with any of your monk feats or monk abilities that normally require unarmed attacks, though not if the feat or ability requires you to use a single specific type of attack, such as Crane Stance.')],
    not_encoded: ['Monastic Weaponry: "You gain access to uncommon weapons with the monk trait". Not checked',
      'Monastic Weaponry: "If you have familiarity with an agile or finesse weapon (such as from the Catfolk Weapon Familiarity feat), that weapon also gains the monk trait for you." Not on the sheet'] },
  // Mountain Stance. Its item bonus "is cumulative with armor potency runes on your explorer's clothing, mystic armor, and bands of force", so it's untyped here.
  // ponytail: any other item bonus to AC you have unarmored would add up too, unless it's AC_BEYOND, as Drakeheart Mutagen's is.
  stance('21c7c4cc-d859-4336-a93e-6157d4d6e975', MOUNTAIN, 'falling_stone', "You must be unarmored and touching the ground to enter this stance. The only Strikes you can make are falling stone unarmed attacks. The stance's +4 item bonus to AC is cumulative with armor potency runes on your explorer's clothing, mystic armor, and bands of force.",
    [on(MOUNTAIN, 'ac', 4), { target: 'armor.cumulative', value: 4, bonus_type: 'item', situation: `in ${MOUNTAIN}` }, { target: 'ac', compute: DEX_LOST, bonus_type: 'dex_cap', situation: `in ${MOUNTAIN}`, if_off: [STRONGHOLD] }, ...['speed', ...SPEEDS.map((s) => `speed.${s}`)].map((s) => on(MOUNTAIN, s, -5)),
      ...['ac', 'saves.fortitude', 'saves.reflex', 'saves.will'].map((target) => ({ target, value: 2, bonus_type: 'circumstance', situation: MOVED }))]),
  // Qi Spells: "You can select this feat more than once, choosing a different spell each time" (Archives of Nethys, 2027-01-01; pfsrd2-data lacks it, bd_521Studios-rftx6).
  // The tradition is picked once, with the first qi spell: a copy asks while none has answered, and the one that did keeps its answer. Two answers
  // (only from a file) are one too many, so both are marked.
  { entry_id: '5d88a0c9-544a-48b8-ad2c-7b6b3f0452be', repeatable: true, nodes: { 'spellcasting.monk.tradition': { list: true }, 'monk.qi_traditions': { base: 0 }, 'monk.qi_traditions_extra': { base: -1 }, 'monk.qi_tradition.{app}': { base: 0 } },
    effects: [...QI, { target: 'monk.qi_tradition.{app}', compute: UNLESS_NODE, args: { node: 'monk.qi_traditions', value: 1 } }],
    choices: [
      { id: 'tradition', level: 1, count: { node: 'monk.qi_tradition.{app}' }, text: 'When you gain your first qi spell, you decide whether your qi spells are divine or occult spells.', options: [['divine', 'Divine'], ['occult', 'Occult']].map(([id, name]) => ({ id, name,
        effects: [{ target: 'spellcasting.monk.tradition', op: 'add', entry: { id, name } }, { target: `tradition.${id}`, value: 1 },
          { target: 'monk.qi_traditions', value: 1 }, { target: 'monk.qi_traditions_extra', value: 1 }, { target: 'monk.qi_tradition.{app}', compute: UNLESS_NODE, args: { node: 'monk.qi_traditions_extra', value: 1 } }] })) },
      { id: 'spell', level: 1, distinct: 'qi-spell', adds: PICKED_QI, text: 'You gain inner upheaval, qi rush, or another 1st-rank monk qi spell you have access to.', from: { type: 'spell', traits: ['monk', 'focus'], level: { min: 1, max: 1 } } },
    ] },
  stance('50fac5c9-95fd-487e-a646-abdcd9965eff', 'Stumbling Stance', 'stumbling_swing', 'The only Strikes you can make are stumbling swing unarmed attacks. If an enemy hits you with a melee Strike while in this stance, it becomes off-guard against the next stumbling swing Strike you make against it before the end of your next turn.',
    [{ target: 'skills.deception', value: 1, bonus_type: 'circumstance', situation: 'to Feint, in Stumbling Stance' }]),
  stance('8cb1c805-0ba4-484d-ac0a-a5d25d352044', 'Tiger Stance', 'tiger_claw', `${UNARMORED} While in Tiger Stance, you can make tiger claw attacks. On a critical success with your tiger claws, if you deal damage, the target takes 1d4 persistent bleed damage. As long as your Speed is at least 20 feet while in this stance, you can Step 10 feet.`),
  stance('177b1dd7-64c9-4063-bbb0-f5211a13663c', 'Wolf Stance', 'wolf_jaw', `${UNARMORED} While in Wolf Stance, you can make wolf jaw unarmed attacks. If you're flanking a target while in Wolf Stance, your wolf jaw unarmed attacks also gain the trip trait.`),
  // Dancing Leaf
  { entry_id: 'b6b25569-4615-4a7c-832b-ecc448cda404', effects: [says('Dancing Leaf', "When you Leap or succeed at a High Jump or Long Jump, increase the distance you jump by 5 feet. When calculating the damage you take from falling, don't count any distance fallen while you are adjacent to a wall.")] },
  // Elemental Fist
  { entry_id: '6cc5c06a-1123-411d-b908-2481a6cae359', effects: [says('Elemental Fist', "When you cast inner upheaval, in addition to the damage types normally available, you can deliver the extra damage with elemental magic, adding the element's trait and changing the damage type to the listed one: air electricity (sparking gust), earth bludgeoning (chunk of stone), fire fire (flickering flame), metal slashing (flying metal shards), water cold (wave of frigid water), or wood bludgeoning (pummeling pine cones).")] },
  stance('9be34d07-037e-4bef-b8c2-89b0bc695fe7', 'Shooting Stars Stance', undefined, 'While in this stance, you can use your monk feats or monk abilities that normally require unarmed attacks with shuriken instead.'),
  stance('a67befc6-3d1e-4cfc-969b-d3d6e2ce7d51', 'Cobra Stance', 'cobra_fang', 'The only Strikes you can make are cobra fang unarmed attacks.',
    [on('Cobra Stance', 'saves.fortitude', 1, 'circumstance'), { target: 'resistances.poison', compute: HALF_LEVEL_MIN_1, bonus_type: 'resistance', situation: 'in Cobra Stance' }]),
  // Guarded Movement
  { entry_id: '42d3eaf4-7179-4fd6-8560-4b853c6a3d41', effects: [{ target: 'ac', value: 4, bonus_type: 'circumstance', situation: 'against reactions triggered by your movement' }] },
  // Harmonize Self
  { entry_id: 'edd4b8cc-b9e4-4d24-ad28-9527d53dafe1', effects: [...QI, qiSpell('harmonize self', 2064)] },
  // Levels 6 to 10 (fc82.99). Advanced Monastic Weaponry, p. 121: "as if they were martial monk weapons", which go by your unarmed rank with Monastic Weaponry.
  { entry_id: '060c2f66-0b53-4d4c-b787-f2247df2f68c', effects: [{ ...trained('rank.weapons.unarmed', { traits: 'monk', category: 'advanced' }), if_on: [MONASTIC_WEAPONRY] }] },
  // Advanced Qi Spells, p. 121.
  { entry_id: '256bcebb-1a0b-483f-86a2-738d9d5ad8f9', effects: QI, choices: [{ id: 'spell', level: 1, distinct: 'qi-spell', adds: PICKED_QI, text: 'You gain qi blast, shrink the span, or another 3rd-rank qi spell you have access to.', from: { type: 'spell', traits: ['monk', 'focus'], level: { min: 3, max: 3 } } }] },
  // Crane Flutter, p. 121: Crane Stance's +1 goes up to +3.
  { entry_id: '377d82d1-6c82-4cc3-97bb-17101ca054ab', effects: [{ target: 'ac', value: 3, bonus_type: 'circumstance', situation: 'with Crane Flutter, against the triggering attack' }] },
  // Dragon Roar, p. 121.
  { entry_id: 'eaea2e76-c64b-463f-9d20-6b0fd28801eb', effects: [{ target: 'strikes.*.*.damage.0.flat', where: { main: true }, value: 4, bonus_type: 'circumstance', situation: 'after Dragon Roar, on your first attack that hits a frightened creature' }] },
  // Mountain Stronghold, p. 122, and the cap it raises from +0 to +1.
  { entry_id: STRONGHOLD, effects: [{ target: 'ac', value: 2, bonus_type: 'circumstance', situation: 'with Mountain Stronghold' },
    { target: 'ac', compute: DEX_LOST, args: { cap: 1 }, bonus_type: 'dex_cap', situation: `in ${MOUNTAIN}`, if_on: [MOUNTAIN_STANCE] }] },
  // Whirling Throw, p. 123.
  { entry_id: '48e30944-402d-4825-9bf7-f6bd16b76b71', effects: [sized(-2, 'one size larger than you'), sized(-4, 'two or more sizes larger than you'), sized(2, 'one size smaller than you'), sized(4, 'two or more sizes smaller than you')] },
  // Clinging Shadows Initiate, p. 123, and Wild Winds Initiate, p. 124: a qi spell, whose stance has an attack and a bonus.
  { entry_id: 'a3fafacb-1bef-473c-ad13-5de51f5b326e', grants: [{ id: 'shadow-grasp', level: 1, ref: { id: 'pf2e:stance-attack:shadow_grasp' } }],
    effects: [...QI, qiSpell('clinging shadows stance', 2061), { target: 'skills.athletics', value: 2, bonus_type: 'circumstance', situation: 'to Grapple, and for the DC to Escape from you, in Clinging Shadows Stance' }] },
  { entry_id: 'f6057b13-160f-4fb1-bc6c-afadb39dc5e1', grants: [{ id: 'wind-crash', level: 1, ref: { id: 'pf2e:stance-attack:wind_crash' } }],
    effects: [...QI, qiSpell('wild winds stance', 2062), { target: 'ac', value: 2, bonus_type: 'circumstance', situation: 'against ranged attacks, in Wild Winds Stance' },
      { target: 'abilities.automatic', op: 'add', entry: { id: 'wind_crash', name: 'Wild Winds Stance', text: 'Wind crash Strikes ignore concealment and all cover.' } }] },
  // Ironblood Stance and Tangled Forest Stance, p. 123.
  stance('6ec7ea0d-2c65-4bd7-90d2-e0281d5e629d', 'Ironblood Stance', 'iron_sweep', `${UNARMORED} You can make iron sweep unarmed attacks.`,
    [[2, 8], [3, 12], [4, 16], [5, 20]].map(([value, level]) => ({ target: 'resistances.all', value, level, bonus_type: 'resistance', situation: 'in Ironblood Stance' }))),
  stance('97a83213-7f81-4e75-a20b-5abbea0d9deb', 'Tangled Forest Stance', 'lashing_branch', `${UNARMORED} You can make lashing branch unarmed attacks. While you're in Tangled Forest Stance and can act, every enemy in your reach that tries to move away from you must succeed at a Reflex save, Acrobatics check, or Athletics check against your class DC or be immobilized for that action. If you prefer, you can allow the enemy to move.`),
  // Cobra Envenom, p. 124: Cobra Stance's +1 goes up to +2.
  { entry_id: 'bf9a22be-c49e-456f-80ff-f2f46f3091d1', effects: [on('Cobra Stance', 'saves.fortitude', 2, 'circumstance', { if_on: [COBRA_STANCE] })] },
  // Prevailing Position, p. 124.
  { entry_id: 'acf5798f-c7cb-4d03-8f87-549cb485f510', effects: [['ac', 'against the triggering attack'], ['saves.reflex', 'for the triggering save']].map(([target, which]) => ({ target, value: 4, bonus_type: 'circumstance', situation: `with Prevailing Position, ${which}` })) },
  // Wind Jump, p. 124.
  { entry_id: 'fe1d4668-d967-4492-a205-0b910f88014c', effects: [...QI, qiSpell('wind jump', 2065)] },
];
