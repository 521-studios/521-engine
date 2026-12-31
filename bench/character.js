// fc82 step 4, PR 1 (doc 14 §9): how fast is a level-20 character? A generated build of about 120 applications,
// 2,000 effects and 1,000 nodes, in roughly the shape of the format 0.1 fighter (test/fixtures/character), timed as
// a full replay, a changed answer and one explain(). No real class data. Runs the same in Node
// (tools/bench-character.mjs), goja (go run . bench) and a browser (tools/bench-browser.py).
//
// Since PR 3 "replay" is build() (doc 14 §5): the root has a slot for each application, a step picks each one, and
// build() runs its passes, loads, resolves and checks. Since PR 4 replay ends with the character document
// (pf2e/character.js), as a host's would, with four equipped weapons for it to place. Ranks fold level by
// level (doc 14 §3), and one proficiency module serves every ranked number through its args.
import { build } from '../src/build.js';
import { Registry } from '../src/registry.js';
import { USER_CAPS } from '../src/user.js';
import { characterDocument, play } from '../pf2e/character.js';
import { MODULES } from '../pf2e/modules.js';
import { mergeOverlay, overlayFor, spellId } from '../pf2e/records.js';
import { withPrerequisites } from '../pf2e/prerequisites.js';
import { COMMON_LANGUAGES, SKILL_ATTRIBUTES } from '../pf2e/rules.js';

const ATTRS = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const SKILLS = ['acrobatics', 'arcana', 'athletics', 'crafting', 'deception', 'diplomacy', 'intimidation', 'medicine', 'nature',
  'occultism', 'performance', 'religion', 'society', 'stealth', 'survival', 'thievery', 'lore_a', 'lore_b', 'lore_c', 'lore_d'];
const SAVES = ['fortitude', 'reflex', 'will'];
const TYPES = ['status', 'circumstance', 'item', 'untyped'];

// mulberry32: the same build every run, everywhere.
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Proficiency, as the #86 fighter's: 0 untrained, else 2 x rank + level, read through graph.resolve.
const RANKED = [...SKILLS.map((s) => `skills.${s}`), ...SAVES.map((s) => `saves.${s}`), 'perception', 'class_dc', 'ac'];
const PROF = 'cmp:b0';
const READS_STR = 'cmp:b1'; // a published module the user-record worst case cycles through (fc82.19)
const RANK = { fold: 'rank' };
export const modules = () => {
  const r = new Registry();
  r.addModule(PROF, ({ graph, args }) => {
    const rank = graph.resolve(args.rank);
    return rank > 0 ? 2 * rank + graph.resolve('level') : 0;
  });
  r.addModule(READS_STR, ({ graph }) => graph.resolve('str') + 1);
  return r;
};

// Where the character document keeps each number the root points at.
const SAVE = { fortitude: 'fort', reflex: 'ref', will: 'will' };
const PLACE = {
  level: '/stat_block/creature_type/level', ac: '/stat_block/defense/ac/value', hp: '/stat_block/defense/hitpoints/0/hp',
  perception: '/stat_block/senses/perception/value', class_dc: '/character/class_dc',
  ...Object.fromEntries(ATTRS.map((a) => [`attributes.${a}`, `/stat_block/statistics/${a}`])),
  ...Object.fromEntries(SAVES.map((s) => [`saves.${s}`, `/stat_block/defense/saves/${SAVE[s]}/value`])),
};

// The root: level, attributes, ranks, the numbers a stat block shows (with pointers), Strikes with damage.
function root() {
  const nodes = { level: { base: 1, pointer: PLACE.level } };
  const effects = [];
  const put = (name, base = 0, pointer = true, data) => {
    nodes[name] = { base, ...(pointer && PLACE[name] ? { pointer: PLACE[name] } : {}), ...(data ? { data } : {}) };
  };
  ATTRS.forEach((a) => put(`attributes.${a}`, 0));
  RANKED.forEach((n, i) => {
    put(`rank.${n}`, 0, false, RANK);
    put(n, n === 'ac' ? 10 : n === 'class_dc' ? 10 : 0, true, { attribute: ATTRS[i % 6], kind: n.split('.')[0] });
    effects.push({ target: n, from: `attributes.${ATTRS[i % 6]}` }, { target: n, compute: PROF, args: { rank: `rank.${n}` } });
  });
  for (const k of ['unarmed', 'simple', 'martial', 'advanced', 'unarmored', 'light', 'medium', 'heavy']) {
    put(`rank.gear.${k}`, 0, false, RANK);
    effects.push({ target: `rank.gear.${k}`, op: 'rank', value: 1 });
  }
  put('hp', 8);
  effects.push({ target: 'hp', from: 'attributes.con' }, { target: 'hp', from: 'level' });
  const damage = {};
  for (let i = 0; i < 8; i++) {
    put(`strike.s${i}.attack`, 0, true, { attribute: i % 2 ? 'dex' : 'str', kind: 'strike' });
    effects.push({ target: `strike.s${i}.attack`, from: `attributes.${i % 2 ? 'dex' : 'str'}` }, { target: `strike.s${i}.attack`, compute: PROF, args: { rank: 'rank.gear.martial' } });
    damage[`strike.s${i}.damage`] = { components: [{ count: 1, die: 8, flat: 0, type: 'slashing' }] };
    effects.push({ target: `strike.s${i}.damage.0.flat`, from: 'attributes.str' });
  }
  // A few wildcards over every skill, read with where, as armor and conditions do.
  effects.push({ target: 'skills.*', value: -1, bonus_type: 'status', where: { attribute: 'dex' } }, { target: 'skills.*', value: -1, bonus_type: 'item', where: { attribute: 'str' } });
  return { id: 'root', stacking: { status: 'highest', circumstance: 'highest', item: 'highest' }, nodes, damage, effects };
}

// An application: a feat, a class feature, a boost. A stress one has its own nodes (some reading others' nodes),
// rank grants, many typed bonuses and wildcards, about 17 effects. A realistic one is what 521-Architect counted in
// #86's fighter at level 5 (22 applications, 96 effects, 77 nodes; about 2.5 effects each beyond the root's), doubled
// for what it leaves out (feats with no effects yet, runes): about 5 effects and one node in two.
const SHAPES = {
  stress: { nodes: 8, ranks: 2, bonuses: 8, reads: 3, extra: true },
  realistic: { nodes: 0.5, ranks: 1, bonuses: 3, reads: 0, extra: false },
};
function application(i, rand, prior, shape) {
  const id = `app${i}`;
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const ranked = [...SKILLS.map((s) => `skills.${s}`), ...SAVES.map((s) => `saves.${s}`), 'perception'];
  const nodes = {};
  const effects = [];
  const own = shape.nodes >= 1 ? shape.nodes : i % Math.round(1 / shape.nodes) === 0 ? 1 : 0;
  for (let k = 0; k < own; k++) nodes[`${id}.n${k}`] = { base: Math.floor(rand() * 5) };
  // A grant or, one time in three, an increase, as a class's table mixes them.
  for (let k = 0; k < shape.ranks; k++) {
    const target = `rank.${pick(ranked)}`;
    effects.push((i + k) % 3 === 0 ? { target, op: 'increase' } : { target, op: 'rank', value: 1 + Math.floor(rand() * 4) });
  }
  for (let k = 0; k < shape.bonuses; k++) effects.push({ target: pick([...ranked, 'ac', 'hp']), value: 1 + Math.floor(rand() * 3), bonus_type: pick(TYPES) });
  for (let k = 0; k < Math.min(shape.reads, own); k++) effects.push({ target: `${id}.n${k}`, from: prior.length ? pick(prior) : 'level' });
  if (own > 0) effects.push({ target: pick(['hp', 'ac', 'perception']), from: `${id}.n0` });
  if (shape.extra) {
    effects.push({ target: `${id}.n3`, from: `attributes.${pick(ATTRS)}` });
    effects.push({ target: pick(['skills.*', 'saves.*', 'strike.*.attack']), value: 1, bonus_type: pick(TYPES), where: { attribute: pick(ATTRS) } });
    effects.push({ target: pick(['hp', 'ac', 'perception']), from: `${id}.n4` });
  }
  if (i % 10 === 0) effects.push({ target: `attributes.${ATTRS[i % 6]}`, value: 1 });
  // Six or so applications a level, levels 1 to 20.
  return { id, level: 1 + Math.floor(i / 6), nodes, effects };
}

// An equipped weapon, as the fighter fixture's longsword: its own Strike (doc 14 §1), placed by the character
// document from its published record.
const EQUIPPED = 4;
const weapon = (i) => ({
  id: `weapon${i}`, name: 'Longsword', type: 'weapon',
  json: { name: 'Longsword', aonid: 386, 'game-obj': 'Weapons', stat_block: {
    traits: [{ name: 'Versatile', value: 'P', type: 'trait' }],
    offense: { weapon_modes: [{ subtype: 'melee', damage: [{ damage_type: 'slashing', dice_count: 1, die_size: 8, formula: '1d8' }] }] },
  } },
  strikes: { melee: { mode: 'melee' } },
  nodes: { 'strikes.{app}.melee.attack': { base: 0 }, 'strikes.{app}.melee.map2': { base: -5 }, 'strikes.{app}.melee.map3': { base: -10 } },
  damage: { 'strikes.{app}.melee.damage': { components: [{ count: 1, die: 8, flat: 0, type: 'slashing' }] } },
  effects: [
    { target: 'strikes.{app}.melee.attack', from: 'attributes.str' },
    { target: 'strikes.{app}.melee.attack', compute: PROF, args: { rank: 'rank.gear.martial' } },
    { target: 'strikes.{app}.melee.map2', from: 'strikes.{app}.melee.attack' },
    { target: 'strikes.{app}.melee.map3', from: 'strikes.{app}.melee.attack' },
    { target: 'strikes.{app}.melee.damage.0.flat', from: 'attributes.str' },
  ],
});

// One build: the root, then n applications of a shape. change picks a different seed for one application (a changed
// answer).
// The root gets a level choice and a slot per application; the steps answer level 20 and pick each application.
export function generate({ apps = 119, seed = 521, change, shape = 'stress' } = {}) {
  const top = root();
  const objs = [top];
  const prior = [];
  for (let i = 0; i < apps; i++) {
    const app = application(i, rng(i === change ? seed * 7 + i : seed + i), prior, SHAPES[shape]);
    objs.push(app);
    prior.push(...Object.keys(app.nodes).slice(4));
  }
  // Lists (fc82.2), about what a character holds: 12 applications add a language, a trait or a sense each, as an
  // ancestry's published fields and its feats would, and one sense is a heritage's 'or darkvision' instead.
  top.nodes = { ...top.nodes, languages: { list: true }, traits: { list: true }, senses: { list: true }, 'ancestry.senses': { list: true } };
  const LISTED = ['languages', 'traits', 'senses', 'languages', 'traits', 'languages', 'languages', 'traits', 'languages', 'ancestry.senses', 'languages', 'traits'];
  LISTED.forEach((list, i) => objs[i + 1].effects.push({ target: list, op: 'add', entry: { id: `${list}_${i}`, name: `Entry ${i}` } }));
  objs[13].effects.push({ target: 'senses', op: 'add', entry: { id: 'low_light_vision' }, instead: { has: 'ancestry.senses_9', in: 'ancestry.senses', entry: { id: 'darkvision' } } });
  const records = new Map(objs.slice(1).map((o) => [o.id, { ...o, type: 'feat' }]));
  for (let i = 0; i < EQUIPPED; i++) records.set(`weapon${i}`, weapon(i));
  top.choices = [{ id: 'level', level: 1, number: { min: 1, max: 20 }, node: 'level' }, ...objs.slice(1).map((o) => ({ id: `slot-${o.id}`, level: o.level, from: { type: 'feat' } }))];
  const step = (i, slot, pick) => ({ kind: 'choice', id: `01BENCH${String(i).padStart(19, '0')}`, v: 1, params: { slot, pick } });
  const steps = [step(0, 'root/level', { number: 20 }), ...objs.slice(1).map((o, i) => step(i + 1, `root/slot-${o.id}`, { id: o.id })),
    ...Array.from({ length: EQUIPPED }, (_, i) => ({ kind: 'equip', id: `01BENCHW${String(i).padStart(18, '0')}`, v: 1, params: { item: { id: `weapon${i}` } } }))];
  return { objs, root: top, steps, records };
}

export function replay({ root: top, steps, records }, registry) {
  const result = build(top, steps, (ref) => records.get(ref.id), { registry });
  if (result.marks.length || result.status !== 'done') throw new Error(`bench build: ${result.status}, ${JSON.stringify(result.marks.slice(0, 3))}`);
  const g = result.graph;
  const values = g.resolveAll();
  return { g, values, doc: characterDocument(result, { name: 'Bench' }).json, result };
}

const stats = (ms) => {
  const s = [...ms].sort((a, b) => a - b);
  return { median: s[Math.floor(s.length / 2)], max: s.at(-1), runs: s.length };
};

// now(): a millisecond clock. Times each build's steps `runs` times after `warm` warm-up runs: the realistic build
// is what the budget is for; the stress build has no pass mark (521-Architect, #88).
// Feat prerequisites (fc82.57): a 20th-level character on the real root with a feat at each level, each with three printed
// parts (a rank, an attribute, the feat before it). built: build() alone; checked: the same and withPrerequisites().
export function prerequisites(time) {
  const LEVELS = Array.from({ length: 20 }, (_, i) => i + 1);
  const root = overlayFor({ id: 'pf2e:rules:character' });
  const top = { ...root, choices: [...root.choices, ...LEVELS.map((level) => ({ id: `bench-${level}`, level, from: { type: 'feat' } }))] };
  const skills = Object.keys(SKILL_ATTRIBUTES);
  const feats = new Map(LEVELS.map((n) => {
    const skill = skills[n % skills.length];
    return [`feat:${n}`, mergeOverlay({ name: `Feat ${n}`, type: 'feat', 'game-obj': 'Feats', aonid: n, 'entry-id': `feat:${n}`, sources: [{ name: 'Player Core', page: 1 }],
      feat: { level: n, text: 'x'.repeat(1000), traits: [{ name: 'General' }], prerequisite: `trained in *${skill}*; Strength +1; *Feat ${n - 1}*`, links: [{ name: skill, 'game-obj': 'Skills', aonid: 1 }, { name: `Feat ${n - 1}`, 'game-obj': 'Feats', aonid: n - 1 }] } },
    { entry_id: `feat:${n}`, effects: [{ target: `rank.skills.${skill}`, op: 'rank', value: 1 }] })];
  }));
  const load = (ref) => feats.get(ref.entry_id) ?? (ref.entry_id ? { id: ref.entry_id, name: ref.name, type: 'option' } : overlayFor(ref));
  const steps = [['root/level', { number: 20 }], ...[1, 5, 10, 15, 20].map((l) => [`root/boosts-${l}`, { value: 'str' }]), ...LEVELS.map((n) => [`root/bench-${n}`, { entry_id: `feat:${n}`, name: `Feat ${n}` }])]
    .map(([slot, pick], i) => ({ kind: 'choice', id: `01BENCHP${String(i).padStart(4, '0')}`, v: 1, params: { slot, pick } }));
  const registry = new Registry();
  for (const [h, fn] of Object.entries(MODULES)) registry.addModule(h, fn);
  const go = () => build(top, steps, load, { registry, lists: { skills, languages: COMMON_LANGUAGES } });
  const lacks = withPrerequisites(go()).marks.filter((m) => m.code === 'prerequisite').length;
  if (lacks !== 1) throw new Error(`bench prerequisites: ${lacks} feats marked, not only the first`);
  return { built: time(go), checked: time(() => withPrerequisites(go())) };
}

export function run({ now, runs = 15, warm = 3 }) {
  const registry = modules();
  const time = (fn, n = runs, w = warm) => {
    for (let i = 0; i < w; i++) fn();
    const ms = [];
    for (let i = 0; i < n; i++) {
      const t = now();
      fn();
      ms.push(now() - t);
    }
    return stats(ms);
  };
  const measure = (shape) => {
    const base = generate({ shape });
    const changed = generate({ shape, change: 60 });
    const size = { applications: base.objs.length, effects: 0, nodes: 0 };
    for (const o of base.objs) size.effects += o.effects.length;
    const { g, values, result } = replay(base, registry);
    size.nodes = Object.keys(values).length;
    return {
      size,
      replay: time(() => replay(base, registry)),
      changed_answer: time(() => replay(changed, registry)),
      explain: time(() => g.explain('skills.athletics')),
      // A toggle (fc82.21): play() on the kept build result, no replay. It should cost less than one.
      play: time(() => play(result, { on: [{ against: 'undead' }], off: ['fire'] })),
      // With conditions (fc82.29): play() loads them into a copy of the graph each time.
      play_conditions: time(() => play(result, { conditions: [{ name: 'frightened', value: 2 }, { name: 'prone' }, { name: 'off-guard', against: 'the flanker' }] })),
    };
  };
  // A spellbook (fc82.42 PR 3, 521-Architect): 64 or 150 spells in the book and 43 prepared, on the realistic character and
  // on a 20th-level Wizard on the real root (its class and school records cut to the fields the rules read, no feats or
  // ancestry). replay: every record merged already, as a host must keep them. first: nothing merged yet, a host's first build.
  // A spell is made up, about the size of print's (10 KB).
  const spell = (i) => {
    const [name, cantrip] = [`Spell ${i}`, i < 11];
    return { name, type: 'spell', 'entry-id': `spell:${i}`, aonid: i, sources: [{ name: 'Player Core', page: 1 }], spell: { name, rank: cantrip ? 1 : 1 + (i % 9), spell_type: cantrip ? 'cantrip' : 'spell', text: 'x'.repeat(8000),
      traits: [cantrip ? 'Cantrip' : 'Fire', 'Concentrate', 'Manipulate'].map((t) => ({ name: t, text: 'y'.repeat(200) })), spell_access: ['arcane', 'primal'].map((t) => ({ access_type: 'tradition', name: t })) } };
  };
  const published = new Map(Array.from({ length: 150 }, (_, i) => spell(i)).map((p) => [p['entry-id'], p]));
  const SLOTS = Array.from({ length: 20 }, (_, i) => ({ level: i + 1, cantrips: 5, slots: Object.fromEntries(Array.from({ length: 10 }, (_, r) => [r + 1, 2 * r + 1 > i + 1 ? 0 : r === 9 ? 1 : 2 * r + 1 === i + 1 ? 2 : 3])) }));
  const WIZARD = { name: 'Wizard', type: 'class', 'entry-id': '94e5a738-8fdf-490d-9fa2-b5b381132730', sources: [], class: { hit_points: 6, key_attribute: { attributes: ['Intelligence'] }, spell_slots: { rows: SLOTS },
    proficiencies: { spells: [{ name: 'arcane spell attack modifier', rank: 'trained' }] }, features: [{ name: 'Wizard Spellcasting', level: 1, text: 'your spell attack modifier and spell DC use your Intelligence modifier.' }] } };
  const SCHOOL = { name: 'School', type: 'subclass', 'entry-id': 'school', sources: [], subclass: { class: 'Wizard', kind: 'Arcane School', sections: [{ name: 'School Spells', text: '' }, { name: 'Curriculum',
    text: Array.from({ length: 10 }, (_, r) => `${r ? `${r}th` : 'cantrips'}: ${Array.from({ length: 2 }, (_, k) => `*Spell ${r ? 10 + r + 9 * k : k}*`).join(', ')}`).join('\n'),
    links: Array.from({ length: 40 }, (_, i) => ({ name: `Spell ${i}`, 'game-obj': 'Spells', aonid: i })) }] } };
  for (const p of [WIZARD, SCHOOL]) published.set(p['entry-id'], p);
  const pf2e = new Registry();
  for (const [h, fn] of Object.entries(MODULES)) pf2e.addModule(h, fn);
  const book = (top, steps, load, slots, count, options) => {
    let n = 0;
    const pick = (slot, p) => ({ kind: 'choice', id: `01BENCHZ${String(n++).padStart(4, '0')}`, v: 1, params: { slot, pick: p } });
    const all = [...steps, ...Array.from({ length: count }, (_, i) => pick(slots.book, { entry_id: `spell:${i}`, name: `Spell ${i}` })),
      ...Array.from({ length: 43 }, (_, i) => (i < 6 ? pick(slots.cantrips, { value: spellId(`Spell ${i}`) }) : pick(slots.prepare(1 + (i % 9)), { value: spellId(`Spell ${11 + (i % 53)}`) })))];
    const keep = (kept = new Map()) => (ref) => { const k = ref.entry_id ?? ref.id; if (!kept.has(k)) kept.set(k, load(ref)); return kept.get(k); };
    const cached = keep();
    const go = (l) => characterDocument(build(top, all, l, options), { name: 'Bench' });
    const check = build(top, all, cached, options);
    const at = Object.keys(check.held).find((l) => l.endsWith('.learned'));
    if (check.status !== 'done' || check.held[at].length !== count || check.steps.some((s) => s.status !== 'applied')) throw new Error(`bench spellbook: ${check.status}, ${check.held[at].length} spells, ${JSON.stringify(check.steps.find((s) => s.status !== 'applied'))}`);
    return { applications: check.applications.length, replay: time(() => go(cached)), first: time(() => go(keep())) };
  };
  // The Fist the root grants has no published record here, so it's a blank one.
  const merged = (ref) => (published.has(ref.entry_id) ? mergeOverlay(published.get(ref.entry_id), overlayFor(ref)) : ref.entry_id ? { id: ref.entry_id, name: ref.name, type: 'option' } : overlayFor(ref));
  const spellbooks = {};
  {
    const base = generate({ shape: 'realistic' });
    const list = 'spellcasting.wizard.learned';
    const top = { ...base.root, nodes: { ...base.root.nodes, [list]: { list: true } }, choices: [...base.root.choices,
      { id: 'book', level: 1, count: null, adds: list, from: { type: 'spell', traits: ['arcane'], access: ['uncommon', 'rare'] } },
      ...Array.from({ length: 10 }, (_, r) => ({ id: `prepare-${r}`, level: 1, count: 10, daily: true, prepares: { class: 'wizard', ...(r ? { rank: r } : { cantrips: true }) }, from: { list, ...(r ? { not_traits: ['cantrip'] } : { traits: ['cantrip'] }) } }))] };
    const load = (ref) => (ref.entry_id?.startsWith('spell:') ? merged(ref) : base.records.get(ref.id));
    const real = overlayFor({ id: 'pf2e:rules:character' });
    const [C, S] = ['01BENCHC', '01BENCHS'];
    const steps = [['01BENCHA', 'root/level', { number: 20 }], [C, 'root/class', { entry_id: WIZARD['entry-id'], name: 'Wizard' }], [S, `${C}/arcane-school/school`, { entry_id: 'school', name: 'School' }]]
      .map(([id, slot, pick]) => ({ kind: 'choice', id, v: 1, params: { slot, pick } }));
    for (const n of [64, 150]) {
      spellbooks[`realistic_${n}`] = book(top, base.steps, load, { book: 'root/book', cantrips: 'root/prepare-0', prepare: (r) => `root/prepare-${r}` }, n, { registry });
      spellbooks[`wizard_${n}`] = book(real, steps, merged, { book: `${C}/wizard-spellcasting/learned`, cantrips: `${C}/wizard-spellcasting/prepare-cantrips`, prepare: (r) => `${C}/wizard-spellcasting/prepare-${r}` }, n,
        { registry: pf2e, lists: { skills: Object.keys(SKILL_ATTRIBUTES), languages: COMMON_LANGUAGES } });
    }
  }
  // Many cycles (521-Architect, #92): one record with n effects that each read their own target, so build() drops
  // every one. A user record could do this; the time sets the size cap user records need (doc 14 §7).
  const cycles = (n) => {
    const top = { id: 'root', nodes: { x: { base: 0 } }, choices: [{ id: 'pick', level: 1, from: { type: 'feat' } }] };
    const loop = { id: 'loop', type: 'feat', effects: Array.from({ length: n }, () => ({ target: 'x', from: 'x' })) };
    const steps = [{ kind: 'choice', id: '01BENCHLOOP', v: 1, params: { slot: 'root/pick', pick: { id: 'loop' } } }];
    return time(() => build(top, steps, () => loop, { registry }));
  };
  // The worst user-record builds (fc82.19, doc 14 §7), each inside every build-wide cap (USER_CAPS: build user
  // effects, reads of them with a from, pairs once wildcards match), in records of 100 effects. Reads, as many as the
  // cap: on one node (self_cycles), through a published module (module_cycles), of missing nodes (missing), a chain
  // ending in the module (chain), one cycle through every read (long_cycle), random edges over 100 nodes (random); and
  // as many wildcard reads over 100 nodes as the pairs cap lets in (wildcards). Plain adds fill each to the build cap.
  // These start from three nodes; realistic_long_cycle is the long cycle on the realistic character, written out too.
  const userWorst = (reads, nodes = {}) => {
    const top = { id: 'root', nodes: { x: { base: 0 }, str: { base: 2 }, atk: { base: 0 } }, effects: [{ target: 'atk', compute: READS_STR }],
      choices: Array.from({ length: USER_CAPS.build / 100 + 1 }, (_, i) => ({ id: `p${i}`, level: 1, from: { type: 'feat' } })) };
    const effects = [...reads, ...Array.from({ length: USER_CAPS.build - reads.length }, () => ({ target: 'x', value: 1 }))];
    const records = Array.from({ length: USER_CAPS.build / 100 }, (_, i) => ({ id: `user:r${i}`, type: 'feat', name: `r${i}`, effects: effects.slice(i * 100, i * 100 + 100) }));
    records.push({ id: 'user:nodes', type: 'feat', name: 'nodes', nodes });
    const steps = records.map((r, i) => ({ kind: 'choice', id: `01BENCHUSER${String(i).padStart(2, '0')}`, v: 1, params: { slot: `root/p${i}`, pick: { id: r.id } } }));
    const byId = new Map(records.map((r) => [r.id, r]));
    const check = build(top, steps, (ref) => byId.get(ref.id), { registry });
    if (check.status !== 'done') throw new Error(`bench user_worst: ${check.status}`);
    if (check.marks.some((m) => m.code === 'too_many_user_effects')) throw new Error(`bench user_worst passes a cap: ${JSON.stringify(check.marks.find((m) => m.code === 'too_many_user_effects'))}`);
    return time(() => build(top, steps, (ref) => byId.get(ref.id), { registry }));
  };
  // Sized from the caps, so the bench follows them: R reads, and as many wildcard reads over 100 nodes as the pairs
  // cap lets in beside the plain adds. The nodes go in one record past the 100-node cap: bench input, not checked.
  const R = USER_CAPS.reads;
  const W = Math.min(R, Math.floor((USER_CAPS.pairs - USER_CAPS.build) / 99));
  const named = (name, n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`${name}.n${i}`, { base: 0 }]));
  let seed = 7;
  const rnd = (n) => ((seed = (seed * 1103515245 + 12345) % 2147483648) % n);
  const reads = (f) => Array.from({ length: R }, (_, i) => f(i));
  const user_worst = {
    self_cycles: userWorst(reads(() => ({ target: 'x', from: 'x' }))),
    module_cycles: userWorst(reads(() => ({ target: 'str', from: 'atk' }))),
    missing: userWorst(reads((j) => ({ target: 'x', from: `nowhere.${j}` }))),
    chain: userWorst(reads((i) => ({ target: `c.n${i}`, from: i === R - 1 ? 'atk' : `c.n${i + 1}` })), named('c', R)),
    long_cycle: userWorst(reads((i) => ({ target: `c.n${i}`, from: `c.n${(i + 1) % R}` })), named('c', R)),
    random: userWorst(reads(() => ({ target: `r.n${rnd(100)}`, from: `r.n${rnd(100)}` })), named('r', 100)),
    wildcards: userWorst(reads(() => ({ target: 'w.*', from: 'x' })).slice(0, W), named('w', 100)),
  };
  {
    const base = generate({ shape: 'realistic' });
    const nodes = named('c', R);
    const effects = [...reads((i) => ({ target: `c.n${i}`, from: `c.n${(i + 1) % R}` })), ...Array.from({ length: USER_CAPS.build - R }, () => ({ target: 'c.n0', value: 1 }))];
    const users = Array.from({ length: USER_CAPS.build / 100 }, (_, i) => ({ id: `user:r${i}`, type: 'feat', name: `r${i}`, effects: effects.slice(i * 100, i * 100 + 100) }));
    users.push({ id: 'user:nodes', type: 'feat', name: 'nodes', nodes });
    const top = { ...base.root, choices: [...base.root.choices, ...users.map((r) => ({ id: `u-${r.id}`, level: 1, from: { type: 'feat' } }))] };
    const steps = [...base.steps, ...users.map((r, i) => ({ kind: 'choice', id: `01BENCHUSER${String(i).padStart(2, '0')}`, v: 1, params: { slot: `root/u-${r.id}`, pick: { id: r.id } } }))];
    const records = new Map([...base.records, ...users.map((r) => [r.id, r])]);
    const go = () => characterDocument(build(top, steps, (ref) => records.get(ref.id), { registry }), { name: 'Bench' });
    if (build(top, steps, (ref) => records.get(ref.id), { registry }).marks.some((m) => m.code === 'too_many_user_effects')) throw new Error('bench realistic_long_cycle passes a cap');
    user_worst.realistic_long_cycle = time(go);
  }
  // Switches at the build cap (fc82.21, 521-Architect on #132), on the realistic character's first weapon, written out:
  // 1,000 count lines each against its own label (count_switches); as many keyed appends as the appends cap lets in,
  // each its own record and source (keyed_appends); and those again with a count line each under another label
  // (keyed_both). Over the cap, 1,000 appends took 34 s in goja (fc82.26).
  const switches = (users, on) => {
    const base = generate({ shape: 'realistic' });
    const top = { ...base.root, choices: [...base.root.choices, ...users.map((r) => ({ id: `u-${r.id}`, level: 1, from: { type: 'feat' } }))] };
    const steps = [...base.steps, ...users.map((r, i) => ({ kind: 'choice', id: `01BENCHSW${String(i).padStart(4, '0')}`, v: 1, params: { slot: `root/u-${r.id}`, pick: { id: r.id } } }))];
    const records = new Map([...base.records, ...users.map((r) => [r.id, r])]);
    const go = () => characterDocument(build(top, steps, (ref) => records.get(ref.id), { registry }), { name: 'Bench' });
    const check = build(top, steps, (ref) => records.get(ref.id), { registry });
    if (check.status !== 'done' || check.marks.some((m) => m.code !== 'homemade')) throw new Error(`bench switches: ${check.status}, ${JSON.stringify(check.marks.slice(0, 3))}`);
    // With on, a play() toggle on the kept result instead: every keyed line's switch on.
    if (on) return time(() => play(check, { on }), 5, 1);
    return time(go, 5, 1); // the cases are big: 5 runs, 1 warm-up
  };
  const D = `strikes.01BENCHW${'0'.repeat(18)}.melee.damage`;
  const FIRE = { count: 1, die: 6, type: 'fire' };
  const lines = Array.from({ length: USER_CAPS.build }, (_, i) => ({ target: `${D}.0.count`, value: 1, against: `label ${i}` }));
  user_worst.count_switches = switches(Array.from({ length: USER_CAPS.build / 100 }, (_, i) => ({ id: `user:c${i}`, type: 'feat', name: `c${i}`, effects: lines.slice(i * 100, i * 100 + 100) })));
  user_worst.keyed_appends = switches(Array.from({ length: USER_CAPS.appends }, (_, i) => ({ id: `user:k${i}`, type: 'feat', name: `k${i}`, effects: [{ target: D, op: 'append', against: `label ${i}`, value: FIRE }] })));
  const both = Array.from({ length: USER_CAPS.appends }, (_, i) => ({ id: `user:b${i}`, type: 'feat', name: `b${i}`,
    effects: [{ target: D, op: 'append', against: `label ${i}`, value: FIRE }, { target: `${D}.user:b${i}@{app}.count`, value: 1, situation: `place ${i}` }] }));
  user_worst.keyed_both = switches(both);
  user_worst.keyed_both_play = switches(both, both.flatMap((r) => [{ against: r.effects[0].against }, { situation: r.effects[1].situation }]));
  // keyed_wild (521-Architect on #133): those appends, then as many lines on <damage>.*.count as the pairs cap lets in,
  // half with a label of their own. Each reaches the printed count and every appended one.
  const fit = Math.floor((USER_CAPS.pairs - USER_CAPS.appends) / (USER_CAPS.appends + 1));
  user_worst.keyed_wild = switches([...Array.from({ length: USER_CAPS.appends }, (_, i) => ({ id: `user:w${i}`, type: 'feat', name: `w${i}`, effects: [{ target: D, op: 'append', against: `label ${i}`, value: FIRE }] })),
    { id: 'user:wz', type: 'feat', name: 'wz', effects: Array.from({ length: fit }, (_, i) => ({ target: `${D}.*.count`, value: 1, ...(i % 2 ? { against: `line ${i}` } : {}) })) }]);
  return { realistic: measure('realistic'), spellbooks, prerequisites: prerequisites(time), stress: measure('stress'), many_cycles: Object.fromEntries([100, 400, 1000].map((n) => [n, cycles(n)])), user_worst };
}
