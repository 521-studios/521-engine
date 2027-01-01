// Fighter, human and elf feats, levels 1 to 10 (Player Core pp. 48, 63-64, 140-148, fc82.39 PR 3, fc82.99). Each was read in
// full; those that need nothing on the sheet are in review/no_rules.js.
import { ALREADY_TRAINED, BY_RANK, PER_DIE } from '../../modules.js';
import { familiarity, innateCantrip, RECALL_KNOWLEDGE, TRADITIONS, WEAPON_GROUPS } from '../../rules.js';

// Adapted Cantrip's and Adaptive Adept's spell goes with the class's own: one choice for each class that casts, there only for yours.
const ADAPTED = 'feat.adapted_cantrip.tradition';
const CASTERS = { bard: 'a31a72bd-2bec-4dde-bfff-349c08543f3e', cleric: '4edaa52d-92a0-45d9-8ad2-095324a2b43f', druid: '823fe315-d9ee-4184-9705-e940a65cbe7c', oracle: 'db0ee9fa-2bac-4072-83f5-e2d912ded957', sorcerer: '86c6b11b-b63c-4795-bac1-477a220d8b29', witch: '83e0336b-a7d3-4454-849c-053f085db34e', wizard: '94e5a738-8fdf-490d-9fa2-b5b381132730' };
const SPONTANEOUS = ['bard', 'oracle', 'sorcerer'];
const ONLY_THESE = 'only a Bard, Cleric, Druid, Oracle, Sorcerer, Witch or Wizard picks the spell here. For any other class it isn\'t on the sheet';
const CASTING = { nodes: Object.fromEntries(Object.keys(CASTERS).map((c) => [`feat.{app}.${c}`, { base: 0 }])),
  effects: Object.entries(CASTERS).map(([c, entry_id]) => ({ target: `feat.{app}.${c}`, value: 1, if_on: [entry_id] })) };
const adapted = (id, from, text) => Object.keys(CASTERS).map((c) => ({ id: `${id}-${c}`, level: 1, count: { node: `feat.{app}.${c}` },
  adds: SPONTANEOUS.includes(c) ? { list: `spellcasting.${c}.learned`, rank: 'own', unranked: 'cantrip' } : `spellcasting.${c}.learned`,
  from: { type: 'spell', not_traits: ['focus'], ...from, any_trait: { list: ADAPTED, empty: "choose Adapted Cantrip's tradition first" }, access: ['uncommon', 'rare', 'unique'] }, text }));
const SAVES = ['fortitude', 'reflex', 'will'];
const circumstance = (target, value, situation, more = {}) => ({ target, value, bonus_type: 'circumstance', situation, ...more });
const better = (id, from, to, more) => SAVES.map((s) => ({ target: `degrees.saves.${s}`, op: 'add', entry: { id, from, to, ...more } }));
// Every weapon's Strike of a kind, so no unarmed attack's. A thrown weapon "is a ranged weapon when thrown" (Player Core,
// the thrown trait). A damage line reaches only the main damage: a bomb's may be persistent.
const weapons = (part, kind, line) => ['simple', 'martial', 'advanced'].map((category) => ({ target: `strikes.*.*.${part}`, where: { kind, category, ...(part.startsWith('damage.') ? { main: true } : {}) }, ...line }));
// A benefit with no number, in print's words, among the sheet's abilities.
const says = (id, name, text) => ({ target: 'abilities.automatic', op: 'add', entry: { id, name, text } });
// An effect that takes control of you: Ancestral Suspicion and Haughty Obstinacy share the words.
const CONTROL = 'effects that would control you';

export default [
  // Heroic Defiance, War of Immortals p. 67, the Warrior of Legend's.
  { entry_id: '438ad67c-516f-412c-9d1d-3c0e36a40e55', effects: SAVES.map((s) => ({ target: `saves.${s}`, value: 1, bonus_type: 'status', situation: 'with Heroic Defiance' })),
    not_encoded: ['Heroic Defiance: "You gain temporary Hit Points equal to your level". Not on the sheet'] },
  // Warrior of Legend Dedication, War of Immortals p. 66. Its damage is a switch for each doomed value, of which the highest on counts:
  // with Diehard you die at dying 5, so 4 is the most you live with.
  { entry_id: '02822996-4c02-4659-9a10-98191d2428ec', stacking: { doomed: 'highest' }, effects: [
    circumstance('ac', 1, 'parrying with a spear or polearm, without heavy armor or a shield'), circumstance('ac', 2, 'parrying with a spear or polearm that has parry, without heavy armor or a shield'),
    ...['spear', 'polearm'].flatMap((group) => [1, 2, 3, 4].map((value) => ({ target: 'strikes.*.*.damage.0.flat', value, bonus_type: 'doomed', where: { group }, situation: `while doomed ${value}` }))),
  ], not_encoded: ['Warrior of Legend Dedication: "spears and polearms you wield gain the parry trait". It isn\'t among the weapon\'s traits; the bonus to AC is a switch'] },
  // Its later feats (fc82.93), War of Immortals p. 67 and Titanbane (Pathfinder #218) pp. 67-68. Spear of Doom's weakness and Only My Doom's
  // resistance to the other physical types are the archetype's, which knows the type.
  { entry_id: '02706ba9-eef9-4282-b969-c222ad94f9c5', effects: [says('hero_gods_bond', "Hero-God's Bond", "Select an ally. They are your bonded partner. While you and your bonded partner are on the same plane, you and your bonded partner always have the same doomed value (defaulting to the highest value), so when your bonded partner's doomed condition would increase or be set to a specific amount, your doomed value also increases to match (if it is lower than your current doomed value). When either of you are dying, the other knows this immediately, as well as the distance and direction to the dying partner's location. When either of you attempts a recovery check, as long as the other is on the same plane, reduce the DC of the recovery check by 2. You can communicate telepathically with your bonded partner as long as you are within 60 feet of each other. You can change your bonded partner by spending 1 week of downtime bonding with another ally.")] },
  // Spear of Doom: its extra reactions and the Strike are inside the stance.
  { entry_id: '71654fe1-79ca-45b9-a9fc-e82de70507fc', effects: [] },
  { entry_id: 'd1590e07-4219-49c9-84a1-2c2c96254f9a', effects: ['strikes.*.*.attack', 'spellcasting.*.attack', 'spells.innate_attack'].map((target) => ({ target, value: 2, bonus_type: 'status', situation: "with Grief's Fury, against a creature that attacked or dealt damage to your partner in the last minute" })),
    not_encoded: ["Grief's Fury: \"Increase the value of your doomed condition by 1, to a maximum of doomed 3\". Set your doomed value yourself", "Grief's Fury: \"If you reduce a creature to 0 HP that attacked or damaged your partner, you gain temporary Hit Points equal to twice their level\". Not on the sheet"] },
  { entry_id: 'd61ad7ca-ed08-4f6b-b773-7d3516a6ac99', effects: [says('only_my_doom', 'Only My Doom May Claim Me', 'You gain resistance equal to half your level against weapon and unarmed attacks that deal a damage type other than the type chosen for your cursed weakness.')] },
  // Ageless Patience, p. 48.
  { entry_id: 'fdf9d128-b493-4f13-9a8d-34fd805ceb00',
    effects: ['perception', 'skills.*'].map((n) => circumstance(n, 2, 'when you spend twice as much time as normal')),
    not_encoded: ['Ageless Patience: "don\'t automatically reduce your degree of success on a natural 1", while you take twice as long. Not on the sheet'] },
  // Ancestral Suspicion, p. 48.
  { entry_id: 'a77bdc44-436e-4121-9c6d-23400deb06f9',
    effects: [...SAVES.map((s) => ({ target: `saves.${s}`, value: 2, bonus_type: 'circumstance', against: CONTROL })),
      circumstance('perception', 2, 'to Sense Motive whether a creature is being controlled'),
      ...better('ancestral-suspicion', 'success', 'critical_success', { against: CONTROL, text: 'When you roll a success on a saving throw against an effect that would make you controlled, you get a critical success instead.' })] },
  // Clever Improviser, p. 64. Its other sentence lets you attempt trained actions: no number.
  { entry_id: '7330a4e7-6020-4b26-8711-e3f05034c7bb',
    grants: [{ id: 'untrained-improvisation', level: 1, feat_kind: 'bonus', ref: { name: 'Untrained Improvisation', entry_id: '396a828d-5038-41d9-80d6-a74f68aa9428', game_id: '6376b2fc701390c7047759cf3ffcea75', version: '1.0', book: 'Player Core', page: 264 } }] },
  // Combat Assessment, p. 140.
  { entry_id: '69809d94-69db-4a39-91ba-f1f0d16a81e7',
    effects: RECALL_KNOWLEDGE.map(({ target, ...more }) => circumstance(target, 2, 'to Recall Knowledge after Combat Assessment critically hits', more)) },
  // Cooperative Nature, p. 64. An Aid check is a skill or Perception check, or an attack roll.
  { entry_id: '29c23219-8d47-473b-96dc-c499a03f097f',
    effects: ['perception', 'skills.*', 'strikes.*.*.attack'].map((n) => circumstance(n, 4, 'to Aid')) },
  // Double Shot, p. 143.
  { entry_id: '98ca60cb-5302-46f9-a62e-d906bb994399', stacking: { double_shot: 'highest' },
    effects: weapons('attack', 'ranged', { value: -2, bonus_type: 'double_shot', situation: 'with Double Shot, a weapon with reload 0' }) },
  // Double Slice, p. 140.
  { entry_id: '1d8a0de6-51d3-4893-8060-78dd6b535f0f',
    effects: weapons('attack', 'melee', { value: -2, situation: 'for the second Strike of Double Slice, if its weapon isn\'t agile' }) },
  // Dual-Handed Assault, p. 143. Die sizes go up by 2 a step, and no one-handed weapon starts above d8.
  { entry_id: 'b73d76b8-3bd0-4082-a846-7c143445cc1a',
    effects: weapons('damage.0.die', 'melee', { value: 2, situation: 'with Dual-Handed Assault, a one-handed weapon without two-hand' }),
    not_encoded: ['Dual-Handed Assault: with a two-hand weapon, "you gain the benefit of that trait and a circumstance bonus to damage equal to the weapon\'s number of damage dice". Not on the sheet'] },
  // Dueling Parry, p. 141, and Twin Parry, p. 144.
  { entry_id: '91d28693-85e5-49a0-9b20-5bf6c26c62dd', effects: [circumstance('ac', 2, 'with Dueling Parry')] },
  ...['c79c54dd-66eb-4dab-914b-131e467e57f1', '565eb620-ae5a-4e4a-83cb-0206764805ac'].map((entry_id) => ({ entry_id,
    effects: [circumstance('ac', 1, 'with Twin Parry'), circumstance('ac', 2, 'with Twin Parry, a weapon with parry')] })),
  // Elven Lore, p. 48. Its own rule for a skill you'd be trained in anyway takes the place of the class's (Player Core
  // p. 92), so it writes no skills.before_class.
  { entry_id: '1c1bb049-858c-4161-be8e-603474a7074b',
    nodes: { 'feat.{app}.replaced': { base: 0 } },
    effects: [...['arcana', 'nature'].map((s) => ({ target: `rank.skills.${s}`, op: 'rank', value: 1 })),
      { target: 'feat.{app}.replaced', compute: ALREADY_TRAINED, args: { skills: ['arcana', 'nature'] } }],
    choices: [{ id: 'skill', level: 1, count: { node: 'feat.{app}.replaced' }, distinct: true, from: { list: 'skills' }, new: 'skill',
      text: 'If you would automatically become trained in one of those skills (from your background or class, for example), you instead become trained in a skill of your choice.',
      effects: [{ target: 'rank.skills.{pick}', op: 'rank', value: 1 }] }],
    grants: [{ id: 'additional-lore', level: 1, feat_kind: 'bonus', answers: { lore: { value: 'elf_lore', name: 'Elf Lore' } }, ref: { name: 'Additional Lore', entry_id: '63c799b2-0e41-44e5-b6e1-59fcb03c5e6f', game_id: '6af843f7788d851183d91f86ac158532', version: '1.0', book: 'Player Core', page: 252 } }] },
  // Forlorn, p. 48.
  { entry_id: '8f0d0f4f-8572-4144-b1b3-0cc0512c9ecc',
    effects: [...SAVES.map((s) => ({ target: `saves.${s}`, value: 1, bonus_type: 'circumstance', against: 'emotion effects' })),
      ...better('forlorn', 'success', 'critical_success', { traits: ['emotion'], text: 'If you roll a success on a saving throw against an emotion effect, you get a critical success instead.' })] },
  // General Training, p. 64. "You can select this feat multiple times, choosing a different feat each time."
  { entry_id: '96a502cd-93c0-4fd8-b092-3b41e1d151ee',
    choices: [{ id: 'general-feat', level: 1, feat_kind: 'general', distinct: 'general_training', from: { type: 'feat', traits: ['general'], level: { max: 1 } }, text: "You gain a 1st-level general feat. You must meet the feat's prerequisites." }] },
  // Haughty Obstinacy, p. 64, and Core Rulebook p. 57 (legacy).
  ...['5c6a4fa3-4088-44ae-8e6d-077a27c5d733', '0f6d8a8e-da63-42a7-b669-bef06adccc42'].map((entry_id) => ({ entry_id,
    effects: better('haughty-obstinacy', 'success', 'critical_success', { traits: ['mental'], against: CONTROL, text: 'If you roll a success on a saving throw against a mental effect that attempts to directly control your actions, you critically succeed instead.' }),
    not_encoded: ['Haughty Obstinacy: a creature that fails to Coerce you critically fails instead. Not on the sheet'] })),
  // Natural Skill, p. 64: trained before the class, as Skilled Human's is, if it's the 1st-level feat.
  { entry_id: '2dbd708b-72e7-44d7-9b3b-42761fde7a77',
    choices: [{ id: 'skills', level: 1, count: 2, distinct: true, from: { list: 'skills' }, new: 'skill', text: 'You gain the trained proficiency rank in two skills of your choice.',
      effects: [{ target: 'rank.skills.{pick}', op: 'rank', value: 1 }, { target: 'skills.before_class.{pick}', op: 'rank', value: 1, taken_by: 1 }] }] },
  // Nimble Elf, p. 48. Nimble Hooves' isn't cumulative with it (feat/ancestry.js), so they share a type.
  { entry_id: 'b0466059-56f3-4448-9179-c495c729585b', effects: [{ target: 'speed', value: 5, bonus_type: 'ancestry_speed' }] },
  // Otherworldly Magic, p. 48, Adapted Cantrip, p. 63, and Adaptive Adept, p. 64.
  { entry_id: '6b462f1f-b874-49f2-bfa3-c66fc95356bb', choices: [innateCantrip('arcane', 'Choose one cantrip from the arcane spell list. You can cast this cantrip as an arcane innate spell at will.')] },
  { entry_id: '53c928c0-045d-443d-968e-a68d6c63aa10', nodes: { [ADAPTED]: { list: true }, ...CASTING.nodes },
    effects: [...CASTING.effects, ...SPONTANEOUS.map((c) => ({ target: `spellcasting.${c}.cantrip_picks`, value: -1, if_on: [CASTERS[c]] }))],
    choices: [{ id: 'tradition', level: 1, options: TRADITIONS.map((t) => ({ id: t, when: { node: `tradition.${t}`, max: 0, off: "your class's own tradition" } })),
      text: 'Choose one cantrip from a magical tradition other than your own.', effects: [{ target: ADAPTED, op: 'add', entry: { id: '{pick}' } }] },
    ...adapted('cantrip', { traits: ['cantrip'] }, 'If you prepare spells, you can choose this spell when you prepare your cantrips, in addition to your other options. If you have a spell repertoire, replace one of your cantrips known with the chosen spell. You can cast this cantrip as a spell of your class’s tradition. If you swap or retrain this cantrip later, you can choose its replacement from the same alternate tradition or a different one.')],
    not_encoded: [`Adapted Cantrip: ${ONLY_THESE}`] },
  { entry_id: 'f7c7acc5-c141-4cf5-a979-d310a2634fa8', nodes: { [ADAPTED]: { list: true }, ...CASTING.nodes }, effects: CASTING.effects,
    choices: adapted('spell', { level: { max: 1 } }, 'Choose a cantrip or 1st-rank spell from the same magical tradition as your cantrip from Adapted Cantrip. You can cast this spell as a spell of your class’s magical tradition.'),
    not_encoded: [`Adaptive Adept: ${ONLY_THESE}`, 'Adaptive Adept: "If you choose a 1st-rank spell, you don’t gain access to the heightened versions of that spell". The sheet doesn\'t stop you preparing it in a higher slot or making it a signature spell',
      'Adaptive Adept: a repertoire gains the spell, "just like the cantrip from Adapted Cantrip", which replaces one. Print doesn\'t say if this one does too. The sheet adds it; ask your GM'] },
  // Point Blank Stance, p. 140.
  { entry_id: '82b886b1-9232-48e8-bf5e-84b7ff8b553d',
    effects: weapons('damage.0.flat', 'ranged', { value: 2, bonus_type: 'circumstance', situation: 'in Point Blank Stance, within the first range increment, a weapon without volley' }),
    not_encoded: ['Point Blank Stance: with a volley weapon, "you don\'t take the penalty to your attack rolls from the volley trait". Leave the volley switch off'] },
  // Unwavering Mien, p. 48. "Treat your saving throws ... as one degree of success better": one entry for each degree.
  { entry_id: '4c683876-4b35-44a0-b28d-b33b0da785aa',
    effects: [['critical_failure', 'failure'], ['failure', 'success'], ['success', 'critical_success']].flatMap(([from, to]) => better(`unwavering-mien-${from.replace('_', '-')}`, from, to,
      { traits: ['sleep'], text: 'You treat your saving throws against effects that would cause you to fall asleep as one degree of success better.' })),
    not_encoded: ['Unwavering Mien: "Whenever you are affected by a mental effect that lasts at least 2 rounds, you can reduce the duration by 1 round." Not on the sheet'] },
  // Vicious Swing, p. 141, any melee Strike: one more weapon die, two from 10th, three from 18th.
  { entry_id: 'bb79c6e3-1387-43b3-9014-f6893b299b34',
    effects: [1, 10, 18].map((level) => ({ target: 'strikes.*.*.damage.0.count', where: { kind: 'melee', main: true }, value: 1, level, situation: 'with Vicious Swing' })) },
  // Ancestral Longevity, p. 48. Its age prerequisite is the player's to meet.
  { entry_id: 'b4fd3376-c223-41ba-9921-e3dbf34e5aec',
    choices: [{ id: 'skill', level: 1, daily: true, from: { list: 'skills' }, new: 'skill', effects: [{ target: 'rank.skills.{pick}', op: 'rank', value: 1, temporary: true }] }] },
  // Elven Weapon Familiarity, p. 48.
  familiarity('05205d84-1e86-434e-b203-87e29bdedb8b', 'Elven Weapon Familiarity', 'elf', ['longbow', 'composite_longbow', 'rapier', 'shortbow', 'composite_shortbow']),
  // Martial Experience, p. 64.
  { entry_id: 'bc7bb768-d3b0-447f-ac33-395a73fb3fce',
    effects: [{ target: 'weapons.untrained_level', value: 1 }, ...['simple', 'martial', 'advanced'].map((c) => ({ target: `rank.weapons.${c}`, op: 'rank', value: 1, level: 11 }))] },
  // Unconventional Weaponry, p. 64. The host's uncommon_weapons list: { id: weaponId(name), name } of each uncommon weapon.
  { entry_id: '693e4020-b37b-4d94-a5cc-027ccd8cd3a4',
    choices: [{ id: 'weapon', level: 1, from: { list: 'uncommon_weapons' }, effects: [{ target: 'strikes.*.*.familiar', value: 1, where: { weapon: '{pick}' } }] }],
    not_encoded: ['Unconventional Weaponry: the weapon must have a trait corresponding to an ancestry or be common in another culture, and an advanced one needs you to be trained in all martial weapons. The list offers every uncommon weapon'] },
  // Fighter feats, levels 6 to 10 (fc82.99). Advanced Weapon Training, p. 144: "as if they were martial weapons of their weapon group".
  { entry_id: '582ed722-e9e6-4946-a135-11e716c77541',
    choices: [{ id: 'group', level: 1, options: WEAPON_GROUPS, text: 'Choose a weapon group. You gain proficiency with all advanced weapons in that group as if they were martial weapons of their weapon group.',
      effects: [{ target: 'strikes.*.*.familiar', value: 1, where: { category: 'advanced', group: '{pick}' } }] }] },
  // Advantageous Assault, p. 144. Both are circumstance bonuses, so with both switches on the higher counts.
  { entry_id: 'bfac5704-8d8b-4773-89b3-9bd9c1c4eb7c',
    effects: [[0, 'with Advantageous Assault'], [2, 'with Advantageous Assault, the weapon in two hands']].map(([plus, situation]) => ({ target: 'strikes.*.*.damage.0.flat', where: { main: true }, compute: PER_DIE, args: { by: 1, plus }, bonus_type: 'circumstance', situation })) },
  // Disarming Stance, p. 145, and Disarming Twist, p. 147, whose bonus is there only with the stance.
  { entry_id: '67e2e1bd-a473-4423-950a-be1caef69a61',
    effects: [circumstance('skills.athletics', 1, 'to Disarm, in Disarming Stance'), circumstance('saves.reflex', 2, 'for your DC against Disarm, in Disarming Stance')] },
  { entry_id: 'd0c745c3-ceed-4678-b73c-4023a82c6ae8',
    effects: weapons('attack', 'melee', { value: 1, bonus_type: 'circumstance', if_on: ['67e2e1bd-a473-4423-950a-be1caef69a61'], situation: 'with Disarming Twist, in Disarming Stance, a one-handed weapon' }) },
  // Reflexive Shield, p. 145: "you gain your shield's circumstance bonus to Reflex saves". Its special is when Shield Block can be used.
  { entry_id: 'ef490379-87ed-4a4a-a957-89aaf1e752bd',
    effects: [{ target: 'saves.reflex', from: 'shields.bonus', bonus_type: 'circumstance', situation: 'with your shield raised' }] },
  // Triple Shot, p. 145: -4 in place of Double Shot's -2.
  { entry_id: '3909cdda-a09f-4770-abbd-2ecb29d3ca8b', stacking: { double_shot: 'highest' },
    effects: weapons('attack', 'ranged', { value: -4, bonus_type: 'double_shot', situation: 'with Double Shot for three Strikes, in place of its -2, a weapon with reload 0' }) },
  // Incredible Aim, p. 146.
  { entry_id: 'de4639ac-c89f-453b-8993-593373a78652', effects: weapons('attack', 'ranged', { value: 2, bonus_type: 'circumstance', situation: 'with Incredible Aim' }) },
  // Resounding Bravery, p. 147.
  { entry_id: '72675540-044c-4d26-9e8d-d73ac14d312b',
    effects: [[1, 'with Resounding Bravery'], [2, 'with Resounding Bravery, from a fear effect']].flatMap(([value, situation]) => SAVES.map((s) => ({ target: `saves.${s}`, value, bonus_type: 'status', situation }))),
    not_encoded: ['Resounding Bravery: "a number of temporary Hit Points equal to half your level for 1 minute", doubled from a fear effect. Not on the sheet'] },
  // Agile Grace, p. 147: -3 and -6 in place of -4 and -8. multiple_attack: with Flurry, the lower penalty counts.
  { entry_id: '4b15739e-2d99-4323-b054-664b191be0be',
    effects: [['map2', 1], ['map3', 2]].map(([n, value]) => ({ target: `strikes.*.*.${n}`, where: { agile: true }, value, bonus_type: 'multiple_attack' })) },
  // Cut from the Air, p. 147.
  { entry_id: '3ba70bc8-fa0a-45cd-bb98-b39c9ebf3f41', effects: [circumstance('ac', 4, 'against a physical ranged Strike, with Cut from the Air')] },
  // Fearsome Brute, p. 147: double the frightened value, triple for a master in Intimidation. A switch for each value, of which the highest on counts.
  { entry_id: '6e2bdae4-5b6b-4efc-8330-3c32d582ac80',
    effects: [1, 2, 3, 4].map((v) => ({ target: 'strikes.*.*.damage.0.flat', where: { main: true }, compute: BY_RANK, args: { rank: 'rank.skills.intimidation', by: [2, 2, 2, 3, 3].map((n) => n * v) }, bonus_type: 'circumstance', situation: `against a creature that's frightened ${v}` })) },
  // Mirror Shield, p. 148.
  { entry_id: '970e2e8e-4796-4a6a-b36a-341453939579', effects: [], not_encoded: ['Mirror Shield: "Make a ranged attack against the attacker using your highest proficiency with a ranged weapon", or a spell attack roll. That ranged attack\'s bonus isn\'t on the sheet'] },

  // Level 9 (fc82.99). Human, pp. 64-65.
  { entry_id: 'be03a58e-e7ff-4da8-908b-9812ea5b658f', effects: [says('cooperative_soul', "Cooperative Soul", "If you are at least an expert in the skill you are Aiding, when you roll a failure or critical failure to Aid a skill check, you get a success instead.")] },
  { entry_id: 'abbfbb87-8db2-4961-8a53-222c6ba2e12c', effects: [circumstance('speed', 10, 'during overland travel')],
    not_encoded: ['Hardy Traveler: "Increase your maximum and encumbered Bulk limits by 1." No Bulk limits on the sheet'] },
  { entry_id: '772baf8a-7aeb-4854-90eb-d2647808b348', effects: [circumstance('skills.*', 4, "with Incredible Improvisation, a skill you're untrained in")] },
  // Multitalented.
  { entry_id: '9973dd8c-b337-4483-956a-f937ef92cba8', choices: [{ id: 'dedication', level: 1, from: { type: 'feat', traits: ['multiclass', 'dedication'], level: { max: 2 } }, text: "You gain a 2nd-level multiclass dedication feat, even if you normally couldn’t take another dedication feat until you take more feats from your current archetype. If you have the aiuvarin versatile heritage, you don’t need to meet the feat’s attribute modifier prerequisites." }], not_encoded: ['Multitalented: "If you have the aiuvarin versatile heritage, you don’t need to meet the feat’s attribute modifier prerequisites." They are still listed as not met'] },
  // Elf, p. 49. Expert Longevity: with Ancestral Longevity's daily pick.
  { entry_id: '99af6cce-90af-4d58-85a6-fc7be842d8f7', choices: [{ id: 'skill', level: 1, daily: true, from: { list: 'skills' }, made: 'skill', when: { node: 'rank.skills.{pick}', min: 1 }, text: "When you choose a skill in which to become trained with Ancestral Longevity, you can also choose a skill in which you are already trained and become an expert in that skill. This lasts until your Ancestral Longevity expires.",
    effects: [{ target: 'rank.skills.{pick}', op: 'rank', value: 2, temporary: true }] }],
    not_encoded: ["Expert Longevity: \"When the effects of Ancestral Longevity and Expert Longevity expire, you can retrain one of your skill increases.\" Change that increase's pick yourself"] },
  // Otherworldly Acumen: Otherworldly Magic is the only elf feat here with an innate spell, so the list is arcane.
  { entry_id: 'e7137494-414d-4d03-a3d5-82ed2254b7d7', choices: [{ id: 'spell', level: 1, adds: { list: 'spells.innate', entry: { id: 'acumen:{id}', tradition: 'arcane', rank: 2 } },
    from: { type: 'spell', traits: ['arcane'], not_traits: ['focus', 'cantrip', 'uncommon', 'rare', 'unique'], level: { min: 2, max: 2 } }, text: "Choose one common 2nd-rank spell from the same tradition as an innate spell you previously gained from another elf ancestry feat (from the arcane list if you have Otherworldly Magic, for example). You can cast that spell as an innate spell once per day, using the same tradition as the list you chose the spell from. Your magic is adaptable. By spending 1 day of downtime, you can change the spell you chose to a different common 2nd-rank spell from the same tradition." }],
    not_encoded: ["Otherworldly Acumen: the spell is from the arcane list, as with Otherworldly Magic. If another elf feat gave you an innate spell of a different tradition, that tradition isn't offered"] },
  { entry_id: '556de610-b412-4414-97c5-420c676834d0', effects: [{ target: 'speed.climb', value: 10, bonus_type: 'speed' }] },
];
