// The Barbarian's instincts (Player Core 2 pp. 74-77): their numbers and choices. Their text is read from print (instinctRules in pf2e/records.js).
// Rage's extra damage is the node rage.damage (2); weapon specialization raises it at 7th level and greater weapon specialization at 15th.
import { condition } from '../../conditions.js';
import { INSTINCT_TEXT_ONLY, RAGE_NODES, RAGING } from '../../rules.js';

// A not_encoded line leaves out the word instinct: a prerequisite reads it as one that may give another (pf2e/prerequisites.js).
const instinct = (entry_id, name, rest) => ({ entry_id, encodes: [INSTINCT_TEXT_ONLY(name)], ...rest });
// [at 1st, at 7th, at 15th] as the number it starts at and what each later level adds.
const steps = ([a, b, c]) => [[1, a], [7, b - a], [15, c - b]];
const more = (numbers, rest) => steps(numbers).map(([level, value]) => ({ target: 'rage.damage', value, ...(level > 1 ? { level } : {}), ...rest }));
// Raging Resistance (9th): "3 + your Constitution modifier".
const resist = (type) => ['attributes.con', 3].map((x) => ({ target: `rage.resists.${type}`, ...(typeof x === 'string' ? { from: x } : { value: x }) }))
  .concat({ target: `resistances.${type}`, from: `rage.resists.${type}`, bonus_type: 'resistance', situation: RAGING, level: 9 });
const resistNodes = (...types) => Object.fromEntries(types.map((t) => [`rage.resists.${t}`, { base: 0 }]));
// Rage's damage as another type, "instead of the damage type for your weapon": its own damage on each melee Strike, and a thrown one with Raging
// Thrower, under its own switch, which takes the plain 2 away. Halved for an agile attack, rounded down.
// rage: 'full' or 'half' is how a later level's line finds it.
const typed = (type, numbers, situation) => [
  { target: 'rage.damage', value: -2, situation },
  ...[false, true].flatMap((agile) => {
    const rage = agile ? 'half' : 'full';
    const [[, flat], ...later] = steps(agile ? numbers.map((n) => Math.floor(n / 2)) : numbers);
    return [...[['melee', { kind: 'melee' }], ['thrown', { kind: 'ranged', traits: 'thrown' }]].map(([id, where]) => ({ target: 'strikes.*.*.damage', op: 'append', id: `${id}_${rage}`,
      value: { count: 0, die: 0, flat, type, rage, ...(id === 'thrown' ? { needs: 'rage.thrown' } : {}) }, where: { ...where, main: true, agile }, situation })),
    ...later.map(([level, value]) => ({ target: 'strikes.*.*.damage.*.flat', value, level, where: { rage } }))];
  }),
];

// The Animal Instincts table: each animal and its attacks (weapon/heritage_attacks.js).
const ANIMALS = [['ape', 'Ape', 'fist'], ['bear', 'Bear', 'jaws', 'claw'], ['bull', 'Bull', 'horn'], ['cat', 'Cat', 'jaws', 'claw'], ['deer', 'Deer', 'antler'], ['frog', 'Frog', 'frog_jaws', 'tongue'],
  ['shark', 'Shark', 'shark_jaws'], ['snake', 'Snake', 'fangs'], ['wolf', 'Wolf', 'wolf_jaws']];
const ATTACKS = [...new Set(ANIMALS.flatMap(([, , ...a]) => a))];
const DRAGONS = [['Adamantine', 'primal', 'bludgeoning'], ['Conspirator', 'occult', 'poison'], ['Diabolic', 'divine', 'fire'], ['Empyreal', 'divine', 'spirit'], ['Fortune', 'arcane', 'force'],
  ['Horned', 'primal', 'poison'], ['Mirage', 'arcane', 'mental'], ['Omen', 'occult', 'mental']];
const LARGER = 'wielding a larger weapon';
const CASTER = 'creatures you have witnessed Casting a Spell within the last hour';
const says = (id, name, text, level) => ({ target: 'abilities.automatic', op: 'add', ...(level ? { level } : {}), entry: { id, name, text } });

export default [
  instinct('0ed21c5a-354d-4f9c-97cc-45d843cc555f', 'Animal Instinct', {
    nodes: { ...Object.fromEntries(ATTACKS.map((a) => [`feat.{app}.${a}`, { base: 0 }])), ...resistNodes('piercing', 'slashing') },
    choices: [{ id: 'animal', level: 1, options: ANIMALS.map(([id, name, ...attacks]) => ({ id, name, effects: attacks.map((a) => ({ target: `feat.{app}.${a}`, value: 1 })) })) }],
    grants: ATTACKS.map((a) => ({ id: a.replace('_', '-'), level: 1, shown_while: `feat.{app}.${a}`, ref: { id: `pf2e:instinct-attack:${a}` } })),
    effects: [...resist('piercing'), ...resist('slashing')],
    not_encoded: ["Animal: only the nine animals in Player Core 2 are offered, not the ones Howl of the Wild adds"],
  }),
  instinct('0b35d22c-f56a-490b-865c-a392552738dc', 'Dragon Instinct', {
    nodes: { ...RAGE_NODES, ...resistNodes('piercing', ...new Set(DRAGONS.map(([, , type]) => type))) },
    choices: [{ id: 'dragon', level: 1, options: DRAGONS.map(([name, tradition, type]) => ({ id: name.toLowerCase(), name, effects: [...typed(type, [4, 8, 16], 'while raging, with draconic rage instead'), ...resist(type),
      says('dragon_instinct_dragon', `${name} Dragon`, `Your instinct's dragon: its tradition is ${tradition}, and its dragon breath deals ${type} damage.`)] })) }],
    effects: resist('piercing'),
    not_encoded: ['Dragon: "your GM might allow you to choose dragons from other sources and determine their tradition and dragon breath type". Only the table\'s eight are offered'],
  }),
  instinct('370b7da0-d71e-4033-a570-84ade4f9007d', 'Fury Instinct', {
    nodes: RAGE_NODES, effects: more([1, 5, 11]), // 3, 7 and 13 in all
    choices: [{ id: 'barbarian-feat', level: 1, feat_kind: 'class', from: { type: 'feat', traits: ['barbarian'], level: { max: 1 } } }],
    not_encoded: ['Fury: its resistance to physical damage from weapons only isn\'t a number on the sheet'],
  }),
  instinct('05dbebb0-f20c-43a0-ae1e-d51e5d539c58', 'Giant Instinct', {
    nodes: { ...RAGE_NODES, ...resistNodes('bludgeoning', 'cold', 'electricity', 'fire') },
    effects: [...more([4, 8, 16], { situation: LARGER }), ...condition('clumsy', 1, {}, { nodes: 'character' }).effects.map((e) => ({ ...e, situation: LARGER })), ...resist('bludgeoning')],
    choices: [{ id: 'resistance', level: 9, options: [['cold', 'Cold'], ['electricity', 'Electricity'], ['fire', 'Fire']].map(([id, name]) => ({ id, name, effects: resist(id) })) }],
    not_encoded: ['Giant: the larger weapon you start with isn\'t added to your gear'],
  }),
  instinct('baa03794-6101-402c-9995-d30236213e07', 'Spirit Instinct', {
    nodes: { ...RAGE_NODES, ...resistNodes('void') }, effects: [...typed('spirit', [3, 7, 13], 'while raging, with spirit rage instead'), ...resist('void')],
    not_encoded: ['Spirit: its resistance to damage from undead creatures isn\'t a number on the sheet'],
  }),
  instinct('c84c3f35-8e1a-4a81-854b-e1cfbd6de890', 'Superstition Instinct', {
    nodes: RAGE_NODES,
    effects: [...more([1, 5, 11]), { target: 'rage.damage', value: 1, against: CASTER }, { target: 'rage.damage', value: 2, level: 15, against: CASTER },
      ...['fortitude', 'reflex', 'will'].map((s) => ({ target: `saves.${s}`, value: 2, bonus_type: 'status', situation: 'against magic, while raging' }))],
    choices: [{ id: 'traditions', level: 9, options: [['arcane', 'occult'], ['arcane', 'primal'], ['divine', 'occult'], ['divine', 'primal']].map(([a, b]) => ({ id: `${a}_${b}`, name: `${a[0].toUpperCase()}${a.slice(1)} and ${b}`,
      effects: [says('superstition_traditions', 'Raging Resistance (traditions)', `The two you chose: ${a} and ${b}.`)] })) }],
    not_encoded: ['Superstition: its resistance to damage from spells of two traditions isn\'t a number on the sheet'],
  }),
];
