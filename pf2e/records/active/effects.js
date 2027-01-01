// What an item or a spell does while it's active (fc82.102; 521-Architect's active-effects.md): a potion drunk, a spell cast. Written from print: GM Core
// pp. 258-264, Player Core 2 pp. 285-303, Player Core pp. 318-370. play() applies a record's `active` while the host lists it (pf2e/active.js); nothing here counts
// while the item is only carried or the spell only known.
// active: { duration, effects, once, text, choices }, all optional, and grades: { printed name: the same fields } or ranks: { spell rank: the same }, added to
// them. drawbacks: the same fields for a mutagen's Drawback, which stays when its benefit is lost. strikes: unarmed attacks it gives. Of ranks, the highest at or below the one cast counts. {<choice id>} in a target is that choice's pick.
import { AC_BEYOND, DEX_LOST, FINESSE_DEX_ONLY, HALF, PER_DIE, UNLESS_NODE, UNTRAINED_NOW } from '../../modules.js';
import { strikeRules } from '../../strikes.js';

const SAVES = ['saves.fortitude', 'saves.reflex', 'saves.will'];
const ATTACKS = ['strikes.*.*.attack', 'spells.innate_attack', 'spellcasting.*.attack'];
const FEAR = 'effects with the fear trait';
const typed = (bonus_type) => (target, value, on = {}) => ({ target, value, bonus_type, ...on });
const item = typed('item');
const status = typed('status');
const circumstance = typed('circumstance');
const speed = (type, line) => ({ target: `speed.${type}`, bonus_type: 'speed', ...line });
const LIKE_LAND = { from: 'speed', includes: 'speed' };
// [printed grade, ...numbers] rows, each to what fn makes of them.
const graded = (name, rows, fn) => ({ grades: Object.fromEntries(rows.map(([grade, ...n]) => [grade === '' ? name : `${name} (${grade})`, fn(...n)])) });
const AT_ONCE = (what, done) => `When you drink it, you can immediately attempt a save against one ${what} of 14th level or lower affecting you. If you succeed, ${done}.`;
const protects = (name, against, done, text = []) => ({ text, duration: against === 'poisons' ? '6 hours' : '24 hours', ...graded(name, [['Lesser', 2], ['Moderate', 3], ['Greater', 4], ['Major', 4, AT_ONCE(against.slice(0, -1), done)]],
  (n, text) => ({ effects: [item('saves.fortitude', n, { against })], ...(text ? { text: [text] } : {}) })) });

const penalty = (targets, value, on = {}) => targets.map((target) => ({ target, value, ...on }));
const skills = (...names) => names.map((s) => `skills.${s}`);
const MENTAL = 'mental effects';
const upgrade = (id, save, from, to, text, more = {}) => ({ target: `degrees.saves.${save}`, op: 'add', entry: { id, from, to, ...more, text } });
const LASTS = ['1 minute', '10 minutes', '1 hour', '1 hour'];
const GRADES = ['Lesser', 'Moderate', 'Greater', 'Major'];
// A mutagen: each grade's item bonus is +1 to +4, and its duration the one above, in all seven (Player Core 2 pp. 289-290).
const mutagen = (name, fn, drawbacks, rest = {}) => ({ ...rest, drawbacks, grades: Object.fromEntries(GRADES.map((g, i) => [`${name} (${g})`, { duration: LASTS[i], ...fn(i + 1, i) }])) });
// Its claw and jaws, built as any unarmed attack is. "Striking runes don't modify the damage": they have none of an item's runes. more: Major's weapon specialization, one step up.
const BRAWLING = { name: 'Brawling', type: 'weapon_group', text: 'The target must succeed at a Fortitude save against your class DC or be slowed 1 until the end of your next turn.' };
// Mutant Physique's (Player Core 2 p. 67): with: { node, and the same fields }, added while that node is above 0; its strikes take the place of the others.
const physique = (fields) => ({ with: { node: 'alchemy.mutant_physique', ...fields } });
const beast = (name, count, die, type, traits, more) => {
  const json = { name, type: 'weapon', stat_block: { traits: [...traits, 'Unarmed'].map((t) => (typeof t === 'string' ? { name: t } : t)), statistics: { category: 'Unarmed' },
    offense: { weapon_modes: [{ subtype: 'melee', weapon_group: BRAWLING, damage: [{ damage_type: type, dice_count: count, die_size: die, formula: `${count}d${die}` }] }] } } };
  const { strikes, nodes, damage, effects } = strikeRules(json, { melee: { mode: 'melee' } });
  return { id: name.toLowerCase(), record: { json, strikes, nodes, damage, effects: effects.map((e) => (more && e.args?.rank && e.target.endsWith('.damage.0.flat') ? { ...e, args: { ...e.args, more } } : e)) } };
};
// Bestial Mutagen's two at a grade. step: added to each die.
const DEADLY = { name: 'Deadly', value: 'd10' };
const beasts = (i, step, ...traits) => [beast('Claw', i + 1, [4, 6, 8, 8][i] + step, 'slashing', ['Agile', ...traits], i === 3 ? 1 : 0), beast('Jaws', i + 1, [6, 8, 10, 10][i] + step, 'piercing', traits, i === 3 ? 1 : 0)];

export default [
  // Mutagens, Player Core 2 pp. 289-290.
  { entry_id: '43967205-6284-4d72-8308-f18a64f12b85', active: mutagen('Bestial Mutagen', (n, i) => ({ effects: [item('skills.athletics', n), item('strikes.*.*.attack', n, { where: { category: 'unarmed' } })],
    strikes: beasts(i, 0), ...physique({ effects: [item('skills.intimidation', n)], strikes: beasts(i, 2, DEADLY) }) }),
  { effects: penalty(['saves.reflex', ...skills('acrobatics', 'stealth')], -2) }) },
  { entry_id: '7dd04a32-77c7-46d8-a29a-1b50eb26aadf', active: mutagen('Cognitive Mutagen', (n, i) => ({
    effects: [item('skills.*', n, { where: { attribute: 'int' } }), ...skills('medicine', 'nature', 'religion').map((s) => item(s, n, { situation: 'to Recall Knowledge' })), ...(i > 1 ? [{ target: 'rank.skills.{trained}', op: 'rank', value: 1 }] : [])],
    ...(i > 1 ? { choices: [{ id: 'trained', options: i === 2 ? 'int_skills' : 'skills', text: `You become trained in one ${i === 2 ? 'Intelligence-based ' : ''}skill, chosen at creation.` }] } : {}) }),
  { effects: [...penalty(['strikes.*.*.attack', ...skills('athletics', 'acrobatics')], -2)], text: ['You can carry 2 less Bulk than normal before becoming encumbered, and the maximum Bulk you can carry is reduced by 4.'] },
  { text: ['Your critical failures on Recall Knowledge checks become failures instead.'] }) },
  { entry_id: '6e5e1fd8-86c0-4b3c-96c8-12e2df2f8de3', active: mutagen('Drakeheart Mutagen', (n, i) => ({ duration: `${LASTS[i]} or until you use Final Surge, whichever comes first`, effects: [{ target: 'ac', compute: AC_BEYOND, args: { value: n + 3 }, bonus_type: 'item' }, item('perception', n)] }), { effects: [...penalty(['saves.will', 'saves.reflex'], -1), { target: 'skills.*', value: -1, situation: 'to Recall Knowledge' }] },
    { effects: [{ target: 'ac', compute: DEX_LOST, args: { cap: 2 }, bonus_type: 'dex_cap' }], text: ['Final Surge [one-action]: You Stride twice. The drakeheart mutagen\'s duration ends.'] }) },
  { entry_id: 'f5e1577c-9985-4ca9-a08b-7c4c271b9763', active: mutagen('Juggernaut Mutagen', (n, i) => ({ once: { temp_hp: [5, 10, 30, 45][i] }, effects: [item('saves.fortitude', n),
    ...(i > 1 ? [upgrade('juggernaut-mutagen', 'fortitude', 'success', 'critical_success', 'When you roll a success on a Fortitude save, you get a critical success instead.')] : []),
    ...(i > 2 ? [upgrade('juggernaut-mutagen-failure', 'fortitude', 'critical_failure', 'failure', 'Your critical failures on Fortitude saves become failures instead.')] : [])],
    ...physique({ effects: [{ target: 'resistances.physical', compute: HALF, args: { node: 'level' }, bonus_type: 'resistance' }] }) }),
  { effects: penalty(['saves.will', 'perception'], -2), text: ['You take a –2 penalty to initiative rolls. Perception has it already; take it off another skill you roll.'] },
  { text: ["Whenever you're at maximum Hit Points for at least 1 minute, you regain the temporary Hit Points."] }) },
  { entry_id: '4192a537-16ed-42ed-8dc6-c463930c749e', active: mutagen('Quicksilver Mutagen', (n) => ({ effects: [...skills('acrobatics', 'stealth', 'thievery').map((s) => item(s, n)), item('saves.reflex', n), item('strikes.*.*.attack', n, { where: { attribute: 'dex' } }),
    { target: 'strikes.*.*.attack', compute: FINESSE_DEX_ONLY, args: { value: n }, bonus_type: 'item', where: { kind: 'melee', traits: 'finesse' } }, status('speed', 5 * n)],
    ...physique({ text: ['You can stretch your legs and Step up to 10 feet, and you can squish and compress your body, allowing you to make it through tight spaces as if you were one size smaller, in addition to any effect from Squeezing.'] }) }),
  { once: { damage: { times_level: 2 } }, effects: penalty(['saves.fortitude'], -2), text: ["With a finesse attack, its bonus counts only while your Dexterity is at least your Strength. If Dexterity plus the bonus would be the better choice, work it out yourself.", "You can't recover Hit Points lost in this way by any means while the mutagen lasts."] }) },
  { entry_id: '1808c42b-09bb-4855-9387-efa4a9f1b3d9', active: mutagen('Serene Mutagen', (n, i) => ({ effects: [...['saves.will', 'perception', ...skills('medicine', 'nature', 'religion', 'survival')].map((t) => item(t, n)), ...(i < 3 ? [item('saves.will', n + 1, { against: MENTAL })] : []),
    ...(i > 1 ? [upgrade('serene-mutagen', 'will', 'success', 'critical_success', 'When you roll a success on a Will save against a mental effect, you get a critical success instead.', { traits: ['mental'] })] : []),
    ...(i > 2 ? [upgrade('serene-mutagen-failure', 'will', 'critical_failure', 'failure', 'Your critical failures on Will saves against mental effects become failures instead.', { traits: ['mental'] })] : [])] }),
  { effects: [...penalty(ATTACKS, -1), ...penalty(['spellcasting.*.dc', 'spells.innate_dc'], -1, { situation: 'for offensive spells' }), { target: 'strikes.*.*.damage.*.flat', compute: PER_DIE, args: { by: -1 } }],
    // Every attack roll, as Bendy-Arm Mutagen's same wording means (pm-521-studios, 2027-01-01); print doesn't settle it.
    text: ['The –1 to attack rolls counts on every attack here. Print ("attack rolls and save DCs of offensive spells") can also be read as spell attacks only.', "The –1 penalty per damage die also applies to spell damage, which isn't on the sheet."] }) },
  { entry_id: 'aee71925-e294-4ac2-8cee-af745a826e9f', active: mutagen('Silvertongue Mutagen', (n) => ({ effects: skills('deception', 'diplomacy', 'intimidation', 'performance').map((s) => item(s, n)) }),
  { effects: [{ target: 'skills.*', value: -2, where: { attribute: 'int' } }, { target: 'skills.{untrained}', compute: UNTRAINED_NOW, args: { rank: 'rank.skills.{untrained}' } }],
    choices: [{ id: 'untrained', options: 'trained_skills', text: "Choose one skill in which you're trained; for the duration, you become untrained in that skill." }] },
  { text: ['Your critical failures with Deception, Diplomacy, Intimidation and Performance become failures instead.'] }) },
  // A polymorph elixir, Player Core 2 p. 287.
  { entry_id: '364cff07-11df-4a85-b473-8b10aeb5ebb7', active: { effects: [speed('swim', { value: 20 })], ...graded('Sea Touch Elixir', [['Lesser', '10 minutes'], ['Moderate', '1 hour', ['You can breathe underwater.']], ['Greater', '24 hours', ['You can breathe underwater.']]], (duration, text) => ({ duration, ...(text ? { text } : {}) })) } },

  // Elixirs, Player Core 2 pp. 286-288.
  { entry_id: '0cdb1ceb-4829-4a97-b3d4-80ef457aaee7', active: protects('Antidote', 'poisons', 'the poison is neutralized') },
  { entry_id: '9e87764b-fe3b-49d4-859b-2c638d7db18d', active: protects('Antiplague', 'diseases', 'you’re cured of the disease', ["This applies to your daily save against a disease's progression."]) },
  { entry_id: '60b13820-f45c-43fd-b892-b841789c7774', active: { duration: '1 hour', ...graded("Bravo's Brew", [['Lesser', 1], ['Moderate', 2], ['Greater', 3, ['If you roll a success on a save against fear, you get a critical success instead.']]],
    (n, text) => ({ effects: [item('saves.will', n), item('saves.will', n + 1, { against: FEAR })], ...(text ? { text } : {}) })) } },
  // "your Speed": "Speed by itself refers to your land Speed" (Core Rulebook p. 463), so no other Speed gets it.
  { entry_id: '0a5d19c5-0817-42bb-af78-efb394a68d04', active: graded("Cheetah's Elixir", [['Lesser', 5, '1 minute'], ['Moderate', 10, '10 minutes'], ['Greater', 10, '1 hour']], (n, duration) => ({ duration, effects: [status('speed', n)] })) },
  { entry_id: '8be010b0-dbe1-4c32-8f3f-b312179fb846', active: { duration: '1 hour', ...graded('Eagle-Eye Elixir', [['Lesser', 1], ['Moderate', 2], ['Greater', 3], ['Major', 3, ['Each time you pass within 10 feet of a secret door or trap, the GM automatically rolls a secret check for you to find it.']]],
    (n, text) => ({ effects: [item('perception', n), item('perception', n + 1, { situation: 'to find secret doors and traps' })], ...(text ? { text } : {}) })) } },
  { entry_id: '5283e91e-1e69-4e5e-91bf-8b422da17831', active: { duration: '10 minutes', ...graded('Elixir of Life', [['Minor', '1d6', 1], ['Lesser', '3d6+6', 1], ['Moderate', '5d6+12', 2], ['Greater', '7d6+18', 2], ['Major', '8d6+21', 3], ['True', '10d6+27', 4]],
    (healing, n) => ({ once: { healing }, effects: ['diseases', 'poisons'].flatMap((against) => SAVES.map((s) => item(s, n, { against }))) })) } },

  // Potions, oils and a talisman: GM Core pp. 259-264, Player Core 2 p. 303.
  { entry_id: '3e88169c-3240-479f-a6e6-105115e986c7', active: { duration: '5 minutes', effects: [item('skills.athletics', 1, { situation: 'to Climb' }), item('skills.thievery', 1, { situation: 'to Palm an Object' }), item('saves.reflex', 1, { situation: 'for your DC against Disarm' })] } },
  { entry_id: '3f93ffc8-7154-4166-aecd-f0efd5bb2d77', active: { effects: [speed('fly', { value: 40 })], ...graded('Potion of Flying', [['', '1 minute'], ['Greater', '1 hour']], (duration) => ({ duration })) } },
  { entry_id: 'cf34dbc8-f086-4579-954e-54f5ad5c27f9', active: { duration: '1 hour', choices: [{ id: 'type', text: 'Each potion of resistance is created to defend against acid, cold, electricity, fire, or sonic damage.', options: ['acid', 'cold', 'electricity', 'fire', 'sonic'] }],
    ...graded('Potion of Resistance', [['Lesser', 5], ['Moderate', 10], ['Greater', 15]], (value) => ({ effects: [{ target: 'resistances.{type}', value, bonus_type: 'resistance' }] })) } },
  { entry_id: '357e50f7-6c92-4308-b5a3-a944e4cb3219', active: { effects: [speed('swim', LIKE_LAND)], ...graded('Potion of Swimming', [['', '10 minutes'], ['Greater', '1 hour']], (duration) => ({ duration })) } },
  { entry_id: '17ce910f-daaa-4a09-8b1b-98c527d80e3d', active: { duration: '1 minute', text: ['Requirements You\'re trained in Athletics. The sheet doesn\'t check it.'], ...graded('Dragon Turtle Scale', [['', { compute: HALF, args: { node: 'speed' }, includes: 'speed' }], ['Greater', LIKE_LAND]], (line) => ({ effects: [speed('swim', line)] })) } },
  { entry_id: '64474e7a-9f55-4385-a66d-cec176b16608', active: { duration: '1 round', effects: [circumstance('ac', 1)], text: ['The first time a physical attack or a force barrage hits the target during that round, the oil prevents 5 damage from that attack or spell, and then the oil\'s effect ends.'] } },
  { entry_id: '10ef00e8-38c9-42d0-bb31-b88f93e7b206', active: { duration: '8 hours', effects: [item('skills.acrobatics', 2, { situation: 'to Escape' }), item('skills.acrobatics', 2, { situation: 'to Squeeze' })] } },

  // Battle forms (pf2e/forms.js). focus: cast at half your level, rounded up, with +2 to your own attack when you use it; legacy: without later books' shapes.
  ...[['5441437c-53c1-47c4-b614-c715deb68a9a', ['pest']], ['d1eab1af-0750-41b5-9706-dae7974e2b61', ['pest']], ['4f3a406e-2861-4f5a-9108-325b1a9a01e0', ['animal']], ['5569cd55-6c6d-4a25-a96d-1fe1cd21b9ee', ['animal'], { legacy: true }],
    ['eea2b4ad-3801-4b47-b54a-d1db233fd90e', ['pest', 'animal'], { focus: true }], ['15f81a59-0af3-4aa0-9ccd-13178ef2e5fd', ['pest', 'animal'], { focus: true, legacy: true }]].map(([entry_id, from, more]) => ({ entry_id, active: { form: { from, ...more } } })),

  // Spells, Player Core. Heroism, Bless, Courageous Anthem, Mystic Armor.
  { entry_id: '9577ad86-5647-440b-b0f9-45957260744b', active: { duration: '10 minutes', ranks: Object.fromEntries([[3, 1], [6, 2], [9, 3]].map(([rank, n]) => [rank, { effects: [...ATTACKS, 'perception', 'saves.*', 'skills.*'].map((t) => status(t, n)) }])) } },
  { entry_id: 'ee6585a8-a030-4238-80b4-93975920f763', active: { duration: '1 minute', effects: ATTACKS.map((t) => status(t, 1)), text: ['You and your allies gain the bonus while within the emanation. Once per round on subsequent turns, you can Sustain the spell to increase the emanation\'s radius by 10 feet. Bless can counteract bane.'] } },
  { entry_id: '2a570f2c-3933-4fa1-9a20-3882589c4a50', active: { duration: '1 round', effects: [...ATTACKS.map((t) => status(t, 1)), status('strikes.*.*.damage.0.flat', 1, { where: { main: true } }), ...SAVES.map((s) => status(s, 1, { against: FEAR }))],
    text: ['The bonus to damage rolls also counts on a spell\'s damage, which isn\'t on the sheet.'] } },
  // "a maximum Dexterity modifier of +5 ... you use your unarmored proficiency": with armor on, none of its AC counts here.
  { entry_id: '31230271-6c02-483a-8d0d-aad31ccab5e3', active: { duration: 'until your next daily preparations', effects: [{ target: 'ac', compute: DEX_LOST, args: { cap: 5, suit: false }, bonus_type: 'dex_cap' }], text: ['Its AC isn\'t counted while you wear armor: the spell uses your unarmored proficiency.'],
    ranks: Object.fromEntries([[1, 1, 0], [4, 1, 1], [6, 2, 1], [8, 2, 2], [10, 3, 3]].map(([rank, ac, save]) => [rank, { effects: [{ target: 'ac', compute: UNLESS_NODE, args: { node: 'armor.suit', value: ac }, bonus_type: 'item' }, ...(save ? [item('saves.*', save)] : [])] }])) } },
];
