// What an item or a spell does while it's active (fc82.102; 521-Architect's active-effects.md): a potion drunk, a spell cast. Written from print: GM Core
// pp. 258-264, Player Core 2 pp. 285-303, Player Core pp. 318-370. play() applies a record's `active` while the host lists it (pf2e/active.js); nothing here counts
// while the item is only carried or the spell only known.
// active: { duration, effects, once, text, choices }, all optional, and grades: { printed name: the same fields } or ranks: { spell rank: the same }, added to
// them. Of ranks, the highest at or below the one cast counts. {<choice id>} in a target is that choice's pick.
import { DEX_LOST, HALF, UNLESS_NODE } from '../../modules.js';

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

export default [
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

  // Spells, Player Core. Heroism, Bless, Courageous Anthem, Mystic Armor.
  { entry_id: '9577ad86-5647-440b-b0f9-45957260744b', active: { duration: '10 minutes', ranks: Object.fromEntries([[3, 1], [6, 2], [9, 3]].map(([rank, n]) => [rank, { effects: [...ATTACKS, 'perception', 'saves.*', 'skills.*'].map((t) => status(t, n)) }])) } },
  { entry_id: 'ee6585a8-a030-4238-80b4-93975920f763', active: { duration: '1 minute', effects: ATTACKS.map((t) => status(t, 1)), text: ['You and your allies gain the bonus while within the emanation. Once per round on subsequent turns, you can Sustain the spell to increase the emanation\'s radius by 10 feet. Bless can counteract bane.'] } },
  { entry_id: '2a570f2c-3933-4fa1-9a20-3882589c4a50', active: { duration: '1 round', effects: [...ATTACKS.map((t) => status(t, 1)), status('strikes.*.*.damage.0.flat', 1, { where: { main: true } }), ...SAVES.map((s) => status(s, 1, { against: FEAR }))],
    text: ['The bonus to damage rolls also counts on a spell\'s damage, which isn\'t on the sheet.'] } },
  // "a maximum Dexterity modifier of +5 ... you use your unarmored proficiency": with armor on, none of its AC counts here.
  { entry_id: '31230271-6c02-483a-8d0d-aad31ccab5e3', active: { duration: 'until your next daily preparations', effects: [{ target: 'ac', compute: DEX_LOST, args: { cap: 5, suit: false } }], text: ['Its AC isn\'t counted while you wear armor: the spell uses your unarmored proficiency.'],
    ranks: Object.fromEntries([[1, 1, 0], [4, 1, 1], [6, 2, 1], [8, 2, 2], [10, 3, 3]].map(([rank, ac, save]) => [rank, { effects: [{ target: 'ac', compute: UNLESS_NODE, args: { node: 'armor.suit', value: ac }, bonus_type: 'item' }, ...(save ? [item('saves.*', save)] : [])] }])) } },
];
