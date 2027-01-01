// Number nodes, damage nodes, typed modifiers, data-driven stacking, explain().
// Modifier values are static (`value`), read another node (`from`), or come from a vetted
// compute module (`compute`: a function of { graph, target, args }, where graph.resolve(name) reads a node and args are the
// effect's own). A node with data.fold 'rank' is a proficiency rank (doc 14 §3): it takes only ops rank and increase,
// folded level by level. A failed resolve throws an Error with a code: 'cycle' (path, and the source that reads each
// next node), 'missing_node' (a node a modifier reads; by names that modifier) or 'unknown_node'. A loaded effect is
// named by source, target and effect, its index in its record's effects.

const STRATEGIES = {
  highest: { bonus: 'highest', penalty: 'lowest' },
  sum: { bonus: 'sum', penalty: 'sum' },
};

// count d die, then the signed flat; a zero flat is omitted, a count of 0 leaves the flat alone.
const render = (count, die, flat) => (count === 0 ? String(flat) : `${count}d${die}${flat === 0 ? '' : flat > 0 ? `+${flat}` : flat}`);
// The renderer, for a host writing a formula from count, die and flat (the character document's notes, fc82.21).
export const damageFormula = render;
const copy = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const overlaps = (p, q) => p === q || p.startsWith(`${q}/`) || q.startsWith(`${p}/`);

const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const fail = (code, message, fields) => Object.assign(new Error(message), { code, ...fields });
// An appended component's segment in its numbers' names (fc82.25): its source, and #<id> when the append has one, so
// one record can append twice to one damage (<damage>.<source>#cold.count).
export const appendSegment = (source, id) => (id === undefined ? source : `${source}#${id}`);
// A switch (fc82.21): a line's against or situation label, trimmed and ignoring case, and which of the two it is, so a
// person's "Undead" and a rune's "undead" share one, while "vs. in forests" and "in forests" stay two.
const keyOf = (m) => (m.against === undefined ? undefined : `${m.situation ? 'situation' : 'against'}:${m.against.trim().toLowerCase()}`);
// A key as a host passes it: { against: label } or { situation: label }.
export const switchKey = (k) => {
  const [field, label, ...rest] = isObject(k) ? Object.entries(k).flat() : [];
  if (!['against', 'situation'].includes(field) || typeof label !== 'string' || label.trim() === '' || rest.length) {
    throw new Error(`a switch is { against: label } or { situation: label }, got ${JSON.stringify(k)}`);
  }
  return keyOf({ against: label, situation: field === 'situation' });
};
// A keyed line's or component's switch as parts() and switches() give it: { against } or { situation }, as written.
const keyFields = (m) => (m.against === undefined ? {} : m.situation ? { situation: m.against } : { against: m.against });
// An append's where, against the damage's first printed component's data.
const appendsTo = (where, { components: [first] }) => !where || Object.entries(where).every(([k, v]) => first?.[k] === v || (Array.isArray(first?.[k]) && first[k].includes(v)));
// Whether a line or appended component counts: it has no key, or its key is on.
const counts = (m, memo) => m.against === undefined || !!memo.on?.has(keyOf(m));
const RANK_OPS = ['rank', 'increase'];
const LEGENDARY = 4;
const isRank = (node) => node?.data?.fold === 'rank';
// A modifier's args are copied and frozen once, when added: every resolve hands the same object to its module.
const frozen = (v) => {
  if (v !== null && typeof v === 'object') Object.values(v).forEach(frozen);
  return Object.freeze(v);
};

// `*` matches exactly one non-empty dot-separated segment: a.*.c matches a.b.c, not a.c or a.b.x.c.
const matches = (target, name) => {
  const t = target.split('.');
  const n = name.split('.');
  return t.length === n.length && t.every((seg, i) => (seg === '*' ? n[i] !== '' : seg === n[i]));
};

export class DAG {
  #nodes = new Map();
  #modifiers = [];
  #rules = new Map();
  #limits = new Map(); // bonus type -> { on, max?, reason }: where its bonuses count (fc82.75)
  #damage = new Map();
  #lists = new Set(); // list nodes (fc82.2): named entries, such as a character's languages, traits and senses
  #appends = [];
  #exact = null; // #modifiers by exact target, for the kind checks when a node is added; null after a removal
  #byTarget = null; // #modifiers indexed for #explain: { exact: Map(target -> [i]), wild: Map(bucket -> [[i, segments]]) }; null when stale
  #view = null; // the latest view's { id, memo } (fc82.21), stale with #resolved: play() toggles one at a time
  #resolved = null; // the explain memo resolve(), resolveAll() and applyTo() share, until the graph changes. Sound because a
  // compute module is a function of the graph alone (doc 06): nothing outside the graph can change a value.

  // Every change to nodes, damage, modifiers or rules goes through here first.
  #changed() {
    this.#byTarget = null;
    this.#resolved = null;
    this.#view = null;
  }

  #push(m) {
    this.#modifiers.push(m);
    if (this.#exact) this.#exact.has(m.target) ? this.#exact.get(m.target).push(m) : this.#exact.set(m.target, [m]);
  }

  // The modifiers aimed at exactly name (a full scan per added node was an eighth of a goja replay).
  #aimedAt(name) {
    if (!this.#exact) {
      this.#exact = new Map();
      for (const m of this.#modifiers) this.#exact.has(m.target) ? this.#exact.get(m.target).push(m) : this.#exact.set(m.target, [m]);
    }
    return this.#exact.get(name) ?? [];
  }

  // With nothing on, a view reads the graph's own memo, so it equals today's result exactly.
  #memo(on) {
    if (!on?.size) return (this.#resolved ??= new Map());
    const id = JSON.stringify([...on].sort());
    if (this.#view?.id !== id) this.#view = { id, memo: Object.assign(new Map(), { on }) };
    return this.#view.memo;
  }

  // pointer: optional RFC 6901 path of this value in the host document (e.g. the stat block)
  // { list: true } declares a list node (fc82.2): no number, no pointer; effects add entries to it.
  addNode(name, opts) {
    this.#changed();
    const owner = this.#owner(name);
    if (owner) throw new Error(`node ${name} belongs to damage ${owner}`);
    if (this.#damage.has(name)) throw new Error(`node ${name} already exists as damage`);
    if (this.#lists.has(name)) throw new Error(`node ${name} already exists as a list`);
    if (opts?.list === undefined) {
      const wrong = this.#aimedAt(name).find((m) => m.entry !== undefined);
      if (wrong) throw new Error(`node ${name}: ${wrong.source} already adds an entry to it; only a list takes entries`);
      return this.#setNode(name, opts);
    }
    const { list, ...rest } = opts;
    if (list !== true || Object.keys(rest).length) throw new Error(`list ${name} takes only list: true`);
    if (this.#nodes.has(name)) throw new Error(`list ${name} already exists as a node`);
    const wrong = this.#aimedAt(name).find((m) => m.entry === undefined);
    if (wrong) throw new Error(`list ${name}: ${wrong.source} already has a ${wrong.op} on it; a list takes only entries`);
    this.#lists.add(name);
  }

  hasList(name) {
    return this.#lists.has(name);
  }

  lists() {
    return [...this.#lists];
  }

  // The damage nodes' names (an append's target), for build()'s check of user targets (fc82.19).
  damages() {
    return [...this.#damage.keys()];
  }

  #setNode(name, { base = 0, pointer, data } = {}) {
    if (!Number.isFinite(base)) throw new Error(`node ${name} needs a finite number base`);
    if (pointer !== undefined) this.#checkPointer(`node ${name}`, pointer);
    if (data !== undefined && !isObject(data)) throw new Error(`node ${name} data must be an object, got ${JSON.stringify(data)}`);
    if (data?.min !== undefined && !Number.isFinite(data.min)) throw new Error(`node ${name} data.min must be a finite number, got ${JSON.stringify(data.min)}`);
    if (data?.fold !== undefined && data.fold !== 'rank') throw new Error(`node ${name} data.fold must be 'rank', got ${JSON.stringify(data.fold)}`);
    if (data?.fold === 'rank') {
      if (!(Number.isInteger(base) && base >= 0 && base <= LEGENDARY)) throw new Error(`rank node ${name} needs a base from 0 to ${LEGENDARY}`);
      if (data.min !== undefined) throw new Error(`rank node ${name} takes no data.min: a rank folds, it doesn't stack`);
      const wrong = this.#aimedAt(name).find((m) => !m.dropped && !RANK_OPS.includes(m.op));
      if (wrong) throw new Error(`rank node ${name}: ${wrong.source} already has op ${wrong.op} on it; a rank takes only rank and increase`);
    }
    this.#nodes.set(name, { base, pointer, data: copy(data) });
  }

  // A list of damage components at pointer (the host's list). A component is
  // { count, die, flat, type, ...data }: count, die and flat become the number nodes
  // <name>.<i>.count, .die and .flat; data is kept as is. { passthrough: true } is a host entry left alone.
  // owner: the source that declared it (load()'s), which switches() names for a declared component's switch.
  addDamage(name, { pointer, components }, owner) {
    this.#changed();
    if (this.#damage.has(name) || this.#nodes.has(name) || this.#lists.has(name)) throw new Error(`damage ${name} already exists`);
    // No pointer: a host places it and reads it through explain() (a character's Strikes, doc 14 §1).
    if (pointer !== undefined) this.#checkPointer(`damage ${name}`, pointer);
    const saved = new Map(this.#nodes);
    const nodes = [];
    try {
      const keys = [];
      const parts = components.map((c, i) => {
        if (c.passthrough) return keys.push({}), { passthrough: true };
        // against or situation (fc82.23: a rune's "1d6 persistent vitality to undead"): a declared component may carry
        // a switch as an appended one does; it counts only while the switch is on.
        // needs (fc82.41): a node; at 0 the component isn't there: marked absent, no formula and no switch, whatever adds to it.
        const { count, die, flat, against, situation, needs, ...data } = c;
        if (typeof data.type !== 'string') throw new Error(`damage ${name} component ${i} needs a type`);
        const label = situation ?? against;
        if ((against !== undefined && situation !== undefined) || (label !== undefined && (typeof label !== 'string' || label.trim() === ''))) {
          throw new Error(`damage ${name} component ${i}: against or situation, one non-empty label`);
        }
        // A placed damage is written into the host's list, which can't show a component that's off.
        if (label !== undefined && pointer !== undefined) throw new Error(`damage ${name} component ${i}: a component with a switch needs a damage with no pointer`);
        if (needs !== undefined && (typeof needs !== 'string' || pointer !== undefined)) throw new Error(`damage ${name} component ${i}: needs is a node, on a damage with no pointer`);
        keys.push({ ...(label === undefined ? {} : { against: label, ...(situation !== undefined ? { situation: true } : {}) }), ...(needs !== undefined ? { needs } : {}) });
        Object.entries({ count, die, flat }).forEach(([k, base]) => {
          this.#setNode(`${name}.${i}.${k}`, { base, data });
          nodes.push(`${name}.${i}.${k}`);
        });
        return copy(data);
      });
      this.#damage.set(name, { pointer, components: parts, keys, owner, nodes, appended: [], appendedNodes: [] });
      this.#syncAppends();
    } catch (err) {
      this.#nodes = saved;
      this.#damage.delete(name);
      throw err;
    }
  }

  // Rebuilds every damage node's appended components from the append effects, after the host
  // components, in the order the effects were added (doc 02: list ops apply in order). An appended
  // component's numbers are named after its source (<name>.<source>.flat), so a modifier aimed at
  // one stays with it whatever else is appended or removed. Checks everything before changing anything.
  // ponytail: rebuilds all damage on every change; index the appends by target if this shows in a profile
  #syncAppends() {
    const plan = [...this.#damage].map(([name, rec]) => {
      const appended = [];
      for (const { source, id, value, against, situation } of this.#appends.filter((a) => matches(a.target, name) && appendsTo(a.where, rec))) {
        const seg = appendSegment(source, id);
        if (appended.some((a) => a.seg === seg)) throw new Error(`damage ${name}: ${seg} appends to it twice`);
        const { count, die, flat = 0, needs, ...data } = value;
        const bases = { count, die, flat };
        for (const k of Object.keys(bases)) {
          const n = `${name}.${seg}.${k}`;
          if (this.#nodes.has(n) && !rec.appendedNodes.includes(n)) throw new Error(`damage ${name}: node ${n} already exists`);
        }
        appended.push({ source, id, seg, data, bases, key: { ...(against !== undefined ? { against } : {}), ...(situation ? { situation } : {}), ...(needs !== undefined ? { needs } : {}) } });
      }
      return [name, rec, appended];
    });
    for (const [name, rec, appended] of plan) {
      rec.appendedNodes.forEach((n) => this.#nodes.delete(n));
      const appendedNodes = [];
      for (const { seg, data, bases } of appended) {
        for (const [k, base] of Object.entries(bases)) {
          this.#setNode(`${name}.${seg}.${k}`, { base, data });
          appendedNodes.push(`${name}.${seg}.${k}`);
        }
      }
      this.#damage.set(name, { ...rec, appended: appended.map(({ source, id, seg, data, key }) => ({ source, id, seg, data: copy(data), key })), appendedNodes });
    }
  }

  #checkPointer(label, pointer) {
    if (typeof pointer !== 'string' || !pointer.startsWith('/')) throw new Error(`${label} pointer must start with /, got ${pointer}`);
    const taken = [...this.#nodes].map(([n, v]) => [`node ${n}`, v.pointer]).concat([...this.#damage].map(([n, v]) => [`damage ${n}`, v.pointer]));
    for (const [other, q] of taken) {
      if (other !== label && q !== undefined && overlaps(pointer, q)) throw new Error(`${label} pointer ${pointer} overlaps ${other} pointer ${q}`);
    }
  }

  #owner(name) {
    // A damage's nodes are named under it (<damage>.<i>.count), so only the name's own prefixes can own it.
    for (let at = name.indexOf('.', 1); at !== -1; at = name.indexOf('.', at + 1)) {
      const d = name.slice(0, at);
      const rec = this.#damage.get(d);
      if (rec && (rec.nodes.includes(name) || rec.appendedNodes.includes(name))) return d;
    }
  }

  removeNode(name) {
    this.#changed();
    const damage = this.#damage.get(name);
    if (damage) {
      this.#damage.delete(name);
      this.#appends = this.#appends.filter((a) => a.target !== name);
      return [...damage.nodes, ...damage.appendedNodes].forEach((n) => this.removeNode(n));
    }
    const owner = this.#owner(name);
    if (owner) throw new Error(`node ${name} belongs to damage ${owner}; remove the damage`);
    this.#nodes.delete(name);
    this.#lists.delete(name);
    this.#modifiers = this.#modifiers.filter((m) => m.target !== name);
    this.#exact = null;
  }

  hasNode(name) {
    return this.#nodes.has(name);
  }

  // against: a label (string) for the situation it applies in ('ranged attacks', 'the flanker'). Such a modifier never
  // counts in resolve(); explain() lists the node's value in each situation (situational effects, sfc6.3).
  // level: the level the effect counts from (doc 14 §3); only a rank's fold reads it. args go to the compute module.
  // entry: an add to a list node, { id, name?, ...data } (fc82.2). instead: { has, in, entry }, the entry added in its
  // place when list `in` has an entry with id `has` ('or darkvision if your ancestry already has low-light vision').
  // situation: a label like against, for a place or a moment rather than a foe ('in forests'), printed as written with no
  // "vs." (fc82.19). It works as against does, and an effect has one or the other.
  addModifier({ source, target, op = 'add', value, from, compute, module, args, bonus_type, where, against: vs, situation, level, effect, entry, instead, id, temporary, specific, includes, stands_in, swaps, form }) {
    if (form !== undefined && !(op === 'set' && isObject(form) && Array.isArray(form.penalties) && (form.own === undefined || form.own === true || Array.isArray(form.own?.nodes)))) throw new Error(`modifier ${source} on ${target}: form is for a set, with penalties, and own true or { nodes }`);
    if (includes !== undefined && (typeof includes !== 'string' || op !== 'add' || (from === undefined && compute === undefined))) throw new Error(`modifier ${source} on ${target}: includes names the node an add's from or compute reads`);
    if (stands_in !== undefined || swaps !== undefined) return this.#addStandIn({ source, target, op, stands_in, swaps, level, effect, where }, [value, from, compute, bonus_type, vs, situation, entry, instead, id, temporary, specific, includes]);
    this.#changed();
    if (situation !== undefined && vs !== undefined) throw new Error(`modifier ${source} on ${target}: against or situation, not both`);
    const against = situation ?? vs;
    const situated = situation === undefined ? undefined : true;
    if (typeof source !== 'string') throw new Error(`modifier source must be a string, got ${source}`);
    if (typeof target !== 'string' || target === '') throw new Error(`modifier ${source} target must be a non-empty string, got ${target}`);
    // temporary (fc82.39): a rank until your next daily preparations. It counts, but as a floor under the finished rank.
    if (temporary !== undefined && (temporary !== true || op !== 'rank')) throw new Error(`modifier ${source} on ${target}: temporary is true, on op rank`);
    if (entry !== undefined || instead !== undefined) return this.#addEntry({ source, target, op, value, from, compute, bonus_type, against, level, effect, entry, instead, where });
    if (this.#lists.has(target) || op === 'remove') throw new Error(`modifier ${source} on ${target}: a list takes only an add with an entry`);
    if (!['add', 'set', 'append', ...RANK_OPS].includes(op)) throw new Error(`modifier ${source} on ${target}: op ${op} is not supported`);
    if (level !== undefined && !(Number.isInteger(level) && level >= 0)) throw new Error(`modifier ${source} on ${target}: level must be a whole number, 0 or more`);
    if (effect !== undefined && !(Number.isInteger(effect) && effect >= 0)) throw new Error(`modifier ${source} on ${target}: effect must be an index, 0 or more`);
    if (args !== undefined && !(isObject(args) && typeof compute === 'function')) throw new Error(`modifier ${source} on ${target}: args must be an object, with a compute`);
    if (op === 'append') {
      if (level !== undefined) throw new Error(`modifier ${source} on ${target}: append takes only a value`);
      return this.#addAppend({ source, target, value, from, compute, bonus_type, where, against, situation: situated, id });
    }
    if (id !== undefined) throw new Error(`modifier ${source} on ${target}: only an append takes an id`);
    const node = this.#nodes.get(target);
    if (RANK_OPS.includes(op)) {
      const ok = op === 'rank' ? Number.isInteger(value) && value >= 0 && value <= LEGENDARY : value === undefined;
      if (!ok || [from, compute, bonus_type, where, against].some((v) => v !== undefined)) {
        throw new Error(`modifier ${source} on ${target}: ${op === 'rank' ? `rank takes only a value from 0 to ${LEGENDARY}` : 'increase takes no value'}, and a level`);
      }
      if (node && !isRank(node)) throw new Error(`modifier ${source} on ${target}: op ${op} needs a rank node (data.fold 'rank')`);
      this.#push({ source, target, op, value, level, temporary });
      return;
    }
    if (isRank(node)) throw new Error(`modifier ${source} on ${target}: a rank node takes only ops rank and increase, not ${op}`);
    if (against !== undefined && (typeof against !== 'string' || against.trim() === '' || op !== 'add')) {
      throw new Error(`modifier ${source} on ${target}: against must be a non-empty string, on an add`);
    }
    const kinds = [Number.isFinite(value), typeof from === 'string', typeof compute === 'function'];
    const given = [value, from, compute].filter((v) => v !== undefined).length;
    if (given !== 1 || !kinds.some(Boolean)) {
      throw new Error(`modifier ${source} on ${target} needs a finite number value, a from node or a compute function (exactly one)`);
    }
    if (where !== undefined && !(isObject(where) && Object.values(where).every((v) => ['string', 'number', 'boolean'].includes(typeof v)))) {
      throw new Error(`modifier ${source} on ${target}: where must be an object of strings, numbers or booleans`);
    }
    this.#push({ source, target, op, value, from, compute, module, args: args && frozen(copy(args)), bonus_type, where: copy(where), against, situation: situated, level, effect, ...(specific ? { specific: true } : {}), ...(includes !== undefined ? { includes } : {}), ...(form !== undefined ? { form: frozen(copy(form)) } : {}) });
  }

  // stands_in (fc82.113, a Chirurgeon's Crafting for Medicine): another node may take this one's place. Its lines of the types in swaps come in for this
  // node's own of those types, and the rest of both count together, when that's the higher total (#best).
  #addStandIn({ source, target, op, stands_in, swaps, level, effect, where }, others) {
    const names = (v) => typeof v === 'string' && v !== '';
    if (!names(source) || !names(target) || !names(stands_in) || op !== 'add' || !Array.isArray(swaps) || !swaps.length || !swaps.every(names) || others.some((v) => v !== undefined) || matches(target, stands_in)) {
      throw new Error(`modifier ${source} on ${target}: stands_in takes another node's name and swaps, the bonus types that change places, and nothing else`);
    }
    if (this.#lists.has(target) || isRank(this.#nodes.get(target))) throw new Error(`modifier ${source} on ${target}: stands_in is for a number`);
    this.#changed();
    this.#push({ source, target, op, stands_in, swaps: frozen(copy(swaps)), where: copy(where), level, effect });
  }

  #addEntry({ source, target, op, value, from, compute, bonus_type, against, level, effect, entry, instead, where }) {
    // where is refused below: a list has no data.
    const bad = (why) => new Error(`modifier ${source} on ${target}: ${why}`);
    // sources is the field resolve() gives each entry, so an entry can't carry its own.
    const ok = (e) => isObject(e) && typeof e.id === 'string' && e.id !== '' && (e.name === undefined || typeof e.name === 'string') && !Object.hasOwn(e, 'sources');
    // remove (fc82.40: Fungus Leshy, "You lose the plant trait"): the entry's id alone; it wins whatever the load order.
    if (op === 'remove' && (instead !== undefined || !isObject(entry) || Object.keys(entry).join() !== 'id')) throw bad('a remove takes only an entry id');
    if (op === 'remove' && target.includes('*')) throw bad('a remove names its list, with no wildcard');
    if (!['add', 'remove'].includes(op) || [value, from, compute, bonus_type, against, level].some((v) => v !== undefined)) throw bad('an entry is an add with only entry, instead and where');
    if (!ok(entry)) throw bad('entry needs a non-empty string id, a string name if any, and no sources');
    if (instead !== undefined) {
      const { has, in: list, entry: other, ...rest } = isObject(instead) ? instead : {};
      if (typeof has !== 'string' || has === '' || typeof list !== 'string' || list === '' || !ok(other) || Object.keys(rest).length) throw bad('instead needs has, in and entry');
      // No cycles: a list that instead reads never itself takes an instead.
      if (matches(target, list) || matches(list, target)) throw bad(`instead reads ${list}, the list it adds to`);
      const reader = this.#modifiers.find((m) => m.instead !== undefined && (matches(m.target, list) || matches(list, m.target)));
      if (reader) throw bad(`instead reads ${list}, which ${reader.source} adds to with an instead`);
      const read = this.#modifiers.find((m) => m.instead !== undefined && (matches(target, m.instead.in) || matches(m.instead.in, target)));
      if (read) throw bad(`${target} is read by ${read.source}'s instead, so it can't take one`);
    }
    if (this.#nodes.has(target) || this.#damage.has(target)) throw bad(`only a list takes an entry, and ${target} is not one`);
    if (where !== undefined) throw bad('a list has no data for where to read');
    this.#push({ source, target, op, entry: frozen(copy(entry)), ...(instead ? { instead: frozen(copy(instead)) } : {}), effect });
  }

  // against or situation (fc82.21): the component counts only while its switch is on; its numbers always exist. where (fc82.98.3) is read
  // against the damage's first printed component, and value.needs is a node, as a printed component's.
  #addAppend({ source, target, value, from, compute, bonus_type, where, against, situation, id }) {
    const ok = isObject(value) && !value.passthrough && typeof value.type === 'string'
      && Number.isFinite(value.count) && Number.isFinite(value.die) && (value.flat === undefined || Number.isFinite(value.flat));
    if (!ok) throw new Error(`modifier ${source} on ${target}: append needs a value { count, die, flat?, type, ...data }`);
    if ([from, compute, bonus_type].some((v) => v !== undefined)) throw new Error(`modifier ${source} on ${target}: append takes only a value, where, and against or situation`);
    if (value.needs !== undefined && typeof value.needs !== 'string') throw new Error(`modifier ${source} on ${target}: an append's needs is a node`);
    if (against !== undefined && (typeof against !== 'string' || against.trim() === '')) throw new Error(`modifier ${source} on ${target}: against must be a non-empty string`);
    if (source === '' || source.includes('.')) throw new Error(`modifier ${source} on ${target}: an append's source names its numbers, so it must be one name segment, without dots`);
    if (id !== undefined && !(typeof id === 'string' && /^[a-z][a-z0-9_]*$/.test(id))) throw new Error(`modifier ${source} on ${target}: an append's id is a plain name, got ${JSON.stringify(id)}`);
    const a = { source, target, value: copy(value), ...(where !== undefined ? { where: copy(where) } : {}), ...(id !== undefined ? { id } : {}), ...(against !== undefined ? { against } : {}), ...(situation ? { situation } : {}) };
    this.#appendTo(a);
    this.#appends.push(a);
  }

  // One new append, last in order, on the damage nodes it reaches: the same result as #syncAppends, without rebuilding
  // every other append (fc82.26: a full rebuild per append made 100 user appends cost about 250 ms in goja). Checks
  // everything before changing anything; each damage record is replaced, not changed, so load()'s undo copy stands.
  #appendTo({ source, id, target, value, where, against, situation }) {
    const hits = [...this.#damage].filter(([name, rec]) => matches(target, name) && appendsTo(where, rec));
    const seg = appendSegment(source, id);
    const { count, die, flat = 0, needs, ...data } = value;
    const bases = { count, die, flat };
    for (const [name, rec] of hits) {
      if (rec.appended.some((a) => a.seg === seg)) throw new Error(`damage ${name}: ${seg} appends to it twice`);
      for (const k of Object.keys(bases)) if (this.#nodes.has(`${name}.${seg}.${k}`)) throw new Error(`damage ${name}: node ${name}.${seg}.${k} already exists`);
    }
    const key = { ...(against !== undefined ? { against } : {}), ...(situation ? { situation } : {}), ...(needs !== undefined ? { needs } : {}) };
    // #setNode can still refuse the data (a fold that isn't a rank's base): undo the nodes set so far, so nothing changes.
    const set = [];
    const records = [];
    try {
      for (const [name, rec] of hits) {
        const added = Object.entries(bases).map(([k, base]) => {
          this.#setNode(`${name}.${seg}.${k}`, { base, data });
          set.push(`${name}.${seg}.${k}`);
          return `${name}.${seg}.${k}`;
        });
        records.push([name, { ...rec, appended: [...rec.appended, { source, id, seg, data: copy(data), key }], appendedNodes: [...rec.appendedNodes, ...added] }]);
      }
    } catch (err) {
      for (const n of set) this.#nodes.delete(n);
      throw err;
    }
    for (const [name, rec] of records) this.#damage.set(name, rec);
  }

  // The live effects on a node, where included: { source, effect, from } (build()'s cycle drop, fc82.19).
  effectsOn(name) {
    const data = this.#nodes.get(name)?.data;
    const matches = (d, v) => d === v || (Array.isArray(d) && d.includes(v));
    return this.#targeting(name).filter((m) => !m.where || Object.entries(m.where).every(([k, v]) => matches(data?.[k], v)))
      .map((m) => ({ source: m.source, effect: m.effect, from: m.from }));
  }

  // One loaded effect: build() drops an effect that fails a resolve (doc 14 §5). It's marked dropped, not removed,
  // so the target index stands: a build dropping many cycles one at a time doesn't rebuild it each time.
  removeEffect(source, effect) {
    this.removeEffects([[source, effect]]);
  }

  // Many at once, in one pass over the modifiers: build() drops up to 2,000 user effects together (fc82.19).
  removeEffects(pairs) {
    if (!pairs.length) return;
    const keys = new Set(pairs.map(([source, effect]) => `${source}#${effect}`));
    for (const m of this.#modifiers) if (m.effect !== undefined && keys.has(`${m.source}#${m.effect}`)) m.dropped = true;
    this.#resolved = null;
    this.#view = null;
  }

  removeModifiersBySource(source) {
    this.#changed();
    this.#modifiers = this.#modifiers.filter((m) => m.source !== source);
    this.#exact = null;
    this.#appends = this.#appends.filter((a) => a.source !== source);
    this.#syncAppends();
  }

  // strategy: 'highest' | 'sum' | { bonus: 'highest'|'sum', penalty: 'lowest'|'sum' }
  registerStackingRule(bonusType, strategy) {
    this.#changed();
    const rule = typeof strategy === 'string' ? STRATEGIES[strategy] : strategy;
    const ok = rule && ['highest', 'sum'].includes(rule.bonus) && ['lowest', 'sum'].includes(rule.penalty);
    if (!ok) throw new Error(`unknown stacking strategy: ${typeof strategy === 'string' ? strategy : JSON.stringify(strategy)}`);
    this.#rules.set(bonusType, { bonus: rule.bonus, penalty: rule.penalty });
  }

  // A list resolves to its entries (fc82.2); resolveAll() and names() are the number nodes only.
  resolve(name) {
    return this.#resolve(name);
  }

  #resolve(name, on) {
    if (this.#damage.has(name)) throw new Error(`${name} is damage, not a number`);
    return this.#explain(name, this.#memo(on)).resolved;
  }

  names() {
    return [...this.#nodes.keys()];
  }

  resolveAll() {
    return this.#resolveAll();
  }

  #resolveAll(on) {
    const memo = this.#memo(on);
    return Object.fromEntries([...this.#nodes.keys()].map((n) => [n, this.#explain(n, memo).resolved]));
  }

  applyTo(doc) {
    return this.#applyTo(doc);
  }

  #applyTo(doc, on) {
    const out = JSON.parse(JSON.stringify(doc));
    const at = (pointer) => {
      const keys = pointer.split('/').slice(1).map((k) => k.replaceAll('~1', '/').replaceAll('~0', '~'));
      let parent = out;
      keys.forEach((k, i) => {
        if (parent === null || typeof parent !== 'object' || !Object.hasOwn(parent, k)) throw new Error(`pointer not found: ${pointer}`);
        if (i < keys.length - 1) parent = parent[k];
      });
      return [parent, keys.at(-1)];
    };
    const write = (pointer, value) => {
      const [parent, key] = at(pointer);
      parent[key] = value;
    };
    const memo = this.#memo(on);
    for (const [name, { pointer }] of this.#nodes) if (pointer !== undefined) write(pointer, this.#explain(name, memo).resolved);
    for (const [name, { pointer: placed }] of this.#damage) {
      if (placed === undefined) continue;
      const { pointer, components } = this.#explainDamage(name, memo);
      const hosted = this.#damage.get(name).components.length;
      components.slice(0, hosted).forEach((c, i) => c.passthrough || write(`${pointer}/${i}/formula`, c.formula));
      const added = components.slice(hosted).filter((c) => !c.off);
      if (added.length === 0) continue;
      const [parent, key] = at(pointer);
      if (!Array.isArray(parent[key])) throw new Error(`damage ${name} pointer ${pointer} is not a list`);
      for (const { formula, type, source, id, count, die, flat, against, situation, off, ...rest } of added) parent[key].push({ ...rest, formula, damage_type: type });
    }
    return out;
  }

  // A game object: its stacking rules, nodes, damage nodes and effects (ops add, set, append, rank and increase).
  // Effects take the object's id as source; a compute names a module in the registry.
  // app: the application id (doc 14 §1). Effects' source becomes <id>@<app>, and {app} in a node's or damage's name or
  // pointer, a target, a from or args is filled with it. level: the application's level; an effect counts from the
  // higher of it and its own level (§3).
  // All or nothing: if any part throws, the DAG is left as it was.
  load(obj, registry, { app, level } = {}) {
    if (app !== undefined && (typeof app !== 'string' || app === '')) throw new Error(`${obj.id}: app must be a non-empty string`);
    if (level !== undefined && !(Number.isInteger(level) && level >= 0)) throw new Error(`${obj.id}: level must be a whole number, 0 or more`);
    const fill = (s) => (app === undefined || typeof s !== 'string' || !s.includes('{app}') ? s : s.replaceAll('{app}', () => app));
    // {app} in a node's or damage's name and pointer: each copy of a record gets its own, in the graph and the document.
    // In a pointer the path is one segment, so its / and ~ are escaped (RFC 6901): a granted item's is root/x/fist.
    const segment = app?.replaceAll('~', '~0').replaceAll('/', '~1');
    const own = (list) => Object.fromEntries(Object.entries(list).map(([n, v]) => [fill(n), v?.pointer?.includes?.('{app}') ? { ...v, pointer: v.pointer.replaceAll('{app}', () => segment) } : v]));
    const mine = (list) => app !== undefined && Object.entries(list ?? {}).some(([n, v]) => n.includes('{app}') || v?.pointer?.includes?.('{app}'));
    if (mine(obj.nodes)) obj = { ...obj, nodes: own(obj.nodes) };
    if (mine(obj.damage)) obj = { ...obj, damage: own(obj.damage) };
    this.#changed();
    // Damage and appends rewrite other damage's nodes, so those objects save everything. The rest only add nodes and
    // push modifiers, which undo by name and by length (a character loads ~120 objects; copying every map each time
    // was most of a replay).
    const whole = obj.damage !== undefined || (obj.effects ?? []).some((e) => e?.op === 'append');
    const saved = whole
      ? [new Map(this.#nodes), [...this.#modifiers], new Map(this.#rules), new Map(this.#damage), [...this.#appends], new Set(this.#lists)]
      : [this.#modifiers.length, new Map(this.#rules), new Set(Object.keys(obj.nodes ?? {}).filter((n) => this.#nodes.has(n) || this.#lists.has(n)))];
    const limits = this.#limits;
    if (obj.limits !== undefined) this.#limits = new Map(limits);
    try {
      this.#load(obj, registry, app === undefined ? obj.id : `${obj.id}@${app}`, level, fill);
    } catch (err) {
      this.#limits = limits;
      if (whole) [this.#nodes, this.#modifiers, this.#rules, this.#damage, this.#appends, this.#lists] = saved;
      else {
        for (const name of Object.keys(obj.nodes ?? {})) if (!saved[2].has(name)) this.#nodes.delete(name) || this.#lists.delete(name);
        this.#modifiers.length = saved[0];
        this.#rules = saved[1];
      }
      this.#exact = null;
      this.#changed();
      throw err;
    }
  }

  #load(obj, registry, source, level, fill) {
    for (const [type, strategy] of Object.entries(obj.stacking ?? {})) {
      const had = this.#rules.get(type);
      this.registerStackingRule(type, strategy);
      // A second, different rule for a type would make the result depend on load order.
      if (had && (had.bonus !== this.#rules.get(type).bonus || had.penalty !== this.#rules.get(type).penalty)) {
        throw new Error(`${obj.id}: stacking rule for ${type} conflicts with one already registered`);
      }
    }
    for (const [type, limit] of Object.entries(obj.limits ?? {})) {
      if (this.#limits.has(type)) throw new Error(`${obj.id}: a limit on ${type} is already registered`);
      if (!isObject(limit) || !Array.isArray(limit.on) || !limit.on.every((t) => typeof t === 'string') || typeof limit.reason !== 'string' || (limit.max !== undefined && !(isObject(limit.max) && Object.values(limit.max).every(Number.isFinite)))) {
        throw new Error(`${obj.id}: a limit on ${type} needs on (node names), a reason, and max (numbers by node) if any`);
      }
      this.#limits.set(type, limit);
    }
    for (const [name, node] of Object.entries(obj.nodes ?? {})) {
      if (this.#nodes.has(name) || this.#lists.has(name)) throw new Error(`${obj.id}: node ${name} already exists`);
      this.addNode(name, node);
    }
    for (const [name, damage] of Object.entries(obj.damage ?? {})) {
      const components = damage.components?.map((c) => (c.needs === undefined ? c : { ...c, needs: fill(c.needs) }));
      this.addDamage(name, components ? { ...damage, components } : damage, source);
    }
    for (const [i, e] of (obj.effects ?? []).entries()) {
      if (!['add', 'set', 'append', 'remove', ...RANK_OPS].includes(e.op ?? 'add')) throw new Error(`${obj.id}: op ${e.op} is not supported yet`);
      if (e.condition !== undefined) throw new Error(`${obj.id}: conditions are not supported yet`);
      if (e.level !== undefined && !(Number.isInteger(e.level) && e.level >= 0)) throw new Error(`${obj.id}: effect on ${e.target}: level must be a whole number, 0 or more`);
      // An append has no level: it adds a damage component, which no fold reads.
      const at = e.op === 'append' || (level === undefined && e.level === undefined) ? undefined : Math.max(level ?? 0, e.level ?? 0);
      const args = e.args === undefined ? undefined : JSON.parse(JSON.stringify(e.args), (k, v) => fill(v));
      const m = { source, target: fill(e.target), op: e.op, value: e.value, from: fill(e.from), args, bonus_type: e.bonus_type, where: e.where, against: e.against, situation: e.situation, temporary: e.temporary, specific: e.specific, includes: fill(e.includes), stands_in: fill(e.stands_in), swaps: e.swaps, form: e.form, level: at, effect: e.op === 'append' ? undefined : i, ...(e.op === 'append' && e.id !== undefined ? { id: e.id } : {}) };
      if (e.entry !== undefined || e.instead !== undefined) Object.assign(m, { entry: e.entry, instead: e.instead && { ...e.instead, in: fill(e.instead.in) }, level: undefined });
      if (e.compute !== undefined) {
        if (!registry) throw new Error(`${obj.id}: compute needs a registry`);
        Object.assign(m, { compute: registry.module(e.compute), module: e.compute });
      }
      this.addModifier(m);
    }
  }

  // A node's pointer, without resolving anything (the character document's paths, fc82.19).
  pointer(name) {
    return this.#nodes.get(name)?.pointer;
  }

  // A number node's situational totals (against), as explain() lists them, from the memo resolve() shares: the
  // character document reads them for every save and skill (fc82.19). Undefined when it has none.
  // The parts that count in a number, a rank or a damage, from the memo resolve() shares (fc82.19: paths.rule): each
  // kept line as { source, value, op?: 'set', from? }, a rank's as { source }. A damage's are by component: an appended
  // component as { source, component } and the lines on each one's count, die and flat with their component. Situational
  // lines aren't parts: they count only in their situation.
  parts(name) {
    return this.#parts(name);
  }

  #parts(name, on) {
    const memo = this.#memo(on);
    if (this.#damage.has(name)) {
      return this.#explainDamage(name, memo).components.flatMap((c, component) => (c.passthrough || c.off ? [] : [...(c.source ? [{ source: c.source, component, ...keyFields(c) }] : []),
        ...['count', 'die', 'flat'].flatMap((k) => c[k].modifiers.filter((m) => m.kept).map((m) => ({ source: m.source, value: m.value, component, ...keyFields(m) })))]));
    }
    const rank = isRank(this.#nodes.get(name));
    return this.#explain(name, memo).modifiers.filter((m) => m.kept && m.source !== 'data.min').map((m) => (rank ? { source: m.source }
      : { source: m.source, value: m.value, ...(m.op === 'set' ? { op: 'set' } : {}), ...(m.from !== undefined ? { from: m.from } : {}), ...keyFields(m) }));
  }
  situational(name) {
    return this.#situational(name);
  }

  #situational(name, on) {
    const r = this.#explain(name, this.#memo(on));
    return r.situational && copy(r.situational);
  }

  explain(name) {
    return this.#explainOn(name);
  }

  #explainOn(name, on) {
    const memo = Object.assign(new Map(), { on });
    return this.#damage.has(name) ? this.#explainDamage(name, memo) : this.#explain(name, memo);
  }

  // The switches that reach these numbers and damage nodes (fc82.21: play()'s list), by the default state: a keyed line
  // on one of them or on a number one reads (from, compute), and a keyed component of a damage. Each once, in key
  // order, spelled as the first source in sorted order writes it: [{ against | situation, sources }]. A line whose
  // where kept it off every node here offers no switch ("+2 vs. undead with hammers" without a hammer).
  switches(names) {
    const memo = this.#memo();
    const seen = new Set();
    const found = new Map(); // key -> [{ source, against, situation }]
    const add = (m) => {
      if (m.against === undefined) return;
      const k = keyOf(m);
      (found.get(k) ?? found.set(k, []).get(k)).push(m);
    };
    const visit = (n) => {
      if (seen.has(n)) return;
      seen.add(n);
      if (this.#damage.has(n)) {
        const { owner, keys } = this.#damage.get(n);
        for (const [i, c] of this.#explainDamage(n, memo).components.entries()) {
          if (c.passthrough) continue;
          if (c.absent) {
            // One a switch could bring (the Avenger's sneak attack against their prey) offers that switch and its own.
            const { needs } = keys?.[i] ?? {};
            if (needs === undefined || !(this.#explain(needs, memo).situational ?? []).some((x) => x.modifiers.some((m) => m.value !== 0))) continue;
            visit(needs);
          }
          add(c.source === undefined && owner !== undefined ? { ...c, source: owner } : c);
          for (const p of ['count', 'die', 'flat']) visit(c[p].node);
        }
        return;
      }
      if (!this.#nodes.has(n)) return;
      const r = this.#explain(n, memo);
      for (const m of [...r.modifiers, ...(r.situational ?? []).flatMap((x) => x.modifiers)]) {
        // Nor does a line that reads a number and gets 0 (the Ruffian's critical specialization on anyone else's Strike).
        if (m.value !== 0 || (m.from === undefined && m.reads === undefined)) add(m);
        if (m.from !== undefined) visit(m.from);
        for (const x of m.reads ?? []) visit(x);
      }
    };
    names.forEach(visit);
    return [...found.keys()].sort().map((k) => {
      const lines = found.get(k).sort((a, b) => cmp(a.source, b.source));
      return { ...keyFields(lines[0]), sources: [...new Set(lines.map((m) => m.source))] };
    });
  }

  // A copy to load more into without touching this graph (fc82.29: play()'s conditions). Nodes and damage records are
  // replaced, never changed in place, so the maps are copied shallow; the modifiers too, so removeEffects() (which marks
  // one dropped) isn't for a copy.
  copy() {
    const c = new DAG();
    c.#nodes = new Map(this.#nodes);
    c.#modifiers = [...this.#modifiers];
    c.#rules = new Map(this.#rules);
    c.#limits = new Map(this.#limits);
    c.#damage = new Map(this.#damage);
    c.#lists = new Set(this.#lists);
    c.#appends = [...this.#appends];
    return c;
  }

  // A read-only view with a set of switches on (fc82.21): the same nodes and modifiers, its own memo. A line or appended
  // component with a key counts only while its key is on, through the one #total, so stacking is right; reads (from,
  // compute) go through the view too. situational() lists only the keys that are off, each with the difference it
  // would make on top of what's on. With nothing on it equals the graph. Stale once the graph changes: make another.
  view(keys = []) {
    if (!Array.isArray(keys)) throw new Error('view takes a list of switches');
    const on = new Set(keys.map(switchKey));
    return Object.freeze({
      on: [...on].sort(),
      names: () => this.names(), damages: () => this.damages(), lists: () => this.lists(),
      hasNode: (n) => this.hasNode(n), hasList: (n) => this.hasList(n), pointer: (n) => this.pointer(n),
      resolve: (n) => this.#resolve(n, on), resolveAll: () => this.#resolveAll(on), applyTo: (doc) => this.#applyTo(doc, on),
      parts: (n) => this.#parts(n, on), situational: (n) => this.#situational(n, on), explain: (n) => this.#explainOn(n, on),
    });
  }

  #explainDamage(name, memo) {
    const { pointer, components, keys, appended } = this.#damage.get(name);
    const part = (c, key) => {
      const [count, die, flat] = ['count', 'die', 'flat'].map((k) => this.#explain(`${name}.${key}.${k}`, memo));
      return { ...copy(c), formula: render(count.resolved, die.resolved, flat.resolved), count, die, flat };
    };
    // A keyed component is listed with its key either way; off, it's marked so and left out of the formula.
    const keyed = ({ needs, ...key }) => ({ ...key, ...(needs !== undefined && this.#explain(needs, memo).resolved <= 0 ? { absent: true, off: true } : counts(key, memo) ? {} : { off: true }) });
    const parts = components.map((c, i) => (c.passthrough ? { passthrough: true } : { ...part(c, i), ...keyed(keys?.[i] ?? {}) }))
      .concat(appended.map(({ source, id, seg, data, key }) => ({ ...part(data, seg), source, ...(id !== undefined ? { id } : {}), ...keyed(key) })));
    const formula = parts.filter((p) => !p.passthrough && !p.off).map((p) => `${p.formula} ${p.type}`).join(' plus ');
    return { node: name, pointer, formula, components: parts };
  }

  // path: the nodes being resolved that led here; via[i]: the modifier on path[i] that reads the next one. A cycle is
  // reported from its smallest node name, so it reads the same whichever node the resolve started at.
  #explain(name, memo, path = [], via = []) {
    if (memo.has(name)) return memo.get(name);
    const start = path.indexOf(name);
    if (start !== -1) {
      const nodes = path.slice(start);
      const edges = via.slice(start);
      const k = nodes.indexOf([...nodes].sort()[0]);
      const turn = (list) => [...list.slice(k), ...list.slice(0, k)];
      const cycle = turn(nodes);
      throw fail('cycle', `cycle: ${[...path, name].join(' -> ')}`, { path: [...cycle, cycle[0]], sources: turn(edges) });
    }
    if (this.#lists.has(name)) return this.#explainList(name, memo, path, via);
    const node = this.#nodes.get(name);
    if (!node) throw fail('unknown_node', `unknown node: ${name}`, { node: name });

    const rank = isRank(node);
    const added = new Map(); // entry -> its place in the order the modifiers were added: the last set added wins
    // One pass, skipping an absent where (fc82.5). An entry that reached a number by wildcard is listed, kept: false
    // (fc82.2). A where value matches a data value equal to it, or an array that includes it (fc82.19: a Strike's traits).
    const strays = [];
    const here = [];
    const standIns = [];
    const matches = (d, v) => d === v || (Array.isArray(d) && d.includes(v));
    for (const m of this.#targeting(name)) {
      if (m.where && !Object.entries(m.where).every(([k, v]) => matches(node.data?.[k], v))) continue;
      if (m.stands_in !== undefined && !rank) standIns.push(m);
      else if (m.entry === undefined && m.stands_in === undefined) here.push(m);
      else if (m.stands_in !== undefined) strays.push({ source: m.source, stands_in: m.stands_in, kept: false, reason: `stands_in: ${name} is a rank node` });
      else strays.push({ source: m.source, entry: copy(m.entry), ...(m.target !== name ? { target: m.target } : {}), kept: false, reason: `entry: ${name} is not a list` });
    }
    // includes: '<node>' on a line that copies that node (bd_521Studios-7kjay): the lines its total already has, for #best.
    const included = new Map();
    const lineKey = (m) => JSON.stringify([m.source, m.op ?? 'add', m.bonus_type, m.against ?? null, !!m.situation, m.value]);
    const plain = (ms) => (included.size || standIns.length ? this.#best(name, node, ms, added, included, lineKey, guests) : this.#total(name, node, ms, added));
    // form (fc82.62, a battle form's number): a set that lets through only status and circumstance lines and the penalties of the sources it names, or nothing (none).
    const forms = new Map(); // its entry -> { penalties, none?, own? }
    const rivals = new Map(); // a node of own.nodes -> what it resolves to
    const total = (ms) => { const f = ms.findLast((m) => forms.has(m)); return f ? this.#form(name, node, ms, added, f, forms.get(f), plain, rivals, memo) : plain(ms); };
    const all = here
      .map((m, i) => {
        const entry = { source: m.source, bonus_type: m.bonus_type ?? 'untyped' };
        added.set(entry, i);
        if (m.op !== 'add') entry.op = m.op;
        // An effect is named by its source and target, and by effect, its index in its record's effects, when loaded.
        const named = { source: m.source, target: m.target, ...(m.effect !== undefined ? { effect: m.effect } : {}) };
        const read = (n) => {
          // Only a compute may read a list: it gets the entries (fc82.42, Focus Points).
          if (!this.#nodes.has(n) && !(m.compute !== undefined && this.#lists.has(n))) throw fail('missing_node', `unknown node: ${n} (read by ${m.source} on ${name})`, { node: n, by: { ...named, node: name } });
          const edge = { ...named, ...(m.from !== undefined ? { from: m.from } : { module: m.module }) };
          const { resolved } = this.#explain(n, memo, [...path, name], [...via, edge]);
          return Array.isArray(resolved) ? copy(resolved) : resolved; // a list's entries are the module's own to change
        };
        // On a rank node, a line that isn't a rank op is only listed (kept: false): what it would read isn't evaluated.
        if (rank && !RANK_OPS.includes(m.op)) Object.assign(entry, m.from !== undefined ? { from: m.from } : m.compute !== undefined ? { module: m.module } : { value: m.value });
        else if (m.from !== undefined) Object.assign(entry, { value: read(m.from), from: m.from });
        else if (m.op === 'increase') entry.value = 1;
        else if (m.compute === undefined) entry.value = m.value;
        else {
          const reads = [];
          const value = m.compute({ target: name, graph: { resolve: (n) => (reads.push(n), read(n)) }, ...(m.args ? { args: m.args } : {}) });
          if (!Number.isFinite(value)) throw new Error(`compute for ${name} from ${m.source} returned ${value}, not a finite number`);
          Object.assign(entry, { value }, m.module === undefined ? {} : { module: m.module }, m.args ? { args: { ...m.args } } : {}, { reads });
        }
        if (m.form !== undefined) {
          forms.set(entry, m.form);
          for (const n of m.form.own?.nodes ?? []) rivals.set(n, this.#explain(n, memo, [...path, name], [...via, { ...named, form: n }]));
        }
        if (m.level !== undefined) entry.level = m.level;
        if (m.temporary) entry.temporary = true;
        if (m.target !== name) entry.target = m.target;
        if (m.where !== undefined) entry.where = copy(m.where);
        if (m.against !== undefined) entry.against = m.against;
        if (m.situation) entry.situation = true;
        if (m.specific) entry.specific = true;
        if (m.includes !== undefined) {
          entry.includes = m.includes;
          const { modifiers = [] } = this.#explain(m.includes, memo, [...path, name], [...via, { ...named, includes: m.includes }]);
          included.set(m.includes, new Set(modifiers.map(lineKey)));
        }
        return entry;
      })
      // Canonical order: explain() output, stacking ties and fractional sums don't depend on insertion order.
      .sort((a, b) => cmp(a.source, b.source) || cmp(a.op ?? '', b.op ?? '') || cmp(a.from ?? '', b.from ?? '') || cmp(a.module ?? '', b.module ?? '') || cmp(a.bonus_type, b.bonus_type) || (a.value ?? 0) - (b.value ?? 0) || cmp(a.target ?? '', b.target ?? '') || cmp(JSON.stringify(a.where ?? {}), JSON.stringify(b.where ?? {})) || cmp(a.against ?? '', b.against ?? '') || (a.level ?? 0) - (b.level ?? 0) || cmp(JSON.stringify(a.args ?? {}), JSON.stringify(b.args ?? {})));
    if (rank) {
      const result = { node: name, base: node.base, ...this.#fold(node, all) };
      result.modifiers.push(...strays);
      if (node.pointer !== undefined) result.pointer = node.pointer;
      result.data = copy(node.data);
      memo.set(name, result);
      return result;
    }
    // A rank op that reached a plain node (by wildcard, or added before the node) is listed, kept: false.
    const misplaced = all.filter((m) => RANK_OPS.includes(m.op)).map((m) => ({ ...m, kept: false, reason: `${m.op}: ${name} is not a rank node` }));
    const lines = all.filter((m) => !RANK_OPS.includes(m.op));
    // stands_in: the other node's lines, as they'd count here. One with a switch stays there: it names that node's own use ("to Repair").
    const guests = standIns.map(({ source, target, effect, stands_in: of, swaps }) => {
      const named = { source, target, ...(effect !== undefined ? { effect } : {}), stands_in: of };
      if (!this.#nodes.has(of)) throw fail('missing_node', `unknown node: ${of} (read by ${source} on ${name})`, { node: of, by: { ...named, node: name } });
      const { modifiers: theirs = [] } = this.#explain(of, memo, [...path, name], [...via, named]);
      return { of, source, swaps, lines: theirs.filter((m) => (m.op ?? 'add') === 'add' && Number.isFinite(m.value) && m.against === undefined)
        .map(({ kept, reason, limited_from, includes, ...m }) => ({ ...m, value: limited_from ?? m.value, target: m.target ?? of, stands_in: of })) };
    });
    const { modifiers, resolved } = total(lines.filter((m) => counts(m, memo)));
    modifiers.push(...misplaced, ...strays);
    const result = { node: name, base: node.base, modifiers, resolved };
    if (node.pointer !== undefined) result.pointer = node.pointer;
    if (node.data !== undefined) result.data = copy(node.data);
    // Each situation: the node's own modifiers and that situation's, stacked together, so a situational status bonus
    // and a status bonus that always applies count once.
    // Grouped by switch: "+3 vs. in forests" and "+2 in forests" stay two (521-Architect), "Undead" and "undead" are
    // one, spelled as the first source in sorted order writes it. In a view, only the keys that are off, on top of it.
    // Each switch's lines are merged with the counted ones in canonical order, so N switches cost N totals, not N x N.
    const counted = [];
    const groups = new Map(); // key -> the indexes of its lines in lines
    if (lines.some((m) => !counts(m, memo))) lines.forEach((m, i) => {
      if (counts(m, memo)) return counted.push(i);
      const k = keyOf(m);
      groups.has(k) ? groups.get(k).push(i) : groups.set(k, [i]);
    });
    const merged = (own) => {
      const out = [];
      for (let a = 0, b = 0; a < counted.length || b < own.length;) out.push(lines[b >= own.length || (a < counted.length && counted[a] < own[b]) ? counted[a++] : own[b++]]);
      return out;
    };
    const keys = [...groups.keys()].sort();
    if (keys.length) result.situational = keys.map((k) => {
      const { against, situation } = lines[groups.get(k)[0]];
      return { against, ...(situation ? { situation: true } : {}), ...total(merged(groups.get(k))) };
    });
    memo.set(name, result);
    return result;
  }

  // A list (fc82.2): its entries by id, each once, with every source that adds it, in the order they were added. The
  // name and data come from the first source that gives each field, so a bare pick of 'common' and a grant of
  // "Common" are one entry; two sources giving one field differently are listed in conflicts. An instead reads its
  // list once that list resolves. A number effect that reached it by wildcard is listed, kept: false. An entry with a
  // remove isn't held: removed lists it, with the sources that add it and the ones that remove it (by).
  #explainList(name, memo, path, via) {
    const lines = this.#targeting(name);
    const byId = new Map();
    const conflicts = [];
    const modifiers = [];
    const removes = new Map(); // id -> sources
    for (const m of lines) {
      if (m.op === 'remove') {
        removes.set(m.entry.id, [...(removes.get(m.entry.id) ?? []), m.source]);
        continue;
      }
      if (m.entry === undefined) {
        modifiers.push({ source: m.source, op: m.op, ...(m.target !== name ? { target: m.target } : {}), kept: false, reason: `${m.op}: ${name} is a list` });
        continue;
      }
      let add = m.entry;
      if (m.instead) {
        const named = { source: m.source, target: m.target, ...(m.effect !== undefined ? { effect: m.effect } : {}) };
        if (!this.#lists.has(m.instead.in)) throw fail('missing_node', `unknown list: ${m.instead.in} (read by ${m.source} on ${name})`, { node: m.instead.in, by: { ...named, node: name } });
        const held = this.#explain(m.instead.in, memo, [...path, name], [...via, { ...named, instead: m.instead.in }]).resolved;
        if (held.some((e) => e.id === m.instead.has)) add = m.instead.entry;
      }
      const { id, ...fields } = add;
      const at = byId.get(id) ?? byId.set(id, { id, sources: [] }).get(id);
      for (const [k, v] of Object.entries(fields)) {
        if (!Object.hasOwn(at, k)) at[k] = copy(v);
        else if (JSON.stringify(at[k]) !== JSON.stringify(v)) conflicts.push({ id, field: k, source: m.source });
      }
      at.sources.push(m.source);
    }
    const all = [...byId.values()].sort((a, b) => cmp(a.id, b.id));
    const result = { node: name, list: true, resolved: all.filter((e) => !removes.has(e.id)), modifiers };
    const removed = all.filter((e) => removes.has(e.id)).map((e) => ({ ...e, by: removes.get(e.id) }));
    if (removed.length) result.removed = removed;
    for (const [id, by] of removes) if (!byId.has(id)) modifiers.push(...by.map((source) => ({ source, op: 'remove', entry: { id }, kept: false, reason: `remove: nothing adds ${id}` })));
    const live = conflicts.filter((c) => !removes.has(c.id)); // a removed entry's fields don't matter
    if (live.length) result.conflicts = live;
    memo.set(name, result);
    return result;
  }

  // A rank (doc 14 §3), level by level from the base: the highest grant at that level, then each increase, never past
  // legendary. Lines that change nothing, or aren't rank ops, are kept: false with a reason. steps: the rank after each
  // level that changed it, and the sources that did. A temporary rank isn't one of them, so no increase builds on it: it's
  // a floor under the finished rank, which is then in lasting ("you can't use it as a prerequisite").
  #fold(node, lines) {
    const modifiers = lines.map((m) => ({ ...m, ...(m.where ? { where: { ...m.where } } : {}), ...(m.reads ? { reads: [...m.reads] } : {}), kept: true }));
    for (const m of modifiers) if (!RANK_OPS.includes(m.op)) Object.assign(m, { kept: false, reason: `${m.op ?? 'add'}: a rank takes only rank and increase` });
    const levels = [...new Set(modifiers.filter((m) => m.kept && !m.temporary).map((m) => m.level ?? 0))].sort((a, b) => a - b);
    let rank = node.base;
    const steps = [];
    for (const level of levels) {
      const here = modifiers.filter((m) => m.kept && !m.temporary && (m.level ?? 0) === level);
      const sources = [];
      // The highest grant first, so a lower one at the same level is the one listed as changing nothing.
      for (const m of here.filter((x) => x.op === 'rank').sort((a, b) => b.value - a.value)) {
        if (m.value > rank) {
          rank = m.value;
          sources.push(m.source);
        } else Object.assign(m, { kept: false, reason: `rank: already ${rank} at level ${level}` });
      }
      for (const m of here.filter((x) => x.op === 'increase')) {
        if (rank < LEGENDARY) {
          rank += 1;
          sources.push(m.source);
        } else Object.assign(m, { kept: false, reason: `increase: already legendary (${LEGENDARY}) at level ${level}` });
      }
      if (sources.length) steps.push({ level, rank, sources });
    }
    const lasting = rank;
    for (const m of modifiers.filter((x) => x.kept && x.temporary).sort((a, b) => b.value - a.value)) {
      if (m.value > rank) rank = m.value;
      else Object.assign(m, { kept: false, reason: `rank: already ${rank}` });
    }
    return { modifiers, resolved: rank, ...(rank !== lasting ? { lasting } : {}), steps };
  }

  // The modifiers aimed at name, exactly or by wildcard, in the order they were added.
  #targeting(name) {
    if (!this.#byTarget) {
      const exact = new Map();
      const wild = new Map(); // '<segments>:<first segment or *>' -> [[i, segments]]
      const push = (map, key, v) => (map.has(key) ? map.get(key).push(v) : map.set(key, [v]));
      this.#modifiers.forEach((m, i) => {
        if (!m.target.includes('*')) return push(exact, m.target, i);
        const t = m.target.split('.');
        push(wild, `${t.length}:${t[0]}`, [i, t]);
      });
      this.#byTarget = { exact, wild };
    }
    const { exact, wild } = this.#byTarget;
    const n = name.split('.');
    const fits = ([, t]) => t.every((seg, k) => (seg === '*' ? n[k] !== '' : seg === n[k]));
    const hits = [...(wild.get(`${n.length}:${n[0]}`) ?? []), ...(n[0] === '' || n[0] === '*' ? [] : wild.get(`${n.length}:*`) ?? [])].filter(fits).map(([i]) => i);
    const at = exact.get(name) ?? [];
    return (hits.length ? [...at, ...hits].sort((a, b) => a - b) : at).map((i) => this.#modifiers[i]).filter((m) => !m.dropped);
  }

  // #total for a node with a copy of another on it (includes): "a climb Speed equal to half your land Speed" (521-Architect). A line that reached the copied node too,
  // stacked there or not, is in the copy, so beside it it doesn't count again. Another line of the copy's own type (a climb Speed of one's own) is the
  // alternative, with every line and no copy. The higher finished total is the value; each line left out says why.
  // guests (stands_in): for each node that may stand in, its lines, tried after the node's own, which win a tie. Each way of totalling is a function that
  // says why a line is out, or nothing: a third kind is one more list of them.
  #best(name, node, own, added, included, lineKey, guests = []) {
    const lines = [...own, ...guests.flatMap((g) => { const had = new Set(own.map(lineKey)); return g.lines.filter((m) => g.swaps.includes(m.bonus_type) || !had.has(lineKey(m))); })];
    const copies = own.filter((m) => m.includes !== undefined);
    const types = new Set(copies.map((m) => m.bonus_type));
    const tries = [...new Set(copies.map((m) => m.includes))].map((of) => (m) => (m.includes !== undefined ? (m.includes === of ? undefined : `the copy of ${of} is higher`)
      : included.get(of).has(lineKey(m)) ? `already in ${of}` : undefined));
    if (!copies.length || own.some((m) => m.includes === undefined && types.has(m.bonus_type))) tries.push((m) => (m.includes !== undefined ? `higher without the copy of ${m.includes}` : undefined));
    const hosts = [(m) => (m.stands_in !== undefined ? `higher without ${m.stands_in}` : undefined),
      ...guests.map((g) => (m) => (m.stands_in !== undefined ? (m.stands_in === g.of ? undefined : `${g.of} stands in`) : g.swaps.includes(m.bonus_type) ? `${g.of} stands in (${g.source})` : undefined))];
    return tries.flatMap((a) => hosts.map((b) => (m) => a(m) ?? b(m))).map((out) => {
      const { modifiers, resolved } = this.#total(name, node, lines.filter((m) => out(m) === undefined), added);
      let i = 0;
      const every = lines.map((m) => (out(m) === undefined ? modifiers[i++] : { ...m, kept: false, reason: out(m) }));
      return { modifiers: [...every, ...modifiers.slice(i)], resolved };
    }).reduce((a, b) => (b.resolved > a.resolved ? b : a));
  }

  // #total for a battle form's number. own: true, this node's own total counts if that's higher; own: { nodes, bonus? }, the highest of those nodes' does, and
  // bonus, a line that comes with using it, is added once it's chosen. On a tie the form's is used.
  #form(name, node, ms, added, f, { penalties, none, own }, plain, rivals, memo) {
    const passes = (m) => m === f || (!none && m.op === undefined && (['status', 'circumstance'].includes(m.bonus_type) || (m.value < 0 && penalties.includes(m.source))));
    const theirs = this.#total(name, node, ms.filter(passes), added);
    const key = ms.filter((m) => !counts(m, memo)).map(keyOf)[0]; // the one switch these lines are totalled for, if any
    const mine = own === true ? plain(ms.filter((m) => m !== f))
      : (own?.nodes ?? []).map((n) => { const r = rivals.get(n); return r.situational?.find((s) => keyOf(s) === key) ?? r; }).reduce((a, b) => (a && a.resolved >= b.resolved ? a : b), undefined);
    if (mine && mine.resolved > theirs.resolved) {
      const out = { ...f, kept: false, reason: 'your own is higher' };
      if (!own.bonus) return { modifiers: [...mine.modifiers, out], resolved: mine.resolved };
      const lines = [...mine.modifiers.filter((m) => m.op !== 'floor' && (m.kept || / bonus: | penalty: /.test(m.reason))).map(({ kept, reason, ...m }) => m), { source: f.source, ...own.bonus }];
      const { modifiers, resolved } = this.#total(name, node, lines, added);
      return { modifiers: [...modifiers, out], resolved };
    }
    let i = 0;
    const every = ms.map((m) => (passes(m) ? theirs.modifiers[i++] : { ...m, kept: false, reason: 'not in a battle form' }));
    return { modifiers: [...every, ...theirs.modifiers.slice(i)], resolved: theirs.resolved };
  }

  // The node's value from these modifier lines: the last set, stacking, then data.min's floor. Marks each line kept or
  // not, on a copy.
  #total(name, node, lines, added) {
    const modifiers = lines.map((m) => ({ ...m, ...(m.where ? { where: { ...m.where } } : {}), ...(m.reads ? { reads: [...m.reads] } : {}), kept: true }));
    const sets = lines.filter((m) => m.op === 'set');
    const lastSet = sets.length ? modifiers[lines.indexOf(sets.reduce((a, b) => (added.get(b) > added.get(a) ? b : a)))] : undefined;
    for (const m of modifiers) {
      if (m.op === 'set' && m !== lastSet) Object.assign(m, { kept: false, reason: `set: ${lastSet.source} was set later` });
    }
    // A limited type's bonuses count only on its nodes, up to a max; an effect that's specific, print naming the case, is exempt.
    if (this.#limits.size) for (const m of modifiers) {
      const limit = m.op === 'set' || m.specific || !(m.value > 0) ? undefined : this.#limits.get(m.bonus_type);
      if (!limit) continue;
      const max = limit.max?.[name];
      if (!limit.on.some((t) => matches(t, name))) Object.assign(m, { kept: false, reason: limit.reason });
      else if (max !== undefined && m.value > max) Object.assign(m, { value: max, limited_from: m.value, reason: limit.reason });
    }
    this.#stack(modifiers.filter((m) => m.op !== 'set' && m.kept));

    const start = lastSet ? lastSet.value : node.base;
    const counted = (m) => m.kept && m.op !== 'set';
    let resolved = modifiers.reduce((sum, m) => (counted(m) ? sum + m.value : sum), start);
    // data.min: penalties can't take the value below min, nor below its value before penalties (start plus
    // bonuses), when that is lower. The clamp is a kept line of its own, so resolved stays base plus kept lines.
    if (node.data?.min !== undefined) {
      const floor = Math.min(node.data.min, modifiers.reduce((sum, m) => (counted(m) && m.value > 0 ? sum + m.value : sum), start));
      if (resolved < floor) {
        modifiers.push({ source: 'data.min', op: 'floor', value: floor - resolved, kept: true, reason: `penalties can't take it below ${floor}` });
        resolved = floor;
      }
    }
    return { modifiers, resolved };
  }

  // Marks suppressed modifiers kept:false with a reason. Unknown types sum.
  #stack(modifiers) {
    if (modifiers.length < 2) return;
    for (const [type, rule] of this.#rules) {
      const ofType = modifiers.filter((m) => m.bonus_type === type);
      if (ofType.length < 2) continue;
      for (const sign of ['bonus', 'penalty']) {
        const group = ofType.filter((m) => (m.value < 0) === (sign === 'penalty'));
        if (rule[sign] === 'sum' || group.length < 2) continue;
        const better = sign === 'bonus' ? (a, b) => a.value > b.value : (a, b) => a.value < b.value;
        const winner = group.reduce((w, m) => (better(m, w) ? m : w)); // ties: first in canonical order
        for (const m of group) {
          if (m === winner) continue;
          const how = m.value === winner.value ? 'is equal' : sign === 'bonus' ? 'is higher' : 'is worse';
          const by = winner.target === undefined ? winner.source : `${winner.source} (${winner.target})`;
          Object.assign(m, { kept: false, reason: `${type} ${sign}: ${by} ${how}` });
        }
      }
    }
  }
}
