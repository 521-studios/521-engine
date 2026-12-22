// Number nodes, typed modifiers, data-driven stacking, explain().
// Modifier values are static (`value`) or read another node (`from`).

const STRATEGIES = {
  highest: { bonus: 'highest', penalty: 'lowest' },
  sum: { bonus: 'sum', penalty: 'sum' },
};

export class DAG {
  #nodes = new Map();
  #modifiers = [];
  #rules = new Map();

  addNode(name, { base = 0 } = {}) {
    this.#nodes.set(name, { base });
  }

  removeNode(name) {
    this.#nodes.delete(name);
    this.#modifiers = this.#modifiers.filter((m) => m.target !== name);
  }

  hasNode(name) {
    return this.#nodes.has(name);
  }

  addModifier({ source, target, value, from, bonus_type }) {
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

  explain(name) {
    return this.#explain(name, new Map(), []);
  }

  #explain(name, memo, path) {
    if (memo.has(name)) return memo.get(name);
    if (path.includes(name)) throw new Error(`cycle: ${[...path, name].join(' -> ')}`);
    const node = this.#nodes.get(name);
    if (!node) throw new Error(`unknown node: ${name}`);

    const modifiers = this.#modifiers
      .filter((m) => m.target === name)
      .map((m) => {
        const entry = { source: m.source, bonus_type: m.bonus_type ?? 'untyped' };
        if (m.from === undefined) entry.value = m.value;
        else Object.assign(entry, { value: this.#explain(m.from, memo, [...path, name]).resolved, from: m.from });
        return { ...entry, kept: true };
      });
    this.#stack(modifiers);

    // Sorted so fractional sums don't depend on the order modifiers were added.
    const kept = modifiers.filter((m) => m.kept).map((m) => m.value).sort((a, b) => a - b);
    const resolved = kept.reduce((sum, v) => sum + v, node.base);
    const result = { node: name, base: node.base, modifiers, resolved };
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
        // Ties go to the lowest source name, so the winner doesn't depend on insertion order.
        const beats = (m, w) => better(m, w) || (m.value === w.value && String(m.source) < String(w.source));
        const winner = group.reduce((w, m) => (beats(m, w) ? m : w));
        for (const m of group) {
          if (m === winner) continue;
          const how = m.value === winner.value ? 'is equal' : sign === 'bonus' ? 'is higher' : 'is worse';
          Object.assign(m, { kept: false, reason: `${type} ${sign}: ${winner.source} ${how}` });
        }
      }
    }
  }
}
