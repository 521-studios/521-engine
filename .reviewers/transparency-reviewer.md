# transparency-reviewer
verification: mutation — a finding names a modifier that changes resolve() without appearing in explain(); proof is the transparency property test failing for that fixture.
**Checks:** Changes that let a value differ from what explain() reports: hidden modifiers, suppressed entries without a reason, resolved values not equal to the sum explain() shows.
**Spawn when:** Diff changes resolve, explain, stacking, or any function that writes resolved values out (applyTo and diff, added in PR #2), or adds a new way to modify a node (new op, node type, or modifier source). Skip diffs with none of these.
**Contents:** The promise · Hidden contribution → P1 · Suppressed without reason → P2 · Property test not extended → P2 · Don't flag

Every number the engine produces must be explainable: explain(node) lists every modifier that could touch it, whether it was kept, and why not. Remove a modifier and resolve() changes only if explain() showed it as kept. This is the product's core promise (docs/design/09).

**Patterns to flag:**

### Hidden contribution → P1

```js
// BAD — a clamp changes the value but explain() doesn't say so
const resolved = Math.max(0, sum);
// GOOD — the clamp is an explain() entry with a source and reason
```

Also: `resolved` computed from a different list than `modifiers` in the explain result.

### Suppressed without reason → P2

Every `kept: false` entry carries a `reason` naming the winner.

### Property test not extended → P2

A new node type, op or modifier source must add fixtures to test/transparency.test.js. Check the test was extended; don't re-derive the rule by hand.

**Don't flag:**

- explain() output formatting (presentation belongs to pfsrd2-display).
- Internal helpers that don't produce a value.
