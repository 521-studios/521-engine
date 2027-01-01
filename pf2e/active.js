// Effects active now (fc82.102; 521-Architect's active-effects.md): what play() is passed as active, turned into objects to load on a copy of the graph. Play state
// only: nothing of it is in steps, build(), the file or an export. The records' `active` blocks are in records/active/effects.js.
import { OVERLAYS } from './records/index.js';

const list = (x) => (Array.isArray(x) ? x : []);
const isObject = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
export const activeSource = (id) => `pf2e:active:${id}`;

const RANK = (r) => Number.isInteger(r) && r >= 1 && r <= 10;
function check(active, recordFor) {
  const ok = Array.isArray(active) && active.every((a) => isObject(a) && typeof a.id === 'string' && a.id !== '' && isObject(a.ref) && (a.variant === undefined || typeof a.variant === 'string')
    && (a.rank === undefined || RANK(a.rank)) && (a.picks === undefined || isObject(a.picks)));
  if (!ok) throw new Error('play takes active: [{ id, ref, variant?, rank? (1 to 10), picks? }]');
  const twice = active.find((a, i) => active.findIndex((b) => b.id === a.id) !== i);
  if (twice) throw new Error(`active has two entries with the id ${twice.id}`);
  if (active.length && typeof recordFor !== 'function') throw new Error('play takes recordFor with active: the function build() takes');
}

// One entry's block: its own fields with its grade's or rank's added, or why it doesn't count.
function blockOf({ rank, variant }, record) {
  const { grades, ranks, ...base } = record?.active ?? {};
  if (!record?.active) return { reason: 'no rules yet' };
  if (grades && !Object.hasOwn(grades, variant ?? '')) return { reason: 'grade needed' };
  const cast = Math.max(rank ?? 0, record.level ?? 0);
  const at = ranks ? Math.max(...Object.keys(ranks).map(Number).filter((r) => r <= cast)) : undefined;
  const own = grades ? grades[variant] : ranks?.[at] ?? {};
  const size = ranks ? cast : record.level ?? 0; // of two of one effect, the higher counts
  return { size, block: { ...base, ...own, effects: [...list(base.effects), ...list(own.effects)], text: [...list(base.text), ...list(own.text)] } };
}

// { loaded: the objects to load, entries: switches.active, unused: [{ active: id, reason }] }.
export function activeEffects(active, recordFor) {
  check(active, recordFor);
  const unused = [];
  const counted = new Map(); // an effect, with what was picked for it -> its entry
  for (const a of active) {
    const record = recordFor({ ...a.ref, ...(a.variant !== undefined ? { variant: a.variant } : {}) });
    const { reason, size, block } = blockOf(a, record);
    if (reason) { unused.push({ active: a.id, reason }); continue; }
    const picks = Object.fromEntries(list(block.choices).filter((c) => c.options.includes(a.picks?.[c.id])).map((c) => [c.id, a.picks[c.id]]));
    const open = list(block.choices).filter((c) => !Object.hasOwn(picks, c.id));
    const fill = (e) => ({ ...e, target: e.target.replace(/\{(\w+)\}/g, (all, id) => picks[id] ?? all) });
    const one = { id: a.id, name: record.active.grades ? a.variant : record.name, size, open, block, effects: block.effects.map(fill).filter((e) => !e.target.includes('{')) };
    const key = JSON.stringify([record.id, picks, open.length ? a.id : 0]); // not answered yet, so it may differ from another
    const had = counted.get(key);
    if (had) unused.push({ active: (had.size >= size ? one : had).id, reason: 'weaker' });
    if (!had || size > had.size) counted.set(key, one);
  }
  const order = new Map(active.map((a, i) => [a.id, i]));
  const kept = [...counted.values()].sort((a, b) => order.get(a.id) - order.get(b.id));
  return {
    loaded: kept.map(({ id, name, effects }) => ({ id: activeSource(id), name, type: 'active', effects })),
    entries: kept.map(({ id, name, open, block: { duration, once, text } }) => ({ id, name, ...(duration ? { duration } : {}), ...(open.length ? { open } : {}), ...(once ? { once } : {}), ...(text.length ? { text } : {}) })),
    unused,
  };
}

// Every published record with active rules, for a host to search: its entry_id, the grades to name, whether a rank matters, and what it asks.
export const activeRecords = () => OVERLAYS.filter((o) => o.active).map(({ entry_id, active: { grades, ranks, choices } }) => ({ entry_id, ...(grades ? { grades: Object.keys(grades) } : {}), ...(ranks ? { ranks: Object.keys(ranks).map(Number) } : {}), ...(choices ? { choices } : {}) }));
