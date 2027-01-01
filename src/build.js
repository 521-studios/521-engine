// build() and refsOf() (doc 14 §5): a character's steps, replayed into a DAG over the records they pick and grant.
// Passes are structural (slots, loads, node names) and never resolve; the graph resolves once, at the end, and every
// count, pool, filter and repeat only marks. A failed resolve drops its cause and resolves again, never the build.
import { DAG, appendSegment } from './dag.js';
import { USER_CAPS, checkUserRecord } from './user.js';

const CAP = 2000; // applications; a guess, to be set by measuring (doc 14 §9)
// A user-written record (doc 14 §7): a copy a step carries ({ json, lab }), or one the server named user:<lab id>.
// Any ref that carries its record as json is a user's copy, whatever its id or lab (521-Architect, #128).
// A composed item (fc82.23, content-ref.md) is homemade only if its base is: its own json is a cache the engine never reads.
const isUser = (record, ref) => (composed(ref) ? isUser(record, ref.base) : ref?.json !== undefined || ref?.lab !== undefined || (typeof record?.id === 'string' && record.id.startsWith('user:')));
const NAME = /^[a-z][a-z0-9_]*$/;
const isRef = (pick) => pick !== null && typeof pick === 'object' && !('value' in pick) && !('number' in pick);
// An entry, whatever its version (distinct); and a ref, which pins a version (refsOf fetches each version).
// A composed item (fc82.23): { base, modifications, json } as content-ref.md has it, each modification an item_effect, or
// the older { effect_game_id, … } Encounter Builder still writes. Its key is its base's and, in order, each effect's
// entry, version, grade and price_mode, never its json, ids, names or prices, so two copies of one sword are one fetch.
const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
// Only an object base with a list of modifications is composed; any other ref keys as before, so nothing here throws.
const composed = (ref) => isObj(ref) && isObj(ref.base) && Array.isArray(ref.modifications);
const effectKey = (m) => (!isObj(m) ? [JSON.stringify(m)] : m.kind === 'item_effect' && isObj(m.params)
  ? [m.params.entry_id ?? m.params.game_id, m.params.version ?? '', m.params.grade ?? '', m.params.price_mode ?? 'add',
    // What the crafter chose (fc82.28): keys sorted, so a fire suit and a cold suit are two fetches.
    ...(isObj(m.params.choices) ? [JSON.stringify(Object.keys(m.params.choices).sort().map((k) => [k, m.params.choices[k]]))] : [])]
  : [m.effect_entry_id ?? m.effect_game_id, '', m.grade ?? '', m.price_mode ?? 'add']);
// Why a composed ref can't apply, or undefined: malformed, or an element this engine doesn't support yet.
const composedFault = (ref) => {
  if (ref.modifications.length === 0) return 'malformed step';
  if (composed(ref.base) || Object.hasOwn(ref.base, 'modifications')) return 'not supported yet'; // a composed base
  const ok = (m) => isObj(m) && m.json === undefined && m.lab === undefined && (m.kind === 'item_effect'
    ? isObj(m.params) && [m.params.entry_id, m.params.game_id].some((x) => typeof x === 'string' && x !== '')
    : m.kind === undefined && [m.effect_entry_id, m.effect_game_id].some((x) => typeof x === 'string' && x !== ''));
  return ref.modifications.every(ok) ? undefined : 'not supported yet';
};
const entryOf = (ref) => (composed(ref) ? keyOf(ref) : ref.entry_id ?? ref.game_id ?? ref.id ?? JSON.stringify(ref));
// A grade (fc82.34: an equip's variant, "Alchemist's Fire (Moderate)") is its own fetch: the host merges that grade.
const keyOf = (ref) => (composed(ref) ? `${keyOf(ref.base)}+${JSON.stringify(ref.modifications.map(effectKey))}` : `${entryOf(ref)}@${ref.version ?? ''}`)
  + (typeof ref?.variant === 'string' ? `#${JSON.stringify(ref.variant)}` : '');
// An equip's item, with its grade on the ref when the step names one; undefined when the grade isn't a non-empty string.
const equipRef = (p) => (p?.variant === undefined ? p?.item : typeof p.variant === 'string' && p.variant !== '' && isObj(p.item) ? { ...p.item, variant: p.variant } : undefined);
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const fill = (s, key, value) => (typeof s === 'string' ? s.replaceAll(key, () => value) : s);
// A record's effects with key ({pick} or {new}) filled in target, from, args, where's strings and an entry's id (fc82.2).
const filledEntry = (x, key, value) => (x === null || typeof x !== 'object' ? x : { ...x, id: fill(x.id, key, value) });
const filled = (effects, key, value) => effects.map((e) => ({
  ...e, target: fill(e.target, key, value), ...(e.from !== undefined ? { from: fill(e.from, key, value) } : {}),
  ...(e.where !== undefined ? { where: Object.fromEntries(Object.entries(e.where).map(([k, v]) => [k, fill(v, key, value)])) } : {}),
  ...(e.args !== undefined ? { args: JSON.parse(JSON.stringify(e.args), (k, v) => fill(v, key, value)) } : {}),
  ...(e.entry !== undefined ? { entry: filledEntry(e.entry, key, value) } : {}),
}));
const own = (o, k) => (o !== null && typeof o === 'object' && Object.hasOwn(o, k) ? o[k] : undefined);
// What a choice takes: a number, a value (options, effects or a list), or else a record.
const kindOf = (c) => (c.number ? 'number' : c.options || c.effects || c.from?.list !== undefined ? 'value' : 'record');
// A record's entry on a list a choice's or grant's adds names: its own (pf2e/records.js), or, for a homemade record, one with an
// id from the record's (each character a pick's value can't hold is its code, so no two ids meet), since two people's records can share a name. An entry already on a list is its own.
const entryFor = (r) => r.entry ?? (r.sources ? r : { id: `own_${String(r.id).replace(/[^a-z0-9]/g, (c) => `_${c.charCodeAt(0).toString(16)}_`)}`, name: r.name, level: r.level, traits: r.traits ?? [] });
const SKIP = Symbol('skip'); // a filter value that can't be read: not checked
// A give's record (fc82.19 c): a ref the host fetches, or { json } written in the step itself, which isn't fetched.
const inline = (r) => r !== null && typeof r === 'object' && 'json' in r && r.lab === undefined && !composed(r);
// A record picked on a choice with `without` (fc82.66): less those effects, by target (or '<list>:<entry id>'), those choices, and the lines that say so. A Vindicator's deity doesn't train
// its divine skill.
// It's there only for the archetype, so it ends with it.
const without = (record, w) => (w === undefined ? record : { ...record, ends_with_parent: true, effects: (record.effects ?? []).filter((e) => !w.effects.some((t) => (t.endsWith('.*') ? e.target.startsWith(t.slice(0, -1)) : t === e.target || t === `${e.target}:${e.entry?.id}`))),
  choices: (record.choices ?? []).filter((c) => !w.choices.includes(c.id)), ...(record.not_encoded ? { not_encoded: record.not_encoded.filter((l) => !l.includes(w.lines)) } : {}) });
// entry_only: true on a choice (fc82.98.5): the pick only puts its record's entry on the list adds names. Knowing a bomb's formula isn't having the bomb.
// A list of targets keeps the effects on those too, and the record ends with the one whose choice it is (fc82.98.7: a deity's spells and nothing else of it).
const entryOnly = ({ nodes: _n, damage: _d, effects: _e, choices: _c, grants: _g, strikes: _s, companion: _p, not_encoded: _l, ...record }, keep) => (Array.isArray(keep) ? { ...record, ends_with_parent: true, effects: (_e ?? []).filter((e) => keep.includes(e.target)) } : record);
const givenRef = (s) => (isRef(s.params?.record) && !inline(s.params.record) ? s.params.record : undefined);
// Each mark's kind (fc82.19, 521-Architect): rule, a departure from the book a GM may approve (red until then); ask, a
// pick that needs the GM's say on access; fault, something wrong with the records or the build; info, nothing broken.
const KIND = {
  off_list: 'rule', off_book: 'rule', over_count: 'rule', over_pool: 'rule', over_max: 'rule', over_rank: 'rule', not_distinct: 'rule', repeated: 'rule', given: 'rule', homemade: 'rule', crossed_out: 'rule',
  superseded: 'info', already_has: 'info', nothing_new: 'info',
};
const RANK_MAX = 4; // legendary
const ASK = 'needs access, ask your GM';
// A note's subject: exactly one of { app }, { node } or { list, entry }, each a non-empty string, and its text.
const noteOn = (p) => {
  const on = p?.on;
  if (on === null || typeof on !== 'object' || typeof p.text !== 'string' || p.text === '') return undefined;
  const keys = Object.keys(on).sort().join();
  const ok = (k) => typeof on[k] === 'string' && on[k] !== '';
  return (keys === 'app' && ok('app')) || (keys === 'node' && ok('node')) || (keys === 'entry,list' && ok('list') && ok('entry')) ? on : undefined;
};
// A cross step's subject (fc82.20): { app } or { app, line }, line an effect as its record writes it, unfilled.
const crossOn = (p) => {
  const on = p?.on;
  if (on === null || typeof on !== 'object' || typeof on.app !== 'string' || on.app === '') return undefined;
  const keys = Object.keys(on).sort().join();
  return keys === 'app' || (keys === 'app,line' && on.line !== null && typeof on.line === 'object' && !Array.isArray(on.line)) ? on : undefined;
};
// JSON with every object's keys sorted, so two lines match whatever their key order.
const canon = (x) => JSON.stringify(x, (k, v) => (v !== null && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((n) => [n, v[n]])) : v));
const slotOf = (slot) => [slot.slice(0, slot.lastIndexOf('/')), slot.slice(slot.lastIndexOf('/') + 1)];

// Every record the build can need, for the host to fetch in one batch: the steps' picks and items, and the grants of
// the root and of every record loadRecord already has (a published record's grants ship in its overlay, doc 14 §6).
export function refsOf(root, steps, loadRecord = () => undefined) {
  const refs = new Map();
  // A user record that fails checkUserRecord is skipped: build() waits on it with the errors (521-Architect, #130).
  const visit = (record, ref) => {
    if (record === null || typeof record !== 'object') return;
    if (isUser(record, ref) && !checkUserRecord(record).ok) return;
    for (const g of [...(record.grants ?? []), ...(record.fixes ?? [])]) {
      if (refs.has(keyOf(g.ref))) continue;
      refs.set(keyOf(g.ref), g.ref);
      visit(loadRecord(g.ref), g.ref);
    }
  };
  visit(root);
  for (const s of steps) {
    const item = s.params?.item;
    const badItem = isObj(item) && Object.hasOwn(item, 'base') && (!composed(item) || composedFault(item));
    const ref = s.kind === 'equip' ? (badItem ? undefined : equipRef(s.params)) : s.kind === 'give' ? givenRef(s)
      : isRef(s.params?.pick) && !composed(s.params.pick) ? s.params.pick : undefined;
    if (ref && !refs.has(keyOf(ref))) {
      refs.set(keyOf(ref), ref);
      visit(loadRecord(ref), ref);
    }
    // A record written in a give step isn't fetched, but what it grants is.
    if (s.kind === 'give' && inline(s.params?.record)) visit(s.params.record.json, s.params.record);
  }
  return [...refs.values()];
}

// loadRecord(ref): the record, null (no such record) or undefined (not fetched yet). options: registry (compute
// modules), lists ({ skills: [...] }: the lists a filter may name; an entry is an id, or { id, name } where the id
// alone can't give the printed name: 'mi_go' is "Mi-Go" (fc82.1)).
export function build(root, steps, loadRecord, { registry, lists = {}, userCap = USER_CAPS.build, userReads = USER_CAPS.reads, userPairs = USER_CAPS.pairs, userAppends = USER_CAPS.appends } = {}) {
  const listed = (list, id) => (typeof id !== 'string' ? undefined
    : (own(lists, list) ?? []).find((e) => (typeof e === 'string' ? e : typeof e?.id === 'string' ? e.id : undefined) === id));
  const marks = [];
  const mark = (code, fields) => marks.push({ code, ...fields });
  const missing = new Map();
  const status = new Map(steps.map((s) => [s.id, s.on === false ? { status: 'off' } : { status: 'waiting', reason: 'no slot yet' }]));
  const on = steps.filter((s) => s.on !== false);

  // Level: the highest answer to root/level; the rest are superseded. Slots open on the answer alone.
  // An answer outside the level choice's min..max waits, as a value that isn't a name does. Equal answers: the
  // smallest step id counts, so stored order doesn't matter.
  const inRange = (c, n) => Number.isInteger(n) && !(c?.number?.min > n) && !(c?.number?.max < n);
  const levelChoice = root.choices?.find((c) => c.id === 'level');
  const levelSteps = on.filter((s) => s.kind === 'choice' && s.params?.slot === 'root/level' && inRange(levelChoice, s.params.pick?.number));
  const top = levelSteps.reduce((a, s) => (a && (a.params.pick.number > s.params.pick.number || (a.params.pick.number === s.params.pick.number && a.id < s.id)) ? a : s), undefined);
  const level = top?.params.pick.number ?? 1;
  for (const s of levelSteps) if (s !== top) mark('superseded', { step: s.id, slot: 'root/level', by: top.id });

  // Applications: path -> { record, level, chain (record ids up to the root, for grant loops) }.
  const apps = new Map();
  const nodes = new Set(); // every node name the build has so far, for value picks' targets
  const damages = new Set(); // every damage node, for the user appends cap (fc82.26)
  const declare = (record, path) => {
    for (const n of Object.keys(record.nodes ?? {})) nodes.add(fill(n, '{app}', path));
    for (const [n, d] of Object.entries(record.damage ?? {})) {
      damages.add(fill(n, '{app}', path));
      d.components?.forEach((_, i) => ['count', 'die', 'flat'].forEach((k) => nodes.add(`${fill(n, '{app}', path)}.${i}.${k}`)));
    }
  };
  const fetch = (ref) => {
    const record = loadRecord(ref);
    if (record === undefined) missing.set(keyOf(ref), ref);
    return record;
  };
  // from: how it came, for the character document: { how, ref, slot, via, parent, why }: how is root, picked, granted
  // or equipped; then the ref fetched, the slot or grant path, the choice or grant that brought it, the application
  // whose choice or grant it answers, and the why of the step that brought it (a grant has none: a host walks parent).
  const expansions = new Map(); // '<expansion>:<name>' -> its object
  // answers on a grant (doc 14 §2, fc82.39): { <choice id>: a value, { value, name } or { pick: '{app}/<choice id>' } },
  // the granted record's choices the grant answers itself ("Assurance with Athletics"). Each is a pick whose source is
  // the grant: it goes through tryStep as a step would, under the id <grant path>/<choice id>, but is no step.
  const promised = []; // { s, app, from? (the granting application's slot whose pick it takes) }
  const promise = (path, record, g, gpath, granted) => {
    for (const [cid, a] of Object.entries(g.answers ?? {})) {
      const slot = `${gpath}/${cid}`;
      const c = granted.choices?.find((x) => x.id === cid);
      if (!c) { mark('bad_reference', { app: gpath, slot }); continue; }
      if ((c.level ?? 0) > level) continue;
      const s = { id: slot, kind: 'choice', grant: gpath, params: { slot, pick: isObj(a) ? { value: a.value, ...(typeof a.name === 'string' ? { name: a.name } : {}) } : { value: a } } };
      if (!isObj(a) || a.pick === undefined) { promised.push({ s, app: gpath }); continue; }
      const id = /^\{app\}\/([^/]+)$/.exec(a.pick)?.[1];
      if (id === undefined) mark('bad_record', { app: gpath, message: `an answer's pick reads only {app}/<choice id>, not ${a.pick}` });
      else if (!record.choices?.some((x) => x.id === id)) mark('bad_reference', { app: gpath, slot: `${path}/${id}` });
      else promised.push({ s, app: gpath, from: `${path}/${id}` });
    }
  };
  const addApp = (path, record, at, chain = new Set(), from = {}) => {
    if (apps.size >= CAP) {
      if (!marks.some((m) => m.code === 'too_many_applications')) mark('too_many_applications', { cap: CAP, at: path });
      return false;
    }
    apps.set(path, { record, level: at, chain: new Set([...chain, record.id]), from, user: isUser(record, from.ref) });
    declare(record, path);
    // new on a record's own effect (doc 14 §2, fc82.38: a background's fixed Legal Lore): {new} is the target's segment
    // where an expansion node name has it. It runs once, shared with a pick of the same name; a target that matches none
    // of the expansion's nodes is refused (bad_record), and the effect then loads against a node that may not exist.
    for (const e of record.effects ?? []) {
      if (e?.new === undefined || typeof e.target !== 'string' || (e.level ?? 0) > level) continue;
      const x = own(root.expansions, e.new);
      const target = fill(e.target, '{app}', path);
      const name = x && Object.keys(x.nodes ?? {}).map((n) => new RegExp(`^${n.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace('{new}', '([a-z][a-z0-9_]*)')}$`).exec(target)?.[1]).find(Boolean);
      if (!name) { mark('bad_record', { app: path, message: `${target} is no node of the ${e.new} expansion` }); continue; }
      if (own(root.nodes, target)) continue;
      const key = `${e.new}:${name}`;
      if (!expansions.has(key)) {
        const nodesOf = Object.fromEntries(Object.entries(x.nodes).map(([n, d]) => [fill(n, '{new}', name), { ...d, data: { ...d.data } }]));
        expansions.set(key, { app: `root/new:${key}`, level: 0, obj: { id: root.id, nodes: nodesOf, effects: filled(x.effects ?? [], '{new}', name) }, user: apps.get(path).user });
        for (const n of Object.keys(nodesOf)) nodes.add(n);
      } else if (!apps.get(path).user) expansions.get(key).user = false;
    }
    for (const g of record.grants ?? []) {
      if ((g.level ?? 0) > level) continue;
      // under (fc82.66): given only when the record is picked on that one (a deity's Deadly Simplicity, for a Vindicator).
      if (g.under !== undefined && apps.get(from.parent)?.record.id !== g.under) continue;
      const gpath = `${path}/${g.id}`;
      const granted = fetch(g.ref);
      if (granted === null) mark('no_such_record', { app: gpath, ref: g.ref });
      if (!granted) continue;
      if (typeof granted.waits === 'string') { mark('bad_record', { app: gpath, message: granted.waits }); continue; }
      // A granted user record is checked as a picked one is; one that fails is marked and not applied.
      if (isUser(granted, g.ref)) {
        const { ok, errors } = checkUserRecord(granted);
        if (!ok) { mark('bad_record', { app: gpath, message: `not a valid user record: ${errors.join('; ')}` }); continue; }
      }
      if (apps.get(path).chain.has(granted.id)) mark('grant_loop', { app: gpath, record: granted.id });
      else if (addApp(gpath, granted, Math.max(g.level ?? 0, at), apps.get(path).chain, { how: 'granted', ref: g.ref, slot: gpath, via: typeof g.shown_while === 'string' ? { ...g, shown_while: fill(g.shown_while, '{app}', path) } : g, parent: path })) promise(path, record, g, gpath, granted);
    }
    return true;
  };
  addApp('root', root, 0, undefined, { how: 'root' });

  // A choice as its application offers it: {app} filled with that application's path, in its effects, count, pool
  // and filter (doc 14 §2).
  const offered = new Map();
  const choiceAt = (path, c) => {
    const key = `${path}/${c.id}`;
    if (!offered.has(key)) offered.set(key, JSON.stringify(c).includes('{app}') ? JSON.parse(JSON.stringify(c), (k, v) => fill(v, '{app}', path)) : c);
    return offered.get(key);
  };

  // Passes over the waiting steps, in stored order, until one applies nothing (doc 14 §5, steps 3 and 4).
  const picks = []; // applied value and number picks: { step, slot, choice, app, value, level, effects, expansion? }
  const wait = (s, reason) => status.set(s.id, { status: 'waiting', reason });
  const whyOf = (s) => (typeof s.params?.why === 'string' ? s.params.why : undefined);
  // A user record that fails checkUserRecord waits with its errors: nothing of it loads.
  const userOk = (s, record, ref) => {
    // A record the host merged for a grade it doesn't print says why (fc82.34), however it's brought.
    if (typeof record.waits === 'string') return wait(s, record.waits), false;
    if (!isUser(record, ref)) return true;
    const { ok, errors } = checkUserRecord(record);
    if (!ok) wait(s, `not a valid user record: ${errors.join('; ')}`);
    return ok;
  };
  const tryStep = (s) => {
    const capped = () => (wait(s, 'too many applications'), false);
    if (s.kind === 'equip') {
      if (s.params?.item === null || typeof s.params?.item !== 'object') return wait(s, 'malformed step'), false;
      if (s.params.replaces !== undefined || s.params.worn !== undefined) return wait(s, 'replaces and worn are not supported yet'), false;
      if (composed(s.params.item) && composedFault(s.params.item)) return wait(s, composedFault(s.params.item)), false;
      if (Object.hasOwn(s.params.item, 'base') && !composed(s.params.item)) return wait(s, 'malformed step'), false;
      const ref = equipRef(s.params);
      if (!ref) return wait(s, 'malformed step'), false;
      const record = fetch(ref);
      if (!record) return wait(s, record === null ? 'no such record' : 'not fetched'), false;
      if (!userOk(s, record, ref)) return false;
      // for (fc82.75): the application that wears it, one whose record says wears. Only a record with a companion block can be worn
      // so. Without for, one is only carried: its {for} effects don't count, and its unworn line says so.
      const wearer = s.params.for;
      if (wearer === undefined) return addApp(s.id, record.companion ? { ...record, effects: (record.effects ?? []).filter((e) => !String(e.target).includes('{for}')), ...(record.unworn ? { not_encoded: [...(record.not_encoded ?? []), record.unworn] } : {}) } : record, 1, undefined, { how: 'equipped', ref, why: whyOf(s) }) || capped();
      if (typeof wearer !== 'string' || wearer === '') return wait(s, 'malformed step'), false;
      if (!record.companion) return wait(s, 'for is not supported yet for this item'), false;
      if (apps.get(wearer)?.record.wears !== true) return wait(s, 'no such companion'), false;
      return addApp(s.id, { ...record, effects: filled(record.effects ?? [], '{for}', wearer) }, 1, undefined, { how: 'equipped', ref, for: wearer, why: whyOf(s) }) || capped();
    }
    if (s.kind === 'give') {
      // { level?, why?, record }: a record put on the character without a slot. Its application is the step id.
      const { record: r, level: at = 1 } = s.params ?? {};
      if (r === null || typeof r !== 'object' || !Number.isInteger(at) || at < 1) return wait(s, 'malformed step'), false;
      if (at > level) return wait(s, `given at level ${at}, above the character's ${level}`), false;
      let record;
      if (inline(r)) {
        const { ok, errors } = checkUserRecord(r.json);
        if (!ok) return wait(s, `not a valid user record: ${errors.join('; ')}`), false;
        record = { ...r.json, id: `user:give:${s.id}`, json: r.json };
      } else {
        record = fetch(r);
        if (!record) return wait(s, record === null ? 'no such record' : 'not fetched'), false;
        if (!userOk(s, record, r)) return false;
      }
      // A weapon, armor or shield is carried: an equip step, so it's gear and its Strikes show (521-engine, fc82.19).
      if (['weapon', 'armor', 'shield'].includes(record.type)) return wait(s, 'use equip'), false;
      return addApp(s.id, record, at, undefined, { how: 'given', ref: inline(r) ? undefined : r, why: whyOf(s) }) || capped();
    }
    // A note (fc82.19, labs.md §3): text about an application, a number or a list entry. It changes nothing; its subject is
    // checked once the build is done, and a note whose subject is gone waits like any step.
    if (s.kind === 'note') return noteOn(s.params) ? true : (wait(s, 'malformed step'), false);
    // A cross (fc82.20) changes nothing in the replay: what it crosses out is settled after the passes, from the steps.
    if (s.kind === 'cross') return crossOn(s.params) ? true : (wait(s, 'malformed step'), false);
    if (s.kind !== 'choice') return wait(s, `${s.kind} steps are not supported yet`), false;
    const { slot, pick } = s.params ?? {};
    if (typeof slot !== 'string' || !slot.includes('/') || pick === null || typeof pick !== 'object') return wait(s, 'malformed step'), false;
    const [path, id] = slotOf(slot);
    const app = apps.get(path);
    const found = app?.record.choices?.find((c) => c.id === id);
    if (!found || (found.level ?? 0) > level) return wait(s, 'no slot yet'), false;
    const choice = choiceAt(path, found);
    const kind = 'number' in pick ? 'number' : 'value' in pick ? 'value' : 'record';
    if (kind !== kindOf(choice)) return wait(s, `this slot takes a ${kindOf(choice)} pick`), false;
    const at = Math.max(choice.level ?? 0, app.level);
    if ('number' in pick) {
      if (typeof choice.node !== 'string') return wait(s, 'no node to set'), false;
      if (!inRange(choice, pick.number)) return wait(s, `not a whole number from ${choice.number.min} to ${choice.number.max}`), false;
      if (!nodes.has(choice.node)) return wait(s, `no node ${choice.node}`), false;
      picks.push({ step: s, slot, choice, app: path, value: pick.number, level: at, effects: [{ target: choice.node, op: 'set', value: pick.number }] });
      return true;
    }
    if (!('value' in pick)) {
      if (composed(pick)) return wait(s, 'a composed item goes in an equip step'), false;
      let ref = pick;
      let record = fetch(ref);
      // default_variant: 'highest' (fc82.98.5): a pick that names no variant takes the highest grade the level allows, a fetch of its own.
      const grade = record && choice.default_variant === 'highest' && pick.variant === undefined ? (record.grades ?? []).filter((g) => g.level <= level).at(-1) : undefined;
      if (grade) record = fetch(ref = { ...pick, variant: grade.name });
      if (!record) return wait(s, record === null ? 'no such record' : 'not fetched'), false;
      if (!userOk(s, record, pick)) return false;
      return addApp(s.id, choice.entry_only ? entryOnly(record, choice.entry_only) : without(record, choice.without), at, undefined, { how: 'picked', ref, slot, via: choice, parent: path, why: whyOf(s) }) || capped();
    }
    if (typeof pick.value !== 'string' || !NAME.test(pick.value)) return wait(s, 'not a valid name'), false;
    // An entry a pick adds takes the list's printed name, or its option's, if it has one (fc82.1).
    // An option may carry its own effects, after the choice's (fc82.39): Canny Acumen's saves and Perception.
    const chosen = choice.options?.find((o) => o?.id === pick.value);
    const named = (choice.from?.list !== undefined ? listed(choice.from.list, pick.value)?.name : undefined) ?? chosen?.name;
    const asWritten = [...(choice.effects ?? []), ...(chosen?.effects ?? [])];
    const effects = filled(asWritten, '{pick}', pick.value).map((e) => (typeof named === 'string' && e.op !== 'remove' && e.entry?.id === pick.value && e.entry.name === undefined
      ? { ...e, entry: { ...e.entry, name: named } } : e));
    // A target, or a from, that doesn't exist waits: a record that adds it may still arrive. Under new, the root's
    // expansion makes the target, once, unless the root itself declares it: so whether it runs depends on the root
    // alone, never on which other record has applied (a record declaring the node shares it, §1). A wildcard the record
    // wrote may reach nothing yet (every weapon's Strike, fc82.39); one in a pick's value is no wildcard.
    const x = choice.new === undefined ? undefined : own(root.expansions, choice.new);
    let expansion;
    for (const [i, e] of effects.entries()) {
      if (e.from !== undefined && !nodes.has(e.from)) return wait(s, `no node ${e.from}`), false;
      const made = x && !own(root.nodes, e.target) && Object.keys(x.nodes ?? {}).some((n) => fill(n, '{new}', pick.value) === e.target);
      if (made) expansion = `${choice.new}:${pick.value}`;
      else if (!nodes.has(e.target) && !(asWritten[i].target?.includes('*') && !pick.value.includes('*'))) return wait(s, `no node ${e.target}`), false;
    }
    if (expansion && !expansions.has(expansion)) {
      const nodesOf = Object.fromEntries(Object.entries(x.nodes).map(([n, d]) => [fill(n, '{new}', pick.value), { ...d, data: { ...d.data } }]));
      expansions.set(expansion, { app: `root/new:${expansion}`, level: 0, obj: { id: root.id, nodes: nodesOf, effects: filled(x.effects ?? [], '{new}', pick.value) }, user: app.user });
      for (const n of Object.keys(nodesOf)) nodes.add(n);
    }
    // An expansion counts toward the user caps only if every pick that makes it is a user record's: a published pick
    // of the same Lore clears the flag, whichever came first (521-Architect, #129).
    if (expansion && !app.user) expansions.get(expansion).user = false;
    // data.label: the name of the pick with the smallest step id, one that carries a name first (an increase on a Lore
    // may give only its id), so stored order doesn't matter.
    const ex = expansion && expansions.get(expansion);
    const by = `${typeof pick.name === 'string' && pick.name !== '' ? 0 : 1}${s.id}`;
    if (ex && !(ex.by < by)) {
      ex.by = by;
      for (const d of Object.values(ex.obj.nodes)) d.data.label = pick.name || pick.value;
    }
    picks.push({ step: s, slot, choice, app: path, value: pick.value, level: at, effects, ...(typeof named === 'string' ? { name: named } : {}) });
    return true;
  };
  // fixes (fc82.66, class archetypes): { id, slot, ref } on a record picked on another: that one's choice at slot (its path from there,
  // 'hunters-edge/edge') takes ref, unless a person answers it. Their own answer stays, and is marked if it's another record.
  // One given without a slot is on the application with the choice it would answer (the class).
  const homeOf = (path) => {
    const { record, from } = apps.get(path);
    return from.parent ?? (record.drops || record.fixes ? [...apps].filter(([, a]) => a.record.choices?.some((c) => c.from?.type === record.type)).map(([p]) => p).sort()[0] : undefined);
  };
  const settled = new Map(); // slot -> { app, by, ref }
  const fix = () => [...apps].flatMap(([by, { record }]) => (record.fixes && homeOf(by) !== undefined ? record.fixes.map((f) => ({ by, f, slot: `${homeOf(by)}/${f.slot}` })) : [])).filter(({ by, f, slot }) => {
    if (settled.has(slot)) return false;
    const [path, id] = slotOf(slot);
    const c = apps.get(path)?.record.choices?.find((x) => x.id === id);
    if (!c || (c.level ?? 0) > level) return false;
    const answered = on.some((s) => s.kind === 'choice' && s.params?.slot === slot);
    const record = answered ? undefined : fetch(f.ref);
    if (record === null) mark('no_such_record', { app: `${by}/${f.id}`, ref: f.ref });
    if (!answered && record === undefined) return false;
    settled.set(slot, { by, ref: f.ref, ...(record ? { app: `${by}/${f.id}` } : {}) });
    return record ? addApp(`${by}/${f.id}`, record, Math.max(c.level ?? 0, apps.get(path).level), undefined, { how: 'granted', ref: f.ref, slot, via: choiceAt(path, c), parent: path, fixed: by }) : false;
  }).length > 0;
  const superseded = (s) => s.kind === 'choice' && s.params?.slot === 'root/level' && levelSteps.includes(s) && s !== top;
  let waiting = on.filter((s) => !superseded(s));
  for (const s of on) if (!waiting.includes(s)) status.set(s.id, { status: 'applied' });
  // Once nothing more applies, the grants' answers: one that takes a pick takes the smallest step id's, the one that
  // counts. What an answer makes (a Lore) may let a step apply, so the passes go on until neither moves.
  const pass = () => {
    for (let progress = true, any = false; ; progress = false) {
      waiting = waiting.filter((s) => {
        if (!tryStep(s)) return true;
        status.set(s.id, { status: 'applied' });
        progress = any = true;
        return false;
      });
      if (!progress) return any;
    }
  };
  const kept = []; // the answers applied, as steps
  // A grant's answer has its place before anyone's pick, so it's the person's that is extra.
  const grantFirst = (a, b) => (b.grant !== undefined) - (a.grant !== undefined) || cmp(a.id, b.id);
  // The fixed answers first: what they make may let a smaller step id apply before an answer reads that slot.
  const answer = () => answerAll(promised.filter((p) => p.from === undefined)) || answerAll(promised.filter((p) => p.from !== undefined));
  const answerAll = (some) => some.filter((p) => !kept.includes(p.s)).filter(({ s, from }) => {
    if (from !== undefined) {
      const source = [...on, ...kept].filter((x) => x.kind === 'choice' && x.params?.slot === from && status.get(x.id).status === 'applied').sort(grantFirst)[0];
      if (!source) return false;
      const { value, name } = source.params.pick;
      s.params.pick = { value, ...(name !== undefined ? { name } : {}) };
    }
    if (!tryStep(s)) return false;
    status.set(s.id, { status: 'applied' });
    kept.push(s);
    return true;
  }).length > 0;
  do pass(); while (answer() || fix());
  // An answer that could never apply (a value no node takes) is the record's fault; one whose pick isn't made yet waits.
  const pending = new Map(); // slot -> answers still to come from the granting slot
  for (const { s, app, from } of promised) {
    if (kept.includes(s)) continue;
    if (from !== undefined && s.params.pick.value === undefined) pending.set(s.params.slot, 1);
    else mark('bad_reference', { app, slot: s.params.slot, reason: status.get(s.id).reason });
  }

  // repeated: every copy of a record past what its `repeatable` allows, in load order (level, then path): true is
  // any number, a number that many copies (fc82.39: "up to three times"), anything else one.
  // same_as (fc82.63): two records that are one thing to a person, a feat's older and newer version, count as one.
  const sameAs = (record) => record.same_as ?? record.id;
  // A record a grant gives with shown_while waits for the graph: hidden, the grant is no copy (fc82.54: a Warpriest's Deadly
  // Simplicity, when the favored weapon is martial).
  const shy = new Set([...apps.values()].filter((a) => typeof a.from.via?.shown_while === 'string').map((a) => sameAs(a.record)));
  // Equipped items aren't counted: owning two daggers isn't a rules problem.
  // Nor are prepared spells, since one can fill two slots, or spells learned at a rank: Fear at 1st and at 3rd are two, and adds (below) marks the same one twice.
  const equipped = new Set(on.filter((s) => s.kind === 'equip').map((s) => s.id));
  const markCopies = (counts) => {
    const copies = new Map();
    for (const [path, a] of [...apps].filter(([p, a]) => counts(a) && !crossed.get(p)?.whole && !ended(p) && !dropped(p)).sort(([p, a], [q, b]) => a.level - b.level || cmp(p, q))) {
      if (!equipped.has(path) && a.from.via?.adds?.rank === undefined && !a.from.via?.prepares) copies.set(sameAs(a.record), [...(copies.get(sameAs(a.record)) ?? []), path]);
    }
    for (const [first, ...rest] of copies.values()) {
      // Of two versions, the one that allows more counts, whichever was taken first.
      const allow = [first, ...rest].map((p) => apps.get(p).record.repeatable);
      const r = allow.includes(true) || Math.max(1, ...allow.filter(Number.isInteger));
      for (const path of rest.slice(r === true ? Infinity : r - 1)) mark('repeated', { app: path, record: apps.get(path).record.id, first });
    }
  };

  // Crossed out (fc82.20, labs.md §5): an application that was granted, picked or given, whole or one line of its record.
  // The application stays, with its choices, answers and grants; only its own effects stop counting, before the user
  // caps are counted. Lines on its own {app} nodes stay when it's crossed out whole, so a crossed-out claw's Strike
  // doesn't print +0. Of two steps on one subject the smallest step id counts; the other is superseded.
  const crossed = new Map(); // app -> { whole?, lines: Set of effect indices }
  const crossings = []; // { step, app, line?, effects? }, by step id
  const subjects = new Map();
  const pickSteps = new Set(picks.map((p) => p.step.id));
  for (const s of on.filter((x) => x.kind === 'cross' && status.get(x.id)?.status === 'applied').sort((a, b) => cmp(a.id, b.id))) {
    const { app, line } = s.params.on;
    const a = apps.get(app);
    const why = app === 'root' || app.startsWith('root/new:') ? "the rules' own arithmetic can't be crossed out"
      : kept.some((s) => s.id === app) ? 'an answer a grant gives: cross out the feat' : pickSteps.has(app) ? 'a value pick: change the pick' : a?.from.how === 'equipped' ? 'turn off its equip step'
        : a === undefined || a.from.how === 'root' ? 'nothing to cross out' : undefined;
    if (why) { wait(s, why); continue; }
    const effects = line === undefined ? undefined : (a.record.effects ?? []).flatMap((e, i) => (canon(e) === canon(line) ? [i] : []));
    if (effects?.length === 0) { wait(s, 'nothing to cross out'); continue; }
    const key = `${app}\u0000${line === undefined ? '' : canon(line)}`;
    if (subjects.has(key)) { mark('superseded', { step: s.id, on: { ...s.params.on }, by: subjects.get(key) }); continue; }
    subjects.set(key, s.id);
    const c = crossed.get(app) ?? { lines: new Set() };
    if (effects) effects.forEach((i) => c.lines.add(i));
    else c.whole = true;
    crossed.set(app, c);
    crossings.push({ step: s.id, app, ...(line !== undefined ? { line, effects } : {}) });
    mark('crossed_out', { step: s.id, app, ...(effects ? { effects } : {}) });
  }
  // ends_with_parent (fc82.76, fc82.80): a record that ends when what gave it is crossed out whole, or has itself ended: a companion with
  // the feat it's all of, its type with the companion.
  // What a class archetype fixes ends with the archetype (fc82.66).
  const ended = (app) => {
    const a = apps.get(app);
    // What was given or picked on one that ends so goes with it, as a value picked there does.
    const by = a?.from.fixed ?? (a?.record.ends_with_parent === true || (['granted', 'picked'].includes(a?.from.how) && apps.get(a.from.parent)?.record.ends_with_parent === true) ? a.from.parent : undefined);
    if (by !== undefined) return crossed.get(by)?.whole === true || ended(by) || dropped(by);
    // What an ended record gave, and what was picked on it, ends with it (a fixed dedication's Toughness). A person's cross-out of a record
    // leaves what it gave, unless it's ends_with_parent.
    return ['granted', 'picked'].includes(a?.from.how) && ended(a.from.parent);
  };
  // One of those crossed out itself is all of one thing too: nothing it asks for is open, and what's picked on it doesn't count (fc82.96).
  const shut = (app) => crossed.get(app)?.whole === true && apps.get(app).record.ends_with_parent === true;
  // drops (fc82.66): the parts of what a record is picked on that it replaces: { grant } by the grant's id, or { effects } by their targets (a grant's, with both),
  // with the part's name. A dropped grant, and what it grants, has no effects and no slots. It's a rule, not a cross-out, so nothing is
  // marked. One that names nothing there does nothing (a Vindicator on another class, which is marked for that): a test checks each against its own class.
  const droppedOf = new Map(); // app -> true, or the Set of its dropped effects
  const replaced = []; // { by, app, name, effects? }
  // { choice: '<id>' }, on the record or with grant on that grant: the slot isn't open. An answer someone gives it stays and is marked, but
  // with gives: true it has no effects, since the archetype gives every option (Acrobatics and Athletics).
  const closed = new Map(); // slot -> { reason, gives? }
  // { at: '<slot>' }, as fixes write it: those of the record picked there (a patron's lesson), and of one given without a slot that
  // the choice there is for.
  const pickedAt = (slot) => {
    const [path, id] = slotOf(slot);
    const from = apps.get(path)?.record.choices?.find((c) => c.id === id)?.from;
    const fits = (record) => typeof from?.type === 'string' && ['type', 'class', 'kind'].every((k) => from[k] === undefined || from[k] === record[k]);
    return [...apps].filter(([, a]) => a.from.slot === slot || (a.from.how === 'given' && fits(a.record))).map(([p]) => p).sort(cmp);
  };
  const dropped = (app) => droppedOf.get(app) === true || (apps.get(app)?.from.how === 'granted' && apps.get(app).from.fixed === undefined && dropped(apps.get(app).from.parent));
  for (const [by, { record }] of [...apps].sort(([p], [q]) => cmp(p, q))) {
    const home = record.drops ? homeOf(by) : undefined;
    if (home === undefined || crossed.get(by)?.whole || crossed.get(home)?.whole || ended(by)) continue;
    for (const [d, app] of record.drops.flatMap((x) => (x.at !== undefined ? pickedAt(`${home}/${x.at}`) : [x.grant !== undefined ? `${home}/${x.grant}` : home]).map((app) => [x, app]))) {
      if (!apps.has(app)) continue;
      if (d.choice !== undefined) {
        if (!apps.get(app).record.choices?.some((c) => c.id === d.choice)) continue;
        closed.set(`${app}/${d.choice}`, { reason: `${record.name} replaces ${d.name}`, gives: d.gives === true });
        replaced.push({ by, app, name: d.name });
        continue;
      }
      if (d.effects === undefined) { droppedOf.set(app, true); replaced.push({ by, app, name: d.name }); continue; }
      const effects = (apps.get(app).record.effects ?? []).flatMap((e, i) => (d.effects.includes(e.target) ? [i] : []));
      if (!effects.length) continue;
      if (droppedOf.get(app) !== true) droppedOf.set(app, new Set([...(droppedOf.get(app) ?? []), ...effects]));
      replaced.push({ by, app, name: d.name, effects });
    }
  }
  // instead: '<choice id>' on a grant (fc82.66: "You gain the Toughness general feat. If you already have this feat, you gain another"): with
  // the same record there already, no later, the grant isn't given. Otherwise that choice of the granting record isn't open.
  for (const [path, { record, level: at, from }] of [...apps].filter(([, a]) => a.from.how === 'granted' && a.from.via?.instead !== undefined).sort(([p], [q]) => cmp(p, q))) {
    if (ended(path) || dropped(path)) continue;
    const slot = `${from.parent}/${from.via.instead}`;
    const had = [...apps].some(([p, a]) => p !== path && a.from.slot !== slot && sameAs(a.record) === sameAs(record) && a.level <= at && !crossed.get(p)?.whole && !ended(p) && !dropped(p));
    if (had) droppedOf.set(path, true);
    else closed.set(slot, { reason: `only if you already have ${record.name}` });
  }
  // once: true on a grant (fc82.95: "If you were already trained in Warfare Lore, you become trained in a Lore skill of your choice"): not
  // given when the same record, with the same answers, came at an earlier level. One crossed out still counts, since its answers do.
  for (const [path, { record, level: at, from }] of [...apps].filter(([, a]) => a.from.how === 'granted' && a.from.via?.once === true)) {
    const same = ([p, a]) => p !== path && sameAs(a.record) === sameAs(record) && a.level < at && !ended(p) && !dropped(p)
      && Object.entries(from.via.answers ?? {}).every(([cid, x]) => picks.some((k) => k.app === p && k.choice.id === cid && k.value === (isObj(x) ? x.value : x)));
    if (!ended(path) && !dropped(path) && [...apps].some(same)) droppedOf.set(path, true);
  }
  markCopies((a) => !shy.has(sameAs(a.record))); // here, since a grant an archetype drops is no copy
  const crossedOut = (app, record) => {
    const gone = droppedOf.get(app);
    const c = ended(app) || dropped(app) ? { whole: true, lines: new Set() } : gone ? { ...crossed.get(app), lines: new Set([...gone, ...(crossed.get(app)?.lines ?? [])]) } : crossed.get(app);
    if (!c) return undefined;
    return new Set((record.effects ?? []).flatMap((e, i) => (c.lines.has(i) || (c.whole && !(typeof e?.target === 'string' && e.target.includes('{app}'))) ? [i] : [])));
  };

  // An effect with taken_by: N counts only if its application or pick came by level N (fc82.39: training from before the
  // class, on a feat that can also be taken later).
  const inForce = (e, at) => (e.level ?? 0) <= level && (e.taken_by === undefined || at <= e.taken_by);
  // Load in a fixed order: by level, then by application path (doc 14 §5, step 5). A global node a second
  // application declares is shared; a different base or data marks node_conflict.
  // unless: '<choice id>' (fc82.42): the effect stops counting once a pick of that choice of its record's applies, unless that's
  // crossed out whole. A muse's spell, swapped for another.
  const swapped = new Set([...apps].flatMap(([p, { from }]) => (from.parent !== undefined && from.via?.id !== undefined && !crossed.get(p)?.whole ? [`${from.parent}/${from.via.id}`] : [])));
  // if_listed: { list, id, category } (fc82.54): the effect counts only if the host's list has that id with one of those
  // categories (a deity's favored weapon that is simple). A list the host didn't give, or one without the id, is a line.
  const unlisted = new Map(); // app -> its lines
  const listedAs = (app, c) => {
    const entry = listed(c.list, c.id);
    if (typeof entry?.category === 'string') return c.category.includes(entry.category.toLowerCase());
    unlisted.set(app, [...new Set([...(unlisted.get(app) ?? []), `The host's ${c.list} list has no category for ${c.id}, so what depends on it isn't on the sheet`])]);
    return false;
  };
  // if_on: ['<record id>', …] (fc82.66): the effect counts only with all of those records on the character, not crossed out; if_off, with none.
  const onSheet = new Set([...apps].filter(([p]) => !crossed.get(p)?.whole && !ended(p) && !dropped(p)).map(([, a]) => a.record.id));
  const waits = (e) => (e?.if_on !== undefined && !e.if_on.every((x) => onSheet.has(x))) || (e?.if_off !== undefined && e.if_off.some((x) => onSheet.has(x)));
  const outOf = (app, record) => {
    const gone = (record.effects ?? []).flatMap((e, i) => ((e?.unless !== undefined && swapped.has(`${app}/${e.unless}`)) || (e?.if_listed !== undefined && !listedAs(app, e.if_listed)) || waits(e) ? [i] : []));
    return gone.length ? new Set([...gone, ...(crossedOut(app, record) ?? [])]) : crossedOut(app, record);
  };
  // adds (fc82.42): a choice or grant that puts its record on a list, a spell in a spellbook; { list, rank } for one learned at a
  // rank (a repertoire's), or its 'own', which its id then has. A copy of one already there, another printing included (its entry has the
  // same id), or of one a record's own effect gives, is marked repeated and adds nothing: the first one's entry stays.
  const added = new Map(); // app -> its record with that entry
  const has = new Map(); // list and entry id -> the first app that adds it
  const adding = [...apps].filter(([p, a]) => a.from.via?.adds !== undefined && !crossed.get(p)?.whole && !ended(p) && !dropped(p))
    .sort(([p, a], [q, b]) => (a.from.via.daily === true) - (b.from.via.daily === true) || a.level - b.level || cmp(p, q)); // a day's pick after the lasting ones
  const addsTo = ({ adds }) => (adds === Object(adds) ? adds : { list: adds });
  const onto = new Set(adding.map(([, a]) => addsTo(a.from.via).list));
  if (onto.size) for (const [path, { record, level: at }] of [...apps].sort(([p], [q]) => cmp(p, q))) {
    const out = outOf(path, record);
    (record.effects ?? []).forEach((e, i) => {
      const key = `${e?.target}\u0000${e?.entry?.id}`;
      if (e?.op === 'add' && onto.has(e.target) && e.entry && inForce(e, at) && !out?.has(i) && !has.has(key)) has.set(key, path);
    });
  }
  for (const [path, { record, from }] of adding) {
    const { list, rank: at, unranked, entry: more } = addsTo(from.via);
    // entry: fields the choice puts on it (fc82.64: a warden spell's class and block); {id} in its id is the record's own.
    const e = { ...entryFor(record), ...more, ...(typeof more?.id === 'string' ? { id: fill(more.id, '{id}', entryFor(record).id) } : {}) };
    // 'own': the spell's own rank; one with the trait unranked names (a cantrip) keeps its plain id.
    const rank = at !== 'own' ? at : [e.traits].flat().includes(unranked) ? undefined : e.level;
    const entry = { ...e, ...(rank === undefined ? {} : { id: `${e.id}_${rank}`, level: rank, own_level: e.level }), ref: from.ref };
    const key = `${list}\u0000${entry.id}`;
    if (!has.has(key)) {
      has.set(key, path);
      added.set(path, { ...record, effects: [...(record.effects ?? []), { target: list, op: 'add', entry }] });
    } else if (!marks.some((m) => m.code === 'repeated' && m.app === path)) mark('repeated', { app: path, record: record.id, first: has.get(key) });
  }
  // Nobody can change a grant's answer, so it goes when what it answers is crossed out whole; a person's pick stays (fc82.39),
  // unless what it answers ends with its parent: that's all of one thing (fc82.60, a familiar's aquatic form). What has ended has no answers.
  const pickGone = (p) => (p.step.grant !== undefined && crossed.get(p.app)?.whole) || dropped(p.app) || ended(p.app) || closed.get(p.slot)?.gives || shut(p.app);
  const unsorted = [
    ...[...apps].map(([path, { record, level: at, user }]) => ({ app: path, level: at, obj: added.get(path) ?? record, user, crossed: outOf(path, record) })),
    ...expansions.values(),
    ...picks.map((p) => ({ app: p.step.id, level: p.level, obj: { id: apps.get(p.app).record.id, effects: p.effects }, user: apps.get(p.app).user,
      ...(pickGone(p) || p.effects.some(waits) ? { crossed: new Set(p.effects.flatMap((e, i) => (pickGone(p) || waits(e) ? [i] : []))) } : {}) })),
  ];
  // User effects across the build (doc 14 §7), under four caps: effects; effects that read (a from), whose chains and
  // cycles cost the most; effect-node pairs once wildcards are matched, counted without building them (521-Architect);
  // and appended damage components, one per damage node an append reaches (fc82.26).
  // Counted in application path order, so by step id whatever the stored order. From the record that would pass a cap
  // on, each loads none of its effects and is marked: the newest go.
  const caps = { effects: userCap, reads: userReads, pairs: userPairs, appends: userAppends };
  const used = { effects: 0, reads: 0, pairs: 0, appends: 0 };
  // The names a wildcard target reaches, worked out once per target; each name is split once, kept by its length.
  const matcher = (names) => {
    let bySize;
    const matched = new Map();
    return (t) => {
      if (!matched.has(t)) {
        if (!bySize) {
          bySize = new Map();
          for (const name of names) {
            const have = name.split('.');
            bySize.has(have.length) ? bySize.get(have.length).push([name, have]) : bySize.set(have.length, [[name, have]]);
          }
        }
        const want = t.split('.');
        matched.set(t, (bySize.get(want.length) ?? []).filter(([, have]) => want.every((w, k) => (w === '*' ? have[k] !== '' : w === have[k]))).map(([name]) => name));
      }
      return matched.get(t);
    };
  };
  const wild = (t) => typeof t === 'string' && t.includes('*');
  const damagesOf = matcher(damages);
  const reachDamage = (t) => (wild(t) ? damagesOf(t).length : 1);
  // Lines can target the count, die and flat an append makes (<damage>.<record id>@<app>.count), so a wildcard that
  // reaches them counts them as pairs, from published appends and user ones alike (521-Architect on #133: 100 user
  // appends and wildcard lines on them stayed under every cap and ran Node out of memory).
  const pairNames = new Set(nodes);
  // The numbers a crossed-out append would have made: a line on one is left without its number on purpose, so it isn't
  // marked bad_reference (521-Architect, fc82.20).
  const orphans = new Set();
  const live = (o) => (o.obj.effects ?? []).filter((_, i) => !o.crossed?.has(i));
  for (const o of unsorted) {
    (o.obj.effects ?? []).forEach((e, i) => {
      if (e?.op !== 'append') return;
      const t = fill(e.target, '{app}', o.app);
      const to = o.crossed?.has(i) ? orphans : pairNames;
      for (const d of wild(t) ? damagesOf(t) : damages.has(t) ? [t] : []) for (const k of ['count', 'die', 'flat']) to.add(`${d}.${appendSegment(`${o.obj.id}@${o.app}`, e.id)}.${k}`);
    });
  }
  const pairsOf = matcher(pairNames);
  const reach = (t) => (wild(t) ? pairsOf(t).length : 1);
  let over = false;
  for (const o of unsorted.filter((x) => x.user).sort((a, b) => cmp(a.app, b.app))) {
    const effects = live(o);
    const cost = { effects: effects.length, reads: effects.filter((e) => e.from !== undefined).length, pairs: effects.reduce((n, e) => n + reach(fill(e.target, '{app}', o.app)), 0),
      appends: effects.reduce((n, e) => n + (e.op === 'append' ? reachDamage(fill(e.target, '{app}', o.app)) : 0), 0) };
    const limit = over ? used.limit : Object.keys(caps).find((k) => used[k] + cost[k] > caps[k]);
    if (limit) {
      over = true;
      used.limit = limit;
      mark('too_many_user_effects', { app: o.app, limit, cap: caps[limit] });
      o.obj = { ...o.obj, effects: [] };
    } else for (const k of Object.keys(caps)) used[k] += cost[k];
  }
  // User records load after every published one, so a node both declare is always the published record's (a user
  // record can't take over a published node's base or data, only add effects to it).
  const objects = unsorted.sort((a, b) => (a.user === true) - (b.user === true) || a.level - b.level || cmp(a.app, b.app))
    .map(({ app, level: at, obj, user, crossed: out }) => {
      // Effects above the character's level don't count yet, nor crossed-out ones, nor one its record came too late for
      // (taken_by); index keeps each one's place in its
      // record (§5).
      const index = (obj.effects ?? []).flatMap((e, i) => (inForce(e, at) && !out?.has(i) ? [i] : []));
      return { app, level: at, obj: { ...obj, effects: index.map((i) => obj.effects[i]) }, index, user };
    });
  const owner = new Map(objects.map((o) => [`${o.obj.id}@${o.app}`, o]));

  const load = () => {
    const graph = new DAG();
    const declared = new Map(); // node -> { app, json }
    for (const o of objects) {
      const claims = []; // nodes this object declares first: claimed only if it loads, so a bad record takes none
      // A number node, or a damage node, without {app}: shared with the first to declare it; marked if it differs.
      const share = (list, kind, sameness) => Object.fromEntries(Object.entries(list ?? {}).filter(([n, d]) => {
        if (n.includes('{app}')) return true;
        const json = JSON.stringify(sameness(d));
        const first = declared.get(`${kind}:${n}`);
        if (!first) return claims.push([`${kind}:${n}`, { app: o.app, json }]), true;
        if (first.json !== json && !o.conflicts) mark('node_conflict', { app: o.app, node: n, with: first.app });
        return false;
      }));
      const nodesOf = share(o.obj.nodes, 'node', (d) => [d.base ?? 0, d.data ?? null, d.list ?? false]);
      const damageOf = share(o.obj.damage, 'damage', (d) => d.components ?? null);
      o.conflicts = true; // marked once, on the first load
      try {
        // damage stays undefined when the record has none: load() then skips its copy-everything rollback.
        graph.load({ ...o.obj, nodes: nodesOf, damage: o.obj.damage && damageOf }, registry, { app: o.app, level: o.level });
        for (const [n, c] of claims) declared.set(n, c);
      } catch (err) {
        if (!o.bad) mark('bad_record', { app: o.app, message: err.message });
        o.bad = true;
      }
    }
    return graph;
  };

  // Resolve every node in name order. A cycle or a missing read drops the effects that caused it, and the scan goes
  // on from that node. One round collects every failure whose effects no earlier failure in the round named; those
  // are dropped together. Dropping an effect never makes a new failure, so the nodes already passed stay good, and
  // each round drops at least one effect, so this ends. The graph is built once: a dropped effect is removed in place.
  const graph = load();
  // A user effect whose target names nothing in the build is marked and does nothing; the rest of its record applies.
  // (A published record's is the overlay's mistake, caught by its own tests.)
  const numbers = new Set(graph.names());
  const unread = [];
  const known = new Set([...numbers, ...graph.lists(), ...graph.damages()]);
  for (const o of objects) {
    if (!o.user || o.bad) continue;
    o.obj.effects.forEach((e, i) => {
      const t = fill(e.target, '{app}', o.app);
      if (typeof t === 'string' && !t.includes('*') && !known.has(t) && !orphans.has(t)) mark('bad_reference', { app: o.app, effect: o.index[i], node: t });
      // A from that names no number node is dropped here, all at once, not one resolve at a time (fc82.19).
      const f = fill(e.from, '{app}', o.app);
      if (typeof f === 'string' && !numbers.has(f)) {
        unread.push([`${o.obj.id}@${o.app}`, i]);
        if (!orphans.has(f)) mark('bad_reference', { app: o.app, effect: o.index[i], node: f });
      }
    });
  }
  graph.removeEffects(unread);
  // Cycles (fc82.19): one mark per application, with the first path found as an example.
  const cycles = new Map(); // app -> { path, effects }
  const cycled = (o, effect, path) => {
    if (!cycles.has(o.app)) cycles.set(o.app, { path, effects: new Set() });
    cycles.get(o.app).effects.add(o.index[effect]);
  };
  const names = [...graph.names(), ...graph.lists()].sort(); // a list's instead reads another list (fc82.2)
  for (let from = 0; from < names.length;) {
    const failures = [];
    const taken = new Set();
    let first = names.length;
    // A node on a cycle found this round finds the same cycle again: skip it. The next round starts at first, before
    // every skipped node, so each is resolved again then (521-Architect: a 50-node loop was found 50 times).
    const looped = new Set();
    for (let i = from; i < names.length; i++) {
      if (looped.has(names[i])) continue;
      try {
        graph.resolve(names[i]);
      } catch (e) {
        if (e.code !== 'cycle' && e.code !== 'missing_node') throw e;
        if (e.code === 'cycle') e.path.forEach((n) => looped.add(n));
        const culprits = e.code === 'cycle' ? e.sources : [e.by];
        const keys = culprits.map((c) => `${c.source}#${c.effect}`);
        if (keys.some((k) => taken.has(k))) continue;
        keys.forEach((k) => taken.add(k));
        failures.push([e, culprits]);
        first = Math.min(first, i);
      }
    }
    const drop = [];
    for (const [e, culprits] of failures) {
      // A cycle with a user effect in it drops the user effects on it, and every other user effect that reads from a
      // node on its path into another: so a homemade "Strength from AC" never takes the real Dexterity out of AC, and
      // 2,000 user cycles through one node go in one round, not one a round (521-Architect). Published records have no
      // cycles among themselves; one that does drops the effects the cycle names.
      let dropped = false;
      if (e.code === 'cycle' && culprits.some((c) => owner.get(c.source)?.user)) {
        const on = new Set(e.path);
        for (const n of on) {
          for (const m of graph.effectsOn(n)) {
            const o = owner.get(m.source);
            if (!o?.user || m.from === undefined || !on.has(m.from)) continue;
            drop.push([m.source, m.effect]);
            cycled(o, m.effect, e.path);
            dropped = true;
          }
        }
        // Each user effect named in the cycle is one of those, so this always drops; the check keeps the loop finite
        // should that ever not hold.
        if (dropped) continue;
      }
      for (const { source, effect } of culprits) {
        const o = owner.get(source);
        drop.push([source, effect]);
        if (e.code === 'cycle') cycled(o, effect, e.path);
        else if (!orphans.has(e.node)) mark('bad_reference', { app: o.app, effect: o.index[effect], node: e.node });
      }
    }
    graph.removeEffects(drop);
    from = first;
  }
  // Every node resolves now, so whether a grant is hidden can be read (a homemade cycle on unarmed.fist would throw before).
  const hidden = ({ from: { via } }) => typeof via?.shown_while === 'string' && !(numbers.has(via.shown_while) && graph.resolve(via.shown_while) > 0);
  markCopies((a) => shy.has(sameAs(a.record)) && !hidden(a));
  for (const [app, { path, effects }] of [...cycles].sort(([a], [b]) => cmp(a, b))) mark('cycle', { app, effects: [...effects].sort((a, b) => a - b), path });
  const values = graph.resolveAll();

  // The end check (doc 14 §5, step 6): counts, pools, filters, distinct. A count, pool or filter that reads a node
  // the build doesn't have marks its choice bad_reference and isn't checked.
  const applied = (s) => status.get(s.id).status === 'applied';
  const answers = new Map(); // slot -> applied steps, in stored order
  for (const s of [...on, ...kept]) if (s.kind === 'choice' && applied(s) && s.params.slot !== 'root/level') answers.set(s.params.slot, [...(answers.get(s.params.slot) ?? []), s]);
  const reported = new Set();
  const nodeLists = new Map(); // list node -> its entries by id, read once
  // fixed: '<words>' on a record's rank effect (fc82.42, Bardic Lore): no pick may raise that rank; one that does is marked with them.
  const fixed = new Map([...apps].flatMap(([p, { record }]) => (crossed.get(p)?.whole ? [] : (record.effects ?? []).filter((e) => typeof e?.fixed === 'string').map((e) => [e.target, e.fixed]))));
  // where: { slot } or, for a pool, { slots } (every choice that names it).
  const read = (where, node) => {
    if (Object.hasOwn(values, node)) return values[node];
    const key = `${JSON.stringify(where)}\u0000${node}`;
    if (!reported.has(key)) mark('bad_reference', { ...where, node });
    reported.add(key);
    return undefined;
  };
  // null: no limit (Learn a Spell, fc82.42).
  const countOf = (slot, c) => (c === undefined ? 1 : c === null ? undefined : typeof c === 'number' ? c : (() => {
    const v = read({ slot }, c?.node);
    return v === undefined ? undefined : Math.max(c.min ?? 0, v + (c.plus ?? 0));
  })());
  const slots = [...apps].filter(([path]) => !dropped(path) && !ended(path) && !shut(path)).flatMap(([path, { record }]) => (record.choices ?? []).filter((c) => (c.level ?? 0) <= level).map((c) => [`${path}/${c.id}`, choiceAt(path, c)]));
  const pools = new Map(); // pool node -> applied steps across its choices
  const counts = new Map();
  // distinct: true is one slot's own; a string is a group, every choice with that string across the build (fc82.45:
  // "each time, choose a different skill"). The answer of a feat crossed out whole isn't in it, and no answer is marked.
  const groupOf = (slot, c) => (typeof c.distinct === 'string' ? `group ${c.distinct}` : c.distinct ? slot : undefined);
  const groups = new Map(); // group -> its applied picks
  const repeats = new Set(); // the steps marked not_distinct
  for (const [slot, c] of slots) {
    // Of picks past a count, a pool or a distinct value, the smallest step ids are kept and the rest marked: the most
    // recent picks are the extra ones (Devon, labs.md §5), whatever the stored order (fc82.4).
    const got = [...(answers.get(slot) ?? [])].sort(grantFirst);
    const raw = c.pool !== undefined && c.count === undefined ? Infinity : countOf(slot, c.count);
    const count = raw === undefined || Number.isNaN(raw) ? undefined : Math.max(0, raw);
    counts.set(slot, count);
    if (count !== undefined) for (const s of got.slice(count)) mark('over_count', { step: s.id, slot, count });
    if (c.pool !== undefined) pools.set(c.pool, { slots: [...(pools.get(c.pool)?.slots ?? []), slot], got: [...(pools.get(c.pool)?.got ?? []), ...got] });
    const group = groupOf(slot, c);
    if (group !== undefined) groups.set(group, [...(groups.get(group) ?? []), ...got.filter((s) => !(s.grant !== undefined && crossed.get(s.grant)?.whole))]);
    // Print gives the answer, so it isn't checked against the list (a granted Lore on Assurance).
    for (const s of got) {
      if (s.grant !== undefined) continue;
      const by = settled.get(slot);
      const must = by && !crossed.get(by.by)?.whole && !dropped(by.by);
      const same = must && !('value' in s.params.pick) && entryOf(s.params.pick) === entryOf(by.ref);
      const why = same ? undefined : offList(c, s.params.pick, slot, s.id) ?? (must ? { reason: `${apps.get(by.by).record.name} gives ${by.ref.name}` } : undefined)
        ?? (closed.has(slot) ? { reason: closed.get(slot).reason } : undefined);
      if (why) mark('off_list', { step: s.id, slot, ...why });
    }
  }
  for (const all of groups.values()) {
    const first = new Map(); // value or entry -> the step that has it
    for (const s of all.sort(grantFirst)) {
      const { pick, slot } = s.params;
      const v = 'value' in pick ? `value:${pick.value}` : entryOf(pick);
      if (!first.has(v)) first.set(v, s.id);
      else if (s.grant === undefined) {
        repeats.add(s.id);
        mark('not_distinct', { step: s.id, slot, by: first.get(v) });
      }
    }
  }
  // A value pick that gives only ranks something else already gives (fc82.44) is marked nothing_new, and stays applied:
  // the character would have the same without it. The newest pick is tried first, against what's left, so of two alike
  // one is marked, whatever the stored order. A rank gives nothing if the rank before its level, increases included, or
  // another grant at its level is as high. A not_distinct pick has its mark already. An effect with tally: true only notes that
  // the pick was made, so it isn't something the pick gives.
  const sourceOf = (p) => `${apps.get(p.app).record.id}@${p.step.id}`;
  const spare = new Set(picks.filter((p) => repeats.has(p.step.id)).map(sourceOf));
  const rankBefore = (lines, base, at) => [...new Set(lines.map((m) => m.level ?? 0))].filter((l) => l < at).sort((a, b) => a - b)
    .reduce((rank, l) => {
      const here = lines.filter((m) => (m.level ?? 0) === l);
      return Math.max(rank, ...here.filter((m) => m.op === 'rank').map((m) => m.value)) + here.filter((m) => m.op === 'increase').length;
    }, base);
  const rankLines = new Map(); // node -> its base and rank lines, read once however many picks share it
  const linesOf = (node) => {
    if (!rankLines.has(node)) {
      const { base, modifiers } = graph.explain(node);
      rankLines.set(node, { base, lines: modifiers.filter((m) => m.op === 'rank' || m.op === 'increase') });
    }
    return rankLines.get(node);
  };
  for (const p of picks.filter((x) => x.step.grant === undefined && !repeats.has(x.step.id)).sort((a, b) => cmp(b.step.id, a.step.id))) {
    const live = p.effects.filter((e) => inForce(e, p.level) && e.tally !== true);
    if (!live.length || !live.every((e) => e.op === 'rank' && Object.hasOwn(values, e.target))) continue;
    const me = sourceOf(p);
    const by = new Set();
    const given = (node) => {
      const { base, lines } = linesOf(node);
      const mine = lines.filter((m) => m.source === me);
      const others = lines.filter((m) => m.source !== me && !spare.has(m.source) && (!m.temporary || mine.every((x) => x.temporary)));
      return mine.length > 0 && mine.every((m) => {
        // A temporary rank gives nothing if the lasting rank, whatever its level, or another temporary one is as high.
        const at = m.temporary ? Infinity : m.level ?? 0;
        // by: the first grant as high on its own, else every line before it, which together are.
        const enough = others.filter((o) => o.op === 'rank' && (o.level ?? 0) <= at && o.value >= m.value).sort((a, b) => (a.level ?? 0) - (b.level ?? 0) || cmp(a.source, b.source))[0];
        if (enough) return by.add(enough.source), true;
        others.filter((o) => (o.level ?? 0) < at).forEach((o) => by.add(o.source));
        return rankBefore(others.filter((o) => !o.temporary), base, at) >= m.value;
      });
    };
    if (![...new Set(live.map((e) => e.target))].every(given)) continue;
    spare.add(me);
    mark('nothing_new', { step: p.step.id, slot: p.slot, by: [...by].sort() });
  }
  // Increases (fc82.48), each at its pick's own level. At one level they count in step id order, after a record's own, so
  // the newest is marked. A temporary rank doesn't count. A pick whose every increase is on a rank already legendary is
  // nothing_new. over_rank: a choice's rank_levels is the lowest level its increases may reach a rank at ({ 3: 7, 4: 15 }).
  const stepOf = new Map(picks.map((p) => [sourceOf(p), p.step.id]));
  for (const p of picks.filter((x) => x.step.grant === undefined).sort((a, b) => cmp(a.step.id, b.step.id))) {
    const live = p.effects.filter((e) => inForce(e, p.level) && e.tally !== true);
    if (!live.some((e) => e.op === 'increase')) continue;
    const me = sourceOf(p);
    const by = new Set();
    let raises = live.some((e) => e.op !== 'increase');
    for (const node of new Set(live.filter((e) => e.op === 'increase').map((e) => e.target))) {
      const { base, lines } = Object.hasOwn(values, node) ? linesOf(node) : { lines: [] };
      if (!lines.some((m) => m.source === me)) { raises = true; continue; }
      const before = lines.filter((m) => m.source !== me && !m.temporary && (m.level ?? 0) <= p.level && (m.op === 'rank' || (m.level ?? 0) < p.level || !(stepOf.get(m.source) > p.step.id)));
      const had = rankBefore(before, base, p.level + 1);
      if (had >= RANK_MAX) { before.forEach((m) => by.add(m.source)); continue; }
      raises = true;
      const rank = had + lines.filter((m) => m.source === me && m.op === 'increase').length;
      const needs = p.choice.rank_levels?.[rank];
      if (p.level < needs) mark('over_rank', { step: p.step.id, slot: p.slot, node, rank, needs });
    }
    if (!raises) mark('nothing_new', { step: p.step.id, slot: p.slot, by: [...by].sort() });
  }
  // Lists (fc82.2): what the character holds, for the Lab to hide; a pick that adds what a grant or an earlier pick
  // (smaller step id) already gave is marked already_has, and stays applied. A second pick of one value in one distinct
  // group is that group's not_distinct, so it isn't marked again (decided by value, never by which pick not_distinct
  // marked). Two sources giving an entry's field differently mark list_conflict,
  // except its aonid: two editions of one spell have one each, and both are print's.
  const held = {};
  const pickOf = new Map(picks.filter((p) => p.step.grant === undefined).map((p) => [`${apps.get(p.app).record.id}@${p.step.id}`, p]));
  const twice = (p, q) => p.value === q.value && groupOf(p.slot, p.choice) !== undefined && groupOf(p.slot, p.choice) === groupOf(q.slot, q.choice);
  for (const list of graph.lists().sort()) {
    const { resolved, conflicts } = graph.explain(list);
    held[list] = resolved;
    for (const c of conflicts ?? []) if (c.field !== 'aonid') mark('list_conflict', { list, id: c.id, field: c.field, app: owner.get(c.source)?.app });
    for (const entry of resolved) {
      const by = entry.sources.map((s) => pickOf.get(s));
      const grant = by.some((p) => p === undefined);
      const ps = by.filter(Boolean);
      const before = (p) => ps.filter((q) => cmp(q.step.id, p.step.id) < 0);
      for (const p of new Set(ps)) {
        if (!grant && before(p).length === 0) continue;
        if (before(p).some((q) => twice(p, q))) continue;
        // shared: true: print has it in both places, so the pick wasted nothing (fc82.96, a sin's mind probe).
        if (p.effects.some((e) => e.shared === true && e.target === list && e.entry?.id === entry.id)) continue;
        mark('already_has', { step: p.step.id, slot: p.slot, list, entry: entry.id, by: entry.sources.filter((s) => pickOf.get(s) !== p) });
      }
    }
  }

  const left = new Map();
  for (const [pool, { slots: named, got }] of pools) {
    const size = read({ slots: named }, pool);
    if (size === undefined) continue;
    const ordered = [...got].sort(grantFirst);
    for (const s of ordered.slice(Math.max(0, size))) mark('over_pool', { step: s.id, slot: s.params.slot, pool, size });
    left.set(pool, size - ordered.length);
  }

  // The number a when tests: a temporary rank can't be a prerequisite, except for a pick that is daily too, and then not the one it gives itself (me, its step).
  function lasting(c, node, slot, me) {
    const at = read({ slot }, node);
    if (at === undefined) return at;
    const { lasting: rank, modifiers } = graph.explain(node);
    return rank === undefined ? at : Math.max(rank, ...(c.daily ? modifiers.filter((m) => m.temporary && !String(m.source).endsWith(`@${me}`)).map((m) => m.value) : []));
  }
  // A list a filter names: the host's, or a list node's entries (the spells a class has learned), by id.
  function entryOn(l, id) {
    if (own(lists, l) !== undefined) return listed(l, id);
    if (!nodeLists.has(l)) nodeLists.set(l, new Map(graph.lists().includes(l) ? graph.explain(l).resolved.map((e) => [e.id, e]) : []));
    return nodeLists.get(l).get(id);
  }
  function offList(c, pick, slot, me) {
    if ('value' in pick) {
      // new (beside a list) and made (fc82.45) let a value the build made as that kind stand beside the list or options:
      // a Lore in a choice of skills. new makes one; made only takes one something else made.
      const kind = c.new ?? c.made;
      const x = own(root.expansions, kind);
      for (const e of c.effects ?? []) {
        const why = ['rank', 'increase'].includes(e?.op) && typeof e.target === 'string' ? fixed.get(fill(e.target, '{pick}', pick.value)) : undefined;
        if (why) return { reason: why };
      }
      const listless = c.from?.list === undefined || entryOn(c.from.list, pick.value) === undefined;
      const made = x !== undefined && listless && expansions.has(`${kind}:${pick.value}`);
      const beside = made && (c.made !== undefined || !c.options);
      if (c.from?.list !== undefined && listless && !beside) return { reason: `not on list ${c.from.list}` };
      // A choice that makes a new one (a Lore the player names) doesn't offer what the rules already have: Athletics.
      if (c.new !== undefined && !c.options && !c.from && Object.keys(x?.nodes ?? {}).some((n) => own(root.nodes, fill(n, '{new}', pick.value)))) return { reason: `not a new ${c.new}` };
      // The expansion says how its names end, so a misspelt skill isn't taken for a Lore.
      if (beside && x.names && !pick.value.endsWith(x.names.end)) return { reason: x.names.text };
      // access (fc82.6): print offers these and "any other … to which you have access", which is the GM's call.
      if (c.options && !(beside && c.made !== undefined && !c.options.some((o) => (o?.id ?? o) === pick.value))) {
        const opt = c.options.find((o) => (typeof o === 'string' ? o : o?.id) === pick.value);
        if (opt === undefined) {
          // A value off a list whose options carry the effects has none of them, so the mark says it counts for nothing.
          const nothing = !c.effects?.length && c.options.some((o) => o?.effects);
          return { reason: `${c.access ? ASK : 'not in options'}${nothing ? '; it changes nothing' : ''}` };
        }
        // An option { id, when: { node, min?, max? } } is on the list while the node is within the inclusive range
        // (fc82.6.1); the choice's access doesn't reach it. A missing node is bad_reference, and the when isn't checked.
        const w = typeof opt === 'object' ? opt.when : undefined;
        const at = w ? lasting(c, w.node, slot, me) : undefined;
        if (at !== undefined && ((w.min !== undefined && at < w.min) || (w.max !== undefined && at > w.max))) return { reason: typeof w.off === 'string' ? w.off : 'not in options' }; // off: the mark's words for a person
        // An option's own access (fc82.59): an uncommon one is on the list and the GM's to allow, as a filter's access is.
        if (opt.access) return { reason: `${ASK}: ${[opt.access].flat().join(', ')}`, ask: true };
      }
      // The choice's own when (fc82.45), its node filled with the pick: "a skill you're trained in".
      if (c.when) {
        const { min, max } = c.when;
        const node = fill(c.when.node, '{pick}', pick.value);
        const at = lasting(c, node, slot, me);
        if (at !== undefined && min !== undefined && at < min) return { reason: `needs ${node} at ${min} or more` };
        if (at !== undefined && max !== undefined && at > max) return { reason: `needs ${node} at ${max} or less` };
      }
      // The filter's other fields read the entry: a prepared spell's level and traits.
      const { list: _, ...rest } = c.from ?? {};
      return !listless && Object.keys(rest).length ? filterFails(rest, entryOn(c.from.list, pick.value), slot) : undefined;
    }
    const record = loadRecord(pick);
    return c.from && record ? filterFails(c.from, record, slot) : undefined;
  }
  // A filter value { node } reads the node: its data.value for type and traits, its number for a level bound. A node
  // the build doesn't have marks the choice bad_reference (once), and that part of the filter isn't checked.
  function filterFails(f, record, slot) {
    const v = (x, number) => {
      if (x === null || typeof x !== 'object' || !('node' in x)) return x;
      if (read({ slot }, x.node) === undefined) return SKIP;
      return number ? values[x.node] : graph.explain(x.node).data?.value;
    };
    let off;
    let ask;
    // A homemade filter or list entry may hold anything here, and never throws.
    const traits = Array.isArray(record.traits) ? record.traits : [];
    for (const [k, want] of Object.entries(f ?? {})) {
      if (k === 'any') {
        // One branch holding is enough. If none does and one only needs the GM's say, so does this (fc82.54), once the rest holds.
        const fails = Array.isArray(want) ? want.map((g) => filterFails(g, record, slot)) : undefined;
        if (fails?.every(Boolean)) {
          ask = fails.find((x) => x.ask);
          if (!ask) return { reason: fails[0]?.reason ?? 'no filter in any holds' }; // the first is the usual one
        }
      } else if (k === 'type') {
        const t = v(want);
        if (t !== SKIP && record.type !== t) return { reason: `type is not ${t}` };
      } else if (k === 'traits') {
        const need = (Array.isArray(want) ? want : [want]).map((t) => v(t)).filter((t) => t !== SKIP);
        const lacks = need.filter((t) => !traits.includes(t));
        if (lacks.length) return { reason: `lacks traits ${lacks.join(', ')}` };
      } else if (k === 'not_traits') {
        const has = [want].flat().filter((t) => traits.includes(t));
        if (has.length) return { reason: `has traits ${has.join(', ')}` };
      } else if (k === 'on_list') {
        // The record's entry, or this entry, is on that list too (fc82.42: a school's curriculum).
        // One that isn't is the GM's call, once everything else holds: below, with access.
        // only: true, the list is print's whole offer, so one that isn't on it breaks the rule. A renamed spell's other
        // edition is on it too, by the link its record has (fc82.54).
        // { list, off } gives the mark's words for a person ("not in your school's curriculum"); a bare list name is named.
        const l = want?.list ?? want;
        if (!graph.lists().includes(l)) read({ slot }, l);
        else if (!entryOn(l, entryFor(record).id) && !(record.alternate !== undefined && graph.explain(l).resolved.some((e) => e.aonid === record.alternate))) {
          off = typeof want?.off === 'string' ? want.off : `not on list ${l}`;
          if (want?.only === true) return { reason: off };
        }
      } else if (k === 'not_on_list') {
        // { list, off }: that list has no entry for it from another choice, at any rank (Esoteric Polymath's spell of the day).
        // An entry may name the record itself, by its own id (fc82.66: the feats a class archetype disallows).
        const ids = [entryFor(record).id, record.id];
        const there = graph.lists().includes(want?.list) ? graph.explain(want.list).resolved : read({ slot }, want?.list) ?? [];
        const others = there.length ? there.filter((e) => ids.includes(String(e.id).replace(/_\d+$/, '')) && e.sources.some((s) => apps.get(owner.get(s)?.app)?.from.slot !== slot)) : [];
        if (others.length) return { reason: typeof want.off === 'string' ? want.off : `on list ${want.list}` };
      } else if (k === 'access') {
        continue; // last, below
      } else if (k === 'any_trait') {
        // { list, empty? }: the record has a trait one of the list's entries names (fc82.6, ancestry.feat_traits).
        const ids = graph.lists().includes(want?.list) ? graph.explain(want.list).resolved.map((e) => e.id) : undefined;
        if (ids === undefined) { read({ slot }, want?.list); continue; }
        // empty: what to say while the list is empty, in the system's words.
        if (!ids.length) return { reason: typeof want.empty === 'string' ? want.empty : `${want.list} is empty` };
        // of: another list of ids on the record in place of its traits; off: the mark's words (fc82.98.7: a deity with one of your mystery's domains).
        const mine = typeof want.of === 'string' ? [record[want.of] ?? []].flat() : traits;
        if (!ids.some((t) => mine.includes(t))) return { reason: typeof want.off === 'string' ? want.off : `has no trait of ${want.list}` };
      } else if (k === 'no_trait') {
        // { list, off? }: none of the record's traits is an entry of the list (fc82.66: an element outside your philosophy).
        const held = graph.lists().includes(want?.list) ? graph.explain(want.list).resolved.map((e) => e.id) : read({ slot }, want?.list) ?? [];
        const has = [held].flat().filter((t) => traits.includes(t));
        if (has.length) return { reason: typeof want.off === 'string' ? want.off : `has traits ${has.join(', ')}` };
      } else if (k === 'when') {
        // { node, min?, max?, off? }: the filter holds only while the node is in that range, so a branch of any can wait on it (fc82.66).
        const at = read({ slot }, want?.node);
        if ((want?.min !== undefined && at < want.min) || (want?.max !== undefined && at > want.max)) return { reason: typeof want.off === 'string' ? want.off : `needs ${want.node}` };
      } else if (k === 'names') {
        // One of these printed names (fc82.38: "Assurance or Quick Repair", a background's feat choice).
        if (!Array.isArray(want) || !want.includes(record.name)) return { reason: `not ${Array.isArray(want) ? want.join(' or ') : 'a listed name'}` };
      } else if (k === 'ancestry') {
        // A heritage of the given ancestry, or a versatile one, which names none (fc82.6).
        const a = v(want);
        if (a !== SKIP && record.ancestry !== undefined && record.ancestry !== a) return { reason: `a heritage of ${record.ancestry}, not ${a}` };
      } else if (k === 'class' || k === 'kind') {
        // A subclass record's own class and kind (fc82.41: the Rogue's rackets).
        if (record[k] !== want) return { reason: `${k} is not ${want}` };
      } else if (k === 'level') {
        const l = record.level ?? 0;
        const [min, max] = [v(want?.min, true), v(want?.max, true)];
        if ((min !== undefined && min !== SKIP && l < min) || (max !== undefined && max !== SKIP && l > max)) return { reason: `level ${l} is outside ${JSON.stringify({ ...(min === undefined || min === SKIP ? {} : { min }), ...(max === undefined || max === SKIP ? {} : { max }) })}` };
      } else return { reason: `unknown filter field ${k}` };
    }
    if (off !== undefined) return { reason: `${off}, ask your GM`, ask: true };
    // access: traits that need the GM's say (uncommon, rare), once everything else holds.
    const rare = [f?.access ?? []].flat().filter((t) => traits.includes(t));
    return rare.length ? { reason: `${ASK}: ${rare.join(', ')}`, ask: true } : ask;
  }

  // A node whose data.max the build exceeds (fc82.15: two suits of armor, armor.worn max 1) is marked, not refused: the
  // GM may allow it, and the numbers stay as the effects give them.
  const maxed = new Set();
  for (const [path, { record }] of apps) {
    for (const [name, decl] of Object.entries(record.nodes ?? {})) {
      const max = decl?.data?.max;
      const node = fill(name, '{app}', path);
      if (Number.isFinite(max) && !maxed.has(node) && Object.hasOwn(values, node) && values[node] > max) {
        maxed.add(node);
        // apps: the applications whose effects reach the node (the two suits of armor), each a part a GM may approve.
        const by = [...new Set(graph.effectsOn(node).map((m) => owner.get(m.source)?.app).filter((a) => a !== undefined))].sort();
        mark('over_max', { node, max, value: values[node], apps: by });
      }
    }
  }

  // Notes: each applied one whose subject is here, by step id; one whose subject is gone waits.
  const listNames = new Set(graph.lists());
  const notes = [];
  for (const s of [...on].filter((x) => x.kind === 'note' && status.get(x.id)?.status === 'applied').sort((a, b) => cmp(a.id, b.id))) {
    const { app, node, list, entry } = s.params.on;
    const gone = app !== undefined ? !apps.has(app) && `no application ${app}`
      : node !== undefined ? !Object.hasOwn(values, node) && !graph.damages().includes(node) && `no number ${node}`
        : (!listNames.has(list) || !graph.resolve(list).some((e) => e.id === entry)) && `no entry ${entry} in ${list}`;
    if (gone) wait(s, gone);
    else notes.push({ step: s.id, on: { ...s.params.on }, text: s.params.text });
  }

  // Not in the book (fc82.19 c, Devon: red until a GM approves it): a give of a published or shipped record is given; a
  // user-written record, however it came, is homemade, one mark for its application (what it grants is under it).
  for (const [path, { from, user }] of [...apps].sort(([p], [q]) => cmp(p, q))) {
    if (user && from.how !== 'granted') mark('homemade', { app: path });
    else if (from.how === 'given') mark('given', { app: path });
  }
  // A printed record's own rule breaks (fc82.28, 521-Architect): { id, node, text } each, an off_book mark that reddens only
  // its node. Its id carries the answer, so an approval lapses when the answer changes. A user record can't declare them
  // (checkUserRecord refuses the field); it's homemade already.
  for (const [path, { record, user }] of [...apps].sort(([p], [q]) => cmp(p, q))) {
    if (user || !Array.isArray(record.breaks)) continue;
    // Equipment can't be crossed out (a cross waits: turn off its equip step), so a break always still counts.
    for (const b of record.breaks) if (isObj(b) && typeof b.id === 'string' && typeof b.node === 'string') mark('off_book', { app: path, id: b.id, node: b.node, ...(typeof b.text === 'string' ? { text: b.text } : {}) });
  }
  // Every mark names its kind; one about a step, or a step's application, carries the step's why.
  const byId = new Map(steps.map((s) => [s.id, s]));
  for (const m of marks) {
    m.kind = m.code === 'off_list' && (m.ask || m.reason.startsWith(ASK)) ? 'ask' : KIND[m.code] ?? 'fault';
    delete m.ask; // its kind says it
    const why = whyOf(byId.get(m.step ?? m.app) ?? {});
    if (why !== undefined) m.why = why;
  }

  // Open: each slot that exists with fewer answers than its count, and with some of its pool left.
  const answeredBy = (slot) => { const f = settled.get(slot); return f?.app !== undefined && !ended(f.app) ? 1 : 0; };
  const open = [
    ...(top ? [] : ['root/level']),
    // An optional choice (fc82.6: alternate boosts, voluntary flaws) is never waiting on an answer.
    ...slots.filter(([slot, c]) => slot !== 'root/level' && !c.optional && !closed.has(slot) && (answers.get(slot)?.length ?? 0) + (pending.get(slot) ?? 0) + answeredBy(slot) < (counts.get(slot) ?? 0)
      && (c.pool === undefined || (left.get(c.pool) ?? 0) > 0)).map(([slot]) => slot),
  ];

  return {
    status: missing.size ? 'unfinished' : 'done',
    missing: [...missing.values()],
    graph,
    level,
    // user: a person's own record (doc 14 §7), whose json is theirs, not print's (fc82.31).
    applications: [...apps].map(([path, { record, level: at, from, user }]) => ({ path, record, level: at,
      ...Object.fromEntries(Object.entries(from).filter(([, v]) => v !== undefined)), ...(user ? { user: true } : {}), ...(ended(path) || dropped(path) ? { ended: true } : {}) })), // ended: count it as crossed out (ends_with_parent, or dropped)
    // What a class archetype replaced (drops), for a host to say so: { by, app, name, effects? }.
    ...(replaced.length ? { replaced } : {}),
    // Each application's printed rules its record leaves out (doc 14 §6), for a host to show beside the character.
    not_encoded: [...apps].map(([path, { record }]) => ({ app: path, record: record.id, rules: [...(Array.isArray(record.not_encoded) ? record.not_encoded : []), ...(unlisted.get(path) ?? [])] })).filter((x) => x.rules.length),
    // One a grant answered (fc82.39) has the grant's path in place of a step.
    picks: picks.map((p) => ({ ...(p.step.grant !== undefined ? { grant: p.step.grant } : { step: p.step.id }), slot: p.slot, value: p.value, ...(pickGone(p) ? { ended: true } : {}), ...(p.name ?? p.step.params.pick.name ? { name: p.name ?? p.step.params.pick.name } : {}), level: p.level, choice: p.choice })),
    steps: steps.map((s) => ({ id: s.id, ...status.get(s.id) })),
    marks,
    notes,
    // Each cross step that counts (fc82.20), by step id: { step, app, line?, effects? }.
    crossed: crossings,
    open,
    // The open slots whose pick is meant to change daily (daily: true, fc82.13): listed, but a host doesn't count them as
    // unfinished.
    daily: open.filter((slot) => slots.find(([s]) => s === slot)?.[1].daily === true),
    held,
  };
}
