// Number nodes, typed modifiers, data-driven stacking, explain().
// Modifier values are static (`value`), read another node (`from`), or come from a vetted
// compute module (`compute`: a function of { graph }, where graph.resolve(name) reads a node).

const STRATEGIES = {
  highest: { bonus: 'highest', penalty: 'lowest' },
  sum: { bonus: 'sum', penalty: 'sum' },
};

const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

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

  // pointer: optional RFC 6901 path of this value in the host document (e.g. the stat block)
  addNode(name, { base = 0, pointer } = {}) {
    if (!Number.isFinite(base)) throw new Error(`node ${name} needs a finite number base`);
    if (pointer !== undefined) {
      if (typeof pointer !== 'string' || !pointer.startsWith('/')) throw new Error(`node ${name} pointer must start with /, got ${pointer}`);
      for (const [other, n] of this.#nodes) {
        const q = n.pointer;
        if (other !== name && q !== undefined && (q === pointer || q.startsWith(`${pointer}/`) || pointer.startsWith(`${q}/`))) {
          throw new Error(`node ${name} pointer ${pointer} overlaps node ${other} pointer ${q}`);
        }
      }
    }
    this.#nodes.set(name, { base, pointer });
  }

  removeNode(name) {
    this.#nodes.delete(name);
    this.#modifiers = this.#modifiers.filter((m) => m.target !== name);
  }

  hasNode(name) {
    return this.#nodes.has(name);
  }

  addModifier({ source, target, value, from, compute, module, bonus_type }) {
    if (typeof source !== 'string') throw new Error(`modifier source must be a string, got ${source}`);
    if (typeof target !== 'string' || target === '') throw new Error(`modifier ${source} target must be a non-empty string, got ${target}`);
    const kinds = [Number.isFinite(value), typeof from === 'string', typeof compute === 'function'];
    const given = [value, from, compute].filter((v) => v !== undefined).length;
    if (given !== 1 || !kinds.some(Boolean)) {
      throw new Error(`modifier ${source} on ${target} needs a finite number value, a from node or a compute function (exactly one)`);
    }
    this.#modifiers.push({ source, target, value, from, compute, module, bonus_type });
  }

  removeModifiersBySource(source) {
    this.#modifiers = this.#modifiers.filter((m) => m.source !== source);
  }

  // strategy: 'highest' | 'sum' | { bonus: 'highest'|'sum', penalty: 'lowest'|'sum' }
  registerStackingRule(bonusType, strategy) {
    const rule = typeof strategy === 'string' ? STRATEGIES[strategy] : strategy;
    const ok = rule && ['highest', 'sum'].includes(rule.bonus) && ['lowest', 'sum'].includes(rule.penalty);
    if (!ok) throw new Error(`unknown stacking strategy: ${typeof strategy === 'string' ? strategy : JSON.stringify(strategy)}`);
    this.#rules.set(bonusType, { bonus: rule.bonus, penalty: rule.penalty });
  }

  resolve(name) {
    return this.explain(name).resolved;
  }

  resolveAll() {
    const memo = new Map();
    return Object.fromEntries([...this.#nodes.keys()].map((n) => [n, this.#explain(n, memo, []).resolved]));
  }

  applyTo(doc) {
    const out = JSON.parse(JSON.stringify(doc));
    const values = this.resolveAll();
    for (const [name, { pointer }] of this.#nodes) {
      if (pointer === undefined) continue;
      const keys = pointer.split('/').slice(1).map((k) => k.replaceAll('~1', '/').replaceAll('~0', '~'));
      let parent = out;
      keys.forEach((k, i) => {
        if (parent === null || typeof parent !== 'object' || !Object.hasOwn(parent, k)) throw new Error(`pointer not found: ${pointer}`);
        if (i < keys.length - 1) parent = parent[k];
        else parent[k] = values[name];
      });
    }
    return out;
  }

  // A game object: its nodes, its stacking rules, and its effects (op add only, for now).
  // Effects take the object's id as source; a compute names a module in the registry.
  // All or nothing: if any part throws, the DAG is left as it was.
  load(obj, registry) {
    const saved = [new Map(this.#nodes), [...this.#modifiers], new Map(this.#rules)];
    try {
      this.#load(obj, registry);
    } catch (err) {
      [this.#nodes, this.#modifiers, this.#rules] = saved;
      throw err;
    }
  }

  #load(obj, registry) {
    for (const [type, strategy] of Object.entries(obj.stacking ?? {})) {
      const had = this.#rules.get(type);
      this.registerStackingRule(type, strategy);
      // A second, different rule for a type would make the result depend on load order.
      if (had && (had.bonus !== this.#rules.get(type).bonus || had.penalty !== this.#rules.get(type).penalty)) {
        throw new Error(`${obj.id}: stacking rule for ${type} conflicts with one already registered`);
      }
    }
    for (const [name, node] of Object.entries(obj.nodes ?? {})) {
      if (this.#nodes.has(name)) throw new Error(`${obj.id}: node ${name} already exists`);
      this.addNode(name, node);
    }
    for (const e of obj.effects ?? []) {
      if ((e.op ?? 'add') !== 'add') throw new Error(`${obj.id}: op ${e.op} is not supported yet`);
      if (e.condition !== undefined) throw new Error(`${obj.id}: conditions are not supported yet`);
      const m = { source: obj.id, target: e.target, value: e.value, from: e.from, bonus_type: e.bonus_type };
      if (e.compute !== undefined) {
        if (!registry) throw new Error(`${obj.id}: compute needs a registry`);
        Object.assign(m, { compute: registry.module(e.compute), module: e.compute });
      }
      this.addModifier(m);
    }
  }

  explain(name) {
    return this.#explain(name, new Map(), []);
  }

  #explain(name, memo, path) {
    if (memo.has(name)) return memo.get(name);
    if (path.includes(name)) throw new Error(`cycle: ${[...path, name].join(' -> ')}`);
    const node = this.#nodes.get(name);
    if (!node) throw new Error(`unknown node: ${name}`);

    const modifiers = this.#modifiers
      .filter((m) => matches(m.target, name))
      .map((m) => {
        const entry = { source: m.source, bonus_type: m.bonus_type ?? 'untyped' };
        const read = (n) => this.#explain(n, memo, [...path, name]).resolved;
        if (m.from !== undefined) Object.assign(entry, { value: read(m.from), from: m.from });
        else if (m.compute === undefined) entry.value = m.value;
        else {
          const reads = [];
          const value = m.compute({ graph: { resolve: (n) => (reads.push(n), read(n)) } });
          if (!Number.isFinite(value)) throw new Error(`compute for ${name} from ${m.source} returned ${value}, not a finite number`);
          Object.assign(entry, { value }, m.module === undefined ? {} : { module: m.module }, { reads });
        }
        if (m.target !== name) entry.target = m.target;
        return { ...entry, kept: true };
      })
      // Canonical order: explain() output, stacking ties and fractional sums don't depend on insertion order.
      .sort((a, b) => cmp(a.source, b.source) || cmp(a.from ?? '', b.from ?? '') || cmp(a.module ?? '', b.module ?? '') || cmp(a.bonus_type, b.bonus_type) || a.value - b.value || cmp(a.target ?? '', b.target ?? ''));
    this.#stack(modifiers);

    const resolved = modifiers.reduce((sum, m) => (m.kept ? sum + m.value : sum), node.base);
    const result = { node: name, base: node.base, modifiers, resolved };
    if (node.pointer !== undefined) result.pointer = node.pointer;
    memo.set(name, result);
    return result;
  }

  // Marks suppressed modifiers kept:false with a reason. Unknown types sum.
  #stack(modifiers) {
    for (const [type, rule] of this.#rules) {
      for (const sign of ['bonus', 'penalty']) {
        const group = modifiers.filter((m) => m.bonus_type === type && (m.value < 0) === (sign === 'penalty'));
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
