// Number nodes, typed modifiers, data-driven stacking, explain().
// Modifier values are static (`value`) or read another node (`from`).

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

  addModifier({ source, target, value, from, bonus_type }) {
    if (typeof source !== 'string') throw new Error(`modifier source must be a string, got ${source}`);
    if (typeof target !== 'string' || target === '') throw new Error(`modifier ${source} target must be a non-empty string, got ${target}`);
    const isStatic = from === undefined && Number.isFinite(value);
    const isRead = value === undefined && typeof from === 'string';
    if (!isStatic && !isRead) throw new Error(`modifier ${source} on ${target} needs a finite number value or a from node, not both`);
    this.#modifiers.push({ source, target, value, from, bonus_type });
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
        if (m.from === undefined) entry.value = m.value;
        else Object.assign(entry, { value: this.#explain(m.from, memo, [...path, name]).resolved, from: m.from });
        if (m.target !== name) entry.target = m.target;
        return { ...entry, kept: true };
      })
      // Canonical order: explain() output, stacking ties and fractional sums don't depend on insertion order.
      .sort((a, b) => cmp(a.source, b.source) || cmp(a.from ?? '', b.from ?? '') || cmp(a.bonus_type, b.bonus_type) || a.value - b.value || cmp(a.target ?? '', b.target ?? ''));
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
