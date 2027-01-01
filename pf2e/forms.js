// Battle forms (fc82.62; 521-Architect's active-effects.md §5 and §6): what a form replaces on the sheet while it's active, as lines for the graph's copy in play().
// "the special statistics can be adjusted only by circumstance bonuses, status bonuses, and penalties" (the polymorph trait, Player Core p. 301): each number is a
// set with form, which lets through only those (src/dag.js). penalties: the sources whose untyped penalties count, the conditions and effects active now; the build's own
// (armor's Speed reduction, which every form ignores) don't.
import { SKILL_ATTRIBUTES, SPEEDS } from './rules.js';
import { ARMOR_CHECK } from './modules.js';
import { strikeRules } from './strikes.js';

const LOW_LIGHT = { id: 'low_light_vision', name: 'Low-Light Vision' };
const SCENT = { id: 'scent', name: 'Scent', acuity: 'imprecise', range: 30 };
const BREATH = 'You can hold your breath for the duration of the transformation.';
const HOTW = 'Howl of the Wild';
const shape = (name, speeds, strikes, more = {}) => ({ name, speeds, strikes, ...more });
const hit = (name, damage, ...traits) => ({ name, damage, traits });

// at: by spell rank, each replacing what it names. ac is added to the level. athletics and the like: yours if higher (or), or the form's whatever yours is (set).
export const FORMS = {
  // Pest Form, Player Core p. 348, and the Core Rulebook's, with the same numbers.
  pest: {
    duration: '10 minutes', senses: [LOW_LIGHT, SCENT], traits: [{ id: 'animal', name: 'Animal' }], weaknesses: { physical: 5 }, text: ['You can\'t make Strikes. You can Dismiss the spell.'],
    at: { 1: { ac: 15, size: 'Tiny', or: { acrobatics: 10, stealth: 10 }, set: { athletics: -4 } } },
    shapes: { pest: shape('Pest', { land: 20 }, []), flying_pest: shape('Flying pest', { land: 20, fly: 20 }, [], { rank: 4 }) },
  },
  // Animal Form, Player Core p. 315, and the Core Rulebook's, with the same numbers and without Howl of the Wild's shapes.
  animal: {
    duration: '1 minute', senses: [LOW_LIGHT, SCENT], traits: [{ id: 'animal', name: 'Animal' }], text: ['You can Dismiss the spell.'],
    at: {
      2: { ac: 16, temp_hp: 5, attack: 9, damage: 1, or: { athletics: 9 }, size: 'Medium', reach: 5, dice: 1 },
      3: { ac: 17, temp_hp: 10, attack: 14, damage: 5, or: { athletics: 14 } },
      4: { ac: 18, temp_hp: 15, attack: 16, damage: 9, or: { athletics: 16 }, size: 'Large', reach: 10 },
      5: { ac: 18, temp_hp: 20, attack: 18, damage: 7, or: { athletics: 20 }, size: 'Huge', reach: 15, dice: 2 },
    },
    shapes: {
      ape: shape('Ape', { land: 25, climb: 20 }, [hit('fist', '2d6 bludgeoning')]),
      bear: shape('Bear', { land: 30 }, [hit('jaws', '2d8 piercing'), hit('claw', '1d8 slashing', 'Agile')]),
      bull: shape('Bull', { land: 30 }, [hit('horn', '2d8 piercing')]),
      canine: shape('Canine', { land: 40 }, [hit('jaws', '2d8 piercing')]),
      cat: shape('Cat', { land: 40 }, [hit('jaws', '2d6 piercing'), hit('claw', '1d10 slashing', 'Agile')]),
      deer: shape('Deer', { land: 50 }, [hit('antler', '2d6 piercing')]),
      frog: shape('Frog', { land: 25, swim: 25 }, [hit('jaws', '2d6 bludgeoning'), { ...hit('tongue', '2d4 bludgeoning'), reach: 15 }]),
      shark: shape('Shark', { swim: 35 }, [hit('jaws', '2d8 piercing')], { text: 'You breathe underwater but not in air.' }),
      snake: shape('Snake', { land: 20, climb: 20, swim: 20 }, [hit('fangs', '2d4 piercing plus 1d6 poison')]),
      crab: shape('Crab', { land: 25, swim: 15 }, [hit('big claw', '2d8 piercing'), hit('little claw', '2d4 piercing', 'Agile')], { book: HOTW, text: 'You can breathe in water and in air.' }),
      crocodile: shape('Crocodile', { land: 25, swim: 30 }, [hit('jaws', '2d8 piercing'), hit('tail', '1d8 bludgeoning', 'Agile')], { book: HOTW, text: BREATH }),
      orca: shape('Orca', { swim: 35 }, [hit('jaws', '2d8 piercing')], { book: HOTW, text: BREATH }),
      seal: shape('Seal', { land: 20, swim: 30 }, [hit('jaws', '2d6 piercing', 'Grapple')], { book: HOTW, text: BREATH }),
    },
  },
};

// The rank a form is cast at. Untamed Form's, and Wild Shape's, is a focus spell's: half your level, rounded up; with Form Control (picks.control) 2 lower, at least 1st.
export const formRank = ({ focus }, cast, picks, level) => (focus ? Math.max(1, Math.ceil(level / 2) - (picks?.control === true ? 2 : 0)) : cast);

// The shapes a spell offers at a rank: [{ id, name, book?, form }]. form.from: the tables it takes shapes from; a shape waits for its own rank and its table's lowest.
export const shapesOf = (form, rank) => form.from.flatMap((t) => Object.entries(FORMS[t].shapes)
  .filter(([, s]) => rank >= Math.max(s.rank ?? 0, ...[Math.min(...Object.keys(FORMS[t].at).map(Number))]) && !(form.legacy && s.book))
  .map(([id, s]) => ({ id, name: s.name, ...(s.book ? { book: s.book } : {}), table: t })));

// What the form picked puts on this sheet: { duration, once, text, effects, nodes, strikes, form }. penalties: see above.
export function battleForm(spec, { rank, pick, control, graph, penalties, strikers }) {
  const table = FORMS[pick.table];
  const s = table.shapes[pick.id];
  const n = Object.assign({}, ...Object.keys(table.at).map(Number).filter((r) => r <= rank).sort((a, b) => a - b).map((r) => table.at[r]));
  const set = (target, value, form = {}) => ({ target, op: 'set', value, form: { penalties, ...form } });
  const speeds = { land: 0, ...Object.fromEntries(SPEEDS.map((x) => [x, 0])), ...s.speeds };
  const has = (x) => graph.hasNode(x);
  const skill = ([k, v], own) => (Object.hasOwn(SKILL_ATTRIBUTES, k) ? [set(`skills.${k}`, v, own ? { own: true } : {})] : []);
  // "Ignore your armor's check penalty": what it takes off each skill comes back, on the ones a form doesn't name and on your own where that's compared.
  const checks = graph.names().filter((x) => x.startsWith('skills.')).map((x) => ({ target: x, value: -(graph.explain(x).modifiers ?? []).filter((m) => m.kept && m.module === ARMOR_CHECK).reduce((sum, m) => sum + m.value, 0) })).filter((e) => e.value > 0);
  // Your own unarmed attacks, for "If your unarmed attack bonus is higher, you can use it instead."
  const unarmed = graph.names().filter((x) => /^strikes\..*\.attack$/.test(x) && strikers.some((p) => x.startsWith(`strikes.${p}.`)) && graph.explain(x).data?.category === 'unarmed');
  const strikes = s.strikes.map((a) => {
    const reach = Math.max(n.reach, a.reach ?? 0);
    const damage = a.damage.split(' plus ').map((d) => { const [, count, die, type] = /^(\d+)d(\d+) (\w+)$/.exec(d); return { count: count * n.dice, die: Number(die), type }; });
    const json = { name: a.name, type: 'weapon', stat_block: { traits: [...a.traits, 'Magical', ...(reach > 5 ? [`Reach ${reach} feet`] : []), 'Unarmed'].map((t) => ({ name: t })), statistics: { category: 'Unarmed' },
      offense: { weapon_modes: [{ subtype: 'melee', damage: damage.map((d) => ({ damage_type: d.type, dice_count: d.count, die_size: d.die, formula: `${d.count}d${d.die}` })) }] } } };
    const built = strikeRules(json, { melee: { mode: 'melee' } });
    const at = 'strikes.{app}.melee';
    return { id: a.name.replaceAll(' ', '_'), record: { json, strikes: built.strikes, nodes: built.nodes, damage: built.damage, effects: [...built.effects,
      set(`${at}.attack`, n.attack, { own: { nodes: unarmed, ...(spec.focus ? { bonus: { value: 2, bonus_type: 'status' } } : {}) } }),
      // Its dice are the form's, and nothing of yours adds to them: no weapon specialization, no sneak attack.
      ...damage.flatMap((d, i) => [set(`${at}.damage.${i}.count`, d.count), set(`${at}.damage.${i}.die`, d.die), set(`${at}.damage.${i}.flat`, i ? 0 : n.damage)]),
      ...['sneak_attack', 'critical_specialization'].map((k) => set(`${at}.${k}`, 0, { none: true }))] } };
  });
  return {
    duration: control ? 'up to 1 hour' : table.duration, ...(n.temp_hp ? { once: { temp_hp: n.temp_hp } } : {}),
    text: [...table.text, ...(s.text ? [s.text] : []), ...(n.size !== 'Tiny' && n.size !== 'Medium' ? ['You must have space to expand into.'] : [])],
    nodes: Object.fromEntries(Object.keys(table.weaknesses ?? {}).filter((w) => !has(`weaknesses.${w}`)).map((w) => [`weaknesses.${w}`, { base: 0 }])),
    effects: [...checks, set('ac', n.ac + graph.resolve('level')),
      ...Object.entries(speeds).map(([k, v]) => [k === 'land' ? 'speed' : `speed.${k}`, v]).filter(([k]) => has(k)).map(([k, v]) => set(k, v, v ? {} : { none: true })), // "You lose your Speeds and gain those of the battle form."
      ...Object.entries(n.or ?? {}).flatMap((x) => skill(x, true)), ...Object.entries(n.set ?? {}).flatMap((x) => skill(x, false)),
      ...Object.entries(table.weaknesses ?? {}).map(([w, value]) => ({ target: `weaknesses.${w}`, value, bonus_type: 'resistance' }))],
    strikes,
    form: { name: s.name, size: n.size, reach: n.reach, senses: table.senses, traits: table.traits },
  };
}
