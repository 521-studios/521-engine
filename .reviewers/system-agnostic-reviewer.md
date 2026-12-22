# system-agnostic-reviewer
verification: judgement — findings quote the game-specific literal and the src/ line that hard-codes it.
**Checks:** Game-system rules or vocabulary hard-coded in the engine core instead of arriving as data (stacking rules, registry objects, tables).
**Spawn when:** Diff adds string literals or numeric constants under src/. Skip diffs with none of these.
**Contents:** Banned vocabulary · Game term in src/ → P2 · Game rule as code → P2 · Don't flag

521-engine is system-agnostic. PF2e is the first system, and it arrives as data: stacking rules are registered (`registerStackingRule`), and the planned conditions, templates and rating tables will be registry data too (roadmap Phases 3–5, docs/design/12). The core knows about nodes, modifiers, bonus types as opaque strings, and stacking strategies (`highest` and `sum`, with `lowest` as the penalty side of `highest`).

**Banned vocabulary in src/ (non-exhaustive):** bonus types `status`, `circumstance`, `item`, `proficiency`, `potency`, `inherent`; condition names `frightened`, `sickened`, `clumsy`, `enfeebled`, `drained`, `stupefied`; `elite`, `weak`; PF2e degrees (`critical success`); stat names `ac`, `fortitude`, `reflex`, `will`, `perception`; rating words `extreme`, `high`, `moderate`, `low`, `terrible`.

**Patterns to flag:**

### Game term in src/ → P2

```js
// BAD — PF2e rule baked into the core
if (m.bonus_type === 'status' && m.value < 0) { /* … */ }
// GOOD — the rule is data the system registers
dag.registerStackingRule('status', 'highest');
```

### Game rule as code → P2

Magic numbers that encode a system's math (`+2` for elite, `10 +` for a DC, level bands) belong in registry data.

**Don't flag:**

- The generic defaults `untyped` and the strategy names `highest`, `sum`, `lowest`.
- Test files and docs: PF2e examples there are expected.
- RFC/JSON Pointer syntax and error messages that name engine concepts.
