# goja-portability-reviewer
verification: evidence-query — each finding names the API and its line in the measured goja list below; the goja CI job is the proof when it runs.
**Checks:** Code in src/ that works in Node or browsers but not in goja (the Go JS runtime pfsrd2-data-api will embed), or gives a different result there.
**Spawn when:** Diff changes src/ and uses a global or built-in not on the PRESENT list, structuredClone, Intl, toLocale*, setTimeout/queueMicrotask, WeakRef, dynamic import(), a Node or DOM API, or adds a package.json dependency. Skip diffs with none of these.
**Contents:** Measured goja support · Missing API in src/ → P1 · Locale-dependent output → P2 · New dependency → P2 · Don't flag

The same engine code must run in browsers and in goja with identical results. The goja CI job runs the test suite in goja; this reviewer catches what the tests don't exercise.

**Measured goja support (dop251/goja, 2026-11-10 build, measured by skills-ares):**

- MISSING: `structuredClone`, `Intl`, `queueMicrotask`, `setTimeout`, `WeakRef`, dynamic `import()` (SyntaxError).
- PRESENT: private `#fields`, static blocks, `?.` `??` `??=`, async/await, BigInt, `Array.at/findLast/toSorted`, `Object.hasOwn/groupBy/fromEntries`, `replaceAll`, Error cause, regex lookbehind, named groups, `\p{L}`.
- DIVERGES: `toLocaleString()` (goja `"1234.5"`, browsers `"1,234.5"`).
- MATCHES V8: stable sort, `(1.005).toFixed(2)`, `localeCompare` on ASCII.

**Patterns to flag:**

### Missing API in src/ → P1

```js
// BAD — throws ReferenceError in goja
const out = structuredClone(doc);
// GOOD — engine data is plain JSON
const out = JSON.parse(JSON.stringify(doc));
```

Also: any Node built-in (`node:*`, `process`, `Buffer`) or DOM global (`window`, `document`) in src/.

### Locale-dependent output → P2

`toLocaleString`, `Intl.*`. Formatting belongs to the display layer, not the engine.

### New dependency → P2

The engine has zero dependencies by design. A new entry in `dependencies` needs a stated reason in the PR.

**Don't flag:**

- Anything under test/ (tests run in Node; the goja harness shims `node:test` and `node:assert`).
- APIs on the PRESENT list.
