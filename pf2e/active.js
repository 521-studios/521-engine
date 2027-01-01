// Effects active now (fc82.102; 521-Architect's active-effects.md): what play() is passed as active, turned into objects to load on a copy of the graph. Play state
// only: nothing of it is in steps, build(), the file or an export. The records' `active` blocks are in records/active/effects.js.
import { battleForm, formRank, shapesOf } from './forms.js';
import { OVERLAYS } from './records/index.js';

const list = (x) => (Array.isArray(x) ? x : []);
const isObject = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
export const activeSource = (id) => `pf2e:active:${id}`;

const RANK = (r) => Number.isInteger(r) && r >= 1 && r <= 10;
function check(active, recordFor) {
  const ok = Array.isArray(active) && active.every((a) => isObject(a) && typeof a.id === 'string' && a.id !== '' && isObject(a.ref) && (a.variant === undefined || typeof a.variant === 'string')
    && (a.rank === undefined || RANK(a.rank)) && (a.picks === undefined || isObject(a.picks)) && ['benefit', 'together'].every((k) => a[k] === undefined || typeof a[k] === 'boolean'));
  if (!ok) throw new Error('play takes active: [{ id, ref, variant?, rank? (1 to 10), picks?, benefit?, together? }]');
  const twice = active.find((a, i) => active.findIndex((b) => b.id === a.id) !== i);
  if (twice) throw new Error(`active has two entries with the id ${twice.id}`);
  if (active.length && typeof recordFor !== 'function') throw new Error('play takes recordFor with active: the function build() takes');
}

// One entry's block: its own fields with its grade's or rank's added, or why it doesn't count.
function blockOf({ rank, variant }, record, graph) {
  const { grades, ranks, ...base } = record?.active ?? {};
  if (!record?.active) return { reason: 'no rules yet' };
  if (grades && !Object.hasOwn(grades, variant ?? '')) return { reason: 'grade needed' };
  const cast = Math.max(rank ?? 0, record.level ?? 0);
  const at = ranks ? Math.max(...Object.keys(ranks).map(Number).filter((r) => r <= cast)) : undefined;
  const own = grades ? grades[variant] : ranks?.[at] ?? {};
  // What a feat adds to it (Mutant Physique).
  const more = own.with && graph.hasNode(own.with.node) && graph.resolve(own.with.node) > 0 ? own.with : {};
  const parts = [base, own, more];
  const size = ranks || base.form ? cast : record.level ?? 0; // of two of one effect, the higher counts
  const all = (key) => parts.flatMap((p) => list(p[key]));
  return { size, block: { form: base.form, duration: own.duration ?? base.duration, drawbacks: base.drawbacks ?? {}, once: own.once ?? base.once, ...Object.fromEntries(['effects', 'text', 'choices', 'strikes'].map((k) => [k, all(k)])), ...(more.strikes ? { strikes: more.strikes } : {}) } };
}

// A choice's options on this character: 'skills' is every skill, 'int_skills' the Intelligence-based, 'trained_skills' those it's trained in.
function optionsOf({ options }, graph) {
  if (Array.isArray(options)) return options;
  const skills = graph.names().filter((n) => n.startsWith('rank.skills.')).map((n) => n.slice('rank.skills.'.length)).filter((s) => graph.hasNode(`skills.${s}`));
  return skills.filter((s) => (options === 'int_skills' ? graph.explain(`skills.${s}`).data?.attribute === 'int' : options === 'trained_skills' ? graph.resolve(`rank.skills.${s}`) > 0 : true));
}

const traitsOf = (record) => list(record.json?.stat_block?.traits ?? record.json?.spell?.traits ?? record.json?.traits).map((t) => String(t?.name).toLowerCase());

// "A target can't be under the effect of more than one polymorph effect at a time": each in the order they started, the newest ends the one before. With the Mutagenist's
// greater field discovery a second mutagen joins the first, a third takes away one's benefit, and another polymorph effect both's; their drawbacks stay. The same one
// twice counts once, the higher, or the newer if they're equal; two shapes of one spell aren't the same. Sets lost (the reason it doesn't count) or benefit.
function clash(polymorph, twoMutagens) {
  let live = [];
  const end = (which) => { for (const e of live.filter((x) => !x.together && which(x))) e.lost = 'polymorph'; live = live.filter((e) => !e.lost); };
  for (const e of polymorph) {
    const same = live.findIndex((x) => x.record === e.record && x.shape?.id === e.shape?.id);
    if (same >= 0) {
      const [loser, winner] = e.size >= live[same].size ? [live[same], e] : [e, live[same]];
      loser.lost = loser.size < winner.size ? 'weaker' : 'polymorph';
      live[same] = winner;
      continue;
    }
    const mutagens = live.filter((x) => x.mutagen && !x.together);
    if (!e.together) {
      if (twoMutagens && e.mutagen) end((x) => !x.mutagen);
      else if (twoMutagens && mutagens.length > 1) { end((x) => !x.mutagen); for (const x of mutagens) x.benefit = false; }
      else end(() => true);
    }
    live.push(e);
    for (const x of live.filter((y) => y.mutagen && !y.together && y.benefit).slice(0, -2)) x.benefit = false;
  }
}

// { loaded: the objects to load, entries: switches.active, unused: [{ active: id, reason }] }.
// conditions: the sources of the conditions play() loads, whose penalties count on a battle form's numbers. strikers: the applications whose Strikes are on the sheet.
export function activeEffects(active, recordFor, graph, { conditions = [], strikers = [] } = {}) {
  check(active, recordFor);
  const unused = [];
  const polymorphs = [];
  const counted = new Map(); // an effect, with what was picked for it -> its entry
  for (const a of active) {
    const record = recordFor({ ...a.ref, ...(a.variant !== undefined ? { variant: a.variant } : {}) });
    const { reason, size, block } = blockOf(a, record, graph);
    if (reason) { unused.push({ active: a.id, reason }); continue; }
    const polymorph = traitsOf(record).includes('polymorph');
    const choices = [...block.choices, ...list(block.drawbacks.choices)].map((c) => ({ ...c, options: optionsOf(c, graph) }));
    const level = graph.resolve('level');
    const rank = block.form && formRank(block.form, size, a.picks, level);
    const shapes = block.form ? shapesOf(block.form, rank) : [];
    if (shapes.length > 1) choices.push({ id: 'shape', options: shapes.map((s) => s.id), names: Object.fromEntries(shapes.map(({ id, name, book }) => [id, book ? `${name} (${book})` : name])), text: 'Choose a battle form.' });
    const picks = Object.fromEntries(choices.filter((c) => c.options.includes(a.picks?.[c.id])).map((c) => [c.id, a.picks[c.id]]));
    const shape = shapes.length === 1 ? shapes[0] : shapes.find((s) => s.id === picks.shape);
    const one = { id: a.id, shape, rank, control: block.form?.focus === true && a.picks?.control === true, record: record.id, name: record.active.grades ? a.variant : record.name, size: rank ?? size, block, choices, picks, polymorph, mutagen: traitsOf(record).includes('mutagen'), benefit: a.benefit !== false, together: a.together === true };
    if (polymorph) { polymorphs.push(one); continue; }
    const open = choices.some((c) => !Object.hasOwn(picks, c.id));
    const key = JSON.stringify([record.id, picks, open ? a.id : 0]); // not answered yet, so it may differ from another
    const had = counted.get(key);
    if (had) unused.push({ active: (had.size >= size ? one : had).id, reason: 'weaker' });
    if (!had || size > had.size) counted.set(key, one);
  }
  const order = new Map(active.map((a, i) => [a.id, i]));
  clash(polymorphs, graph.hasNode('alchemy.two_mutagens') && graph.resolve('alchemy.two_mutagens') > 0);
  for (const { id, lost } of polymorphs) if (lost) unused.push({ active: id, reason: lost });
  const live = [...counted.values(), ...polymorphs.filter((e) => !e.lost)];
  const penalties = [...conditions, ...live.map((e) => activeSource(e.id))];
  // One form at most: with two kept by together, the last.
  const formed = live.filter((e) => e.shape && e.benefit).sort((a, b) => order.get(a.id) - order.get(b.id)).at(-1);
  const now = formed && battleForm(formed.block.form, { rank: formed.rank, pick: formed.shape, control: formed.control, graph, penalties, strikers });
  const kept = live.sort((a, b) => order.get(a.id) - order.get(b.id)).map(({ id, name, block, choices, picks, benefit }) => {
    const mine = id === formed?.id ? now : undefined;
    const parts = [...(benefit ? [block] : []), block.drawbacks, ...(mine ? [mine] : [])];
    const fill = (e) => JSON.parse(JSON.stringify(e).replace(/\{(\w+)\}/g, (whole, c) => picks[c] ?? whole));
    const own = new Set([...parts.flatMap((p) => list(p.choices)).map((c) => c.id), ...(benefit ? ['shape'] : [])]);
    const once = Object.assign({}, ...parts.map((p) => p.once ?? {}));
    if (once.damage?.times_level) once.damage = once.damage.times_level * graph.resolve('level');
    return { id, name, duration: mine?.duration ?? block.duration, nodes: mine?.nodes, effects: parts.flatMap((p) => list(p.effects)).map(fill).filter((e) => !/\{\w+\}/.test(e.target)), strikes: [...(benefit ? block.strikes : []), ...(mine?.strikes ?? [])],
      entry: { open: choices.filter((c) => own.has(c.id) && !Object.hasOwn(picks, c.id)), once, text: parts.flatMap((p) => list(p.text)), ...(benefit ? {} : { benefit: false }) } };
  });
  return {
    loaded: kept.map(({ id, name, effects, nodes }) => ({ id: activeSource(id), name, type: 'active', ...(nodes ? { nodes } : {}), effects })),
    ...(now ? { form: { active: formed.id, ...now.form } } : {}),
    // A Strike it gives is an application of its own, for this sheet alone.
    strikes: kept.flatMap(({ id, strikes }) => strikes.map((s) => ({ path: `active/${id}/${s.id}`, active: id, record: { id: `${activeSource(id)}:${s.id}`, type: 'active', ...s.record } }))),
    entries: kept.map(({ id, name, duration, entry: { open, once, text, ...rest } }) => ({ id, name, ...(duration ? { duration } : {}), ...rest, ...(open.length ? { open } : {}), ...(Object.keys(once).length ? { once } : {}), ...(text.length ? { text } : {}) })),
    unused,
  };
}

// Every published record with active rules, for a host to search: its entry_id, the grades to name, whether a rank matters, and what it asks.
export const activeRecords = () => OVERLAYS.filter((o) => o.active).map(({ entry_id, active: { grades, ranks, choices = [], drawbacks, form } }) => ({ entry_id, ...(grades ? { grades: Object.keys(grades) } : {}), ...(ranks ? { ranks: Object.keys(ranks).map(Number) } : {}), ...(form ? { shapes: shapesOf(form, 10).map(({ table, ...s }) => s) } : {}), ...(choices.length || drawbacks?.choices ? { choices: [...choices, ...list(drawbacks?.choices)] } : {}) }));
