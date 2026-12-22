# purity-determinism-reviewer
verification: judgement — findings point at the changed line and the input order or global it depends on; confirm by reordering inputs in a test.
**Checks:** Resolution that isn't a pure function of its inputs: hidden time, randomness or I/O, mutation of inputs, and results that depend on the order the caller built the input.
**Spawn when:** Diff changes src/ and adds Date, Math.random, performance.now, reduce/sort/forEach over modifiers or nodes, object or array mutation, or module-level state. Skip diffs with none of these.
**Contents:** Patterns to flag · Time, randomness, I/O in src/ → P1 · Mutating caller input → P1 · Order-dependent results → P2 · Module-level mutable state → P2 · Don't flag

521-engine must give the same answer for the same inputs in the browser and on the server (goja), and replay of stored modifications must be exact. Resolution is functional: recompute from scratch, never mutate.

**Patterns to flag:**

### `Date`, `Math.random`, `performance.now`, I/O in src/ → P1

Any of these makes resolve() differ between runs or hosts.

### Mutating caller input → P1

```js
// BAD — applyTo changes the caller's document
applyTo(doc) { doc.ac = this.resolve('ac'); return doc; }
// GOOD — copy first
applyTo(doc) { const out = JSON.parse(JSON.stringify(doc)); /* … */ return out; }
```

### Order-dependent results → P2

Map/Set/object iteration is insertion-ordered on every host, so iteration alone isn't the problem. The problem is a result that changes when the caller adds the same modifiers in a different order: tie-breaking by "first seen", float sums in caller order, or an explain() list whose order leaks into a stored value. Sort into a canonical order before you reduce, or show that the result can't depend on order.

```js
// BAD — the winner among equal bonuses depends on insertion order, and so does the reason text
const winner = group.reduce((w, m) => (m.value > w.value ? m : w));
// GOOD — canonical tie-break
const winner = group.reduce((w, m) => (m.value > w.value || (m.value === w.value && m.source < w.source) ? m : w));
```

### Module-level mutable state → P2

State outside an instance leaks between engines and between tests.

**Don't flag:**

- Order of `explain().modifiers` when it is documented as "order applied" and nothing numeric depends on it.
- Integer sums (order can't change them) when values are validated as integers.
- Test files.
