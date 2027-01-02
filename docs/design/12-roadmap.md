# Roadmap

## Methodology: Test-Driven Development

This project is TDD from day one. Tests come first, implementation follows.

For every phase:
1. **Write tests that define the expected behavior** before writing any implementation code
2. **Watch them fail** — confirms the tests are actually testing something
3. **Implement the minimum code** to make the tests pass
4. **Refactor** with the tests as a safety net

The core engine is a pure functional computation layer with no I/O, no side effects, no network calls. This is the ideal shape for TDD — every behavior is a function from inputs to outputs that can be tested in isolation.

Tests use Node's built-in test runner (`node --test`). No test frameworks, no assertion libraries beyond `node:assert`. Matches the zero-dependency principle.

```bash
npm test                          # run all tests
node --test test/dag.test.js      # run one file
```

## Scope

The immediate use case is **Let's Roll encounter management** — applying conditions, spell effects, and templates to creatures during play. Character creation and MonsterLab are future consumers of the same engine but are not driving the initial implementation.

**Since then (2027-01-02):** that was the starting scope. Monster Lab, Encounter Builder and pfsrd2-data-api run the engine today, Let's Roll doesn't, and the rules for a character creator are largely built. The [lane document](../LANE.md) has the current state.

## Phase 1: Core Engine

The reference implementation in pure JS. Zero dependencies.

- DAG: nodes, edges, topological sort, cycle detection
- Node types: number, string, list, set
- Modifier application with bonus types
- Stacking resolution (configurable per bonus type, defaults to sum for unknown types)
- resolve() and resolveAll()
- explain() — full modifier breakdown for any node
- Validation (structural, not game rules)

### Tests first (`test/dag.test.js`, `test/stacking.test.js`, `test/explain.test.js`)

**DAG fundamentals:**
- Adding a node and resolving returns its base value
- Adding a modifier to a node changes its resolved value
- Nodes with dependencies resolve in correct order
- Circular dependencies throw on resolve
- Removing a node removes its edges
- Resolving a missing node throws

**Stacking rules:**
- Two untyped bonuses sum
- Two same-typed bonuses: highest wins
- Typed bonus + untyped bonus: both apply
- Penalties always stack regardless of type
- Mixed: multiple typed groups resolve independently then sum
- Unknown bonus type defaults to sum
- Registering a custom stacking rule applies it
- Negative values (penalties) with a "highest wins" type still stack (penalties always stack)

**explain():**
- Shows base value, each modifier with source/type/value, and resolved total
- Shows suppressed modifiers with reason
- Works on nodes with no modifiers (just base)
- Works on nodes with computed dependencies

**Node types:**
- NumberVar: base + modifiers → resolved number
- StringVar: last modifier wins
- ListVar: operations (push, remove, replace) apply in order
- SetVar: operations (add, remove, union) apply in order

**Done when:** All tests pass. You can create an engine instance, add nodes, apply modifiers with typed bonuses, resolve the DAG, and get correct stacking behavior with full explain() output.

## Phase 2: Game Object Format & Hydration

- Game object schema: JSON + JS function strings
- Hydration: compile function strings to callables
- Dehydration: serialize back to JSON
- Registry: store, retrieve, resolve dependencies
- Wildcard targeting (e.g., `saving_throws.*`)
- Condition guards on effects

### Tests first (`test/hydration.test.js`, `test/registry.test.js`, `test/wildcards.test.js`)

**Hydration:**
- A compute string hydrates to a callable function
- A condition string hydrates to a callable function
- Hydrated function receives { graph, self, source } and can read graph state
- Dehydration round-trips: hydrate → dehydrate → hydrate produces identical results
- Invalid function strings throw a clear error on hydration

**Registry:**
- Register a game object and retrieve by id
- find() by type, tags, name
- Dependency resolution: game object A requires B, loading A auto-loads B from registry
- Missing dependency throws with the missing id
- Circular requires detected and throws

**Wildcard targeting:**
- `saving_throws.*` matches `saving_throws.fortitude`, `saving_throws.reflex`, `saving_throws.will`
- `attacks.*.bonus` matches `attacks.jaws.bonus`, `attacks.claw.bonus`
- Wildcards expand when new matching nodes are added to the DAG
- Non-matching wildcard produces zero edges (not an error)

**Condition guards:**
- Effect with condition that returns true: modifier is active
- Effect with condition that returns false: modifier is inactive (suppressed in explain)
- Condition can read graph state to determine result
- Effect with no condition: always active

**Done when:** All tests pass. You can load a game object from JSON, hydrate its compute/condition functions, apply it to an engine instance, and serialize the whole thing back out.

## Phase 3: PF2e Foundation

- Stacking rules as game objects (status, circumstance and item don't stack with themselves; everything else sums)
- Creature base object (standard PF2e node layout)
- Converter script: pfsrd2-data schema 1.4 → engine game objects (attribute modifier as a live effect, remainder as the node's base; see doc 08 "As built")
- Validation: reconvert and compare against published values
- Skill-to-ability mapping as data

### Tests first (`test/pf2e-stacking.test.js`, `test/creature-conversion.test.js`)

**PF2e stacking:**
- Status + status bonus: highest wins
- Circumstance + circumstance bonus: highest wins
- Item + item bonus: highest wins
- Status + circumstance + item: all apply (different types)
- Status bonus + status penalty: both apply (penalties always stack)
- Untyped bonuses all stack
- Inherent bonus coexists with all other types

**Creature conversion (use real pfsrd2-data creatures as fixtures):**
- Convert a simple creature (e.g., Wolf): resolved values match published values exactly
- Convert a complex creature (e.g., Ancient Red Dragon): all stats match
- Ability mod decomposition: skills resolve to published value = ability mod + stored remainder
- AC decomposition: resolves to published value = 10 + Dex mod + stored remainder
- Save decomposition: resolves to published value = ability mod + stored remainder
- Perception decomposition: resolves to published value = Wis mod + stored remainder
- Attack bonus decomposition: resolves to published value
- Collections (immunities, resistances, weaknesses, traits, languages, senses) match published data
- Speeds match published data

**Done when:** All tests pass. A converted creature resolves to its published stat values.

## Phase 4: Conditions

**Built (2026-12-23, PRs #34, #36 and #37; [doc 07](07-pf2e-integration.md)):**

- Valued conditions as game objects: Frightened and Sickened on every check and DC; Clumsy, Enfeebled, Stupefied and Drained on the checks whose node's `data.attribute` is theirs; Enfeebled on Str damage; Drained on max HP.
- Binary conditions: Off-Guard (alias Flat-Footed), Prone, Fatigued, Blinded and Dazzled. Rules that change no number go in a note.
- Not built as planned: conditions don't lower the attribute itself and cascade from it. The remastered rules put a status penalty on the checks built on the attribute, and that's what the code does. The plan below is kept as written.
- Left out: durations, conditions that imply others, losing current HP, and wiring into Let's Roll and the Lab (lane work elsewhere).

### Tests first (`test/conditions.test.js`)

**Use a converted creature fixture for all condition tests.**

**Value-based conditions:**
- Frightened 2: all checks and DCs reduced by 2 (status penalty)
- Frightened 2 + existing status penalty: only worst applies (stacking)
- Frightened 0: no effect (condition inactive)
- Sickened 1: all checks and DCs reduced by 1
- Clumsy 2: Dex-based values reduced — AC, Reflex, Acrobatics, Stealth, Thievery, Dex-based attack bonuses all cascade correctly
- Enfeebled 2: Str-based values reduced — Athletics, Str-based attack bonuses, damage
- Stupefied 2: Int/Wis/Cha-based checks and spell DCs reduced
- Drained 1: Con-based values and HP reduced

**Cascade verification:**
- Apply Clumsy 2 → verify AC changed (Dex feeds AC)
- Apply Clumsy 2 → verify Reflex changed (Dex feeds Reflex)
- Apply Clumsy 2 → verify Acrobatics changed (Dex feeds Acrobatics)
- Apply Clumsy 2 → verify Athletics unchanged (Str-based, not Dex)
- explain() on each affected value shows the condition as the source

**Stacking with conditions:**
- Frightened 2 + Sickened 1: both are status penalties to checks — only worst (-2) applies
- Frightened 2 + Clumsy 1: Frightened is status penalty to checks, Clumsy is status penalty to Dex-based — the interaction depends on which nodes they target
- Multiple conditions from different sources: all show in explain()

**Condition removal:**
- Apply Frightened 2, resolve, verify penalty. Remove Frightened, resolve again — values restored to original.

**Done when:** All tests pass. Conditions cascade through ability mods correctly and explain() traces every penalty to its source.

## Phase 5: Templates via Engine

- Migrate Elite/Weak from JSON Patch to engine game objects
- Validate against current pfsrd2-data-api template output
- Other templates (Air, Celestial, Fiendish, etc.)
- Template stacking (Elite + another template resolves correctly)

### Parity harness (hgv6.1)

`tools/template-parity.mjs` runs creature × template through the engine (`pf2e/templates.js`, from hgv6.2) and through pfsrd2-data-api's Go template engine, the oracle, which stays frozen for Phase 5. It reports one verdict per pair: match, known-only, differs (with the RFC 6902 ops from Go's creature to the engine's), or an error on either side. Go runs without a server: the harness copies the data-api's `service/` at HEAD into `~/.cache/template-parity` with `tools/template-parity/recorder.go` as `cmd/parity`, which calls the same `ApplyWithSelectionsResolver` as `POST /templates/apply`, so it needs no S3, DB or AWS login. Spell swaps read their spells from pfsrd2-data.

- `check` runs the recorded pairs in `test/fixtures/template-parity` (what CI runs, in `test/template-parity.test.js`); `check --pair <id>` prints one pair's full diff.
- `check --live --template <path> [--creatures all]` runs one template on the five sweep creatures or on the whole corpus (about 35 s and 1.4 GB a template); `check --live --all` runs every template, one at a time. Go's results for a live run are kept in `~/.cache/template-parity`, by data-api and pfsrd2-data commit, so a rerun over the same corpus only runs the engine. Full-corpus results stay out of git; the slices report their counts in the PR.
- `record --golden --template <path>...` records Go's result as fixtures: the data-api's 25 golden cases, and each template on the sweep's five creatures. The fixtures keep the creatures and templates at their pfsrd2-data paths and Go's result as ops from the base creature, with the data-api commit (`go_commit`). If `service/internal/template` has changed since that commit, `check` warns and `record` refuses unless given `--repin`, which re-records every pair: the oracle is frozen, so a change must be noticed, not quietly re-recorded.
- `known.json` lists, by template, diffs that are Go bugs (bead brnt lists the ones the data-api sweep found): a path, optionally a creature, and the reason. Entries are added as the slices find them.

### Recorded results (qn7m4)

`test/fixtures/template-results` has a hash of the engine's own result (creature, patches and warnings) for every template and family file on six creatures with nothing chosen, and for each printed option once, on the first of ten creatures where it does something. Node (`test/template-results.test.js`) and goja (`goja/main.go`) check the same hashes. An apply that changes nothing, offers no choice and gives no warning isn't listed, so one that starts or stops shows as well: 522 of the 695 files have no rules the engine reads. An option that changes nothing fails unless `index.json` gives a reason.

- A rule change: `node tools/template-results.mjs diff` shows what it changes, by field and kind, with counts and a few whole values. Put that in the PR, then `record`.
- The data is pinned (`data_commit`). `corpus` refreshes it, in a PR of its own.
- A hash can't tell that a rule is right. A new or changed rule needs at least one result worked by hand from the book, with its page, in a test.
- Not covered: a choice print leaves open, with no options to list (which Strike becomes the ghostly hand), since the caller writes its effects. Spell swaps, a chosen skill and another deity have one answer each, in `index.json`.

### Tests first (`test/templates.test.js`)

**Use converted creature fixtures + the actual pfsrd2-data-api template output as expected values.**

**Elite template:**
- Apply Elite to a creature: AC, saves, perception, skills all +2
- Level-conditional HP bonus: ≤1 (+10), 2-4 (+15), 5-19 (+20), 20+ (+30)
- Level adjustment: +1 (or +2 if level ≤ 0)
- Attack bonuses +2
- Compare resolved values against current template engine output for the same creature

**Weak template:**
- Inverse of Elite — validate against current template engine output

**Template stacking:**
- Elite + Air template: both apply, no conflicts (different targets mostly)
- Elite + a condition: template's untyped bonuses + condition's status penalties resolve correctly
- Two templates that both modify AC: stacking rules apply based on bonus types

**Regression:**
- For a set of creatures, compare engine-resolved Elite output against pfsrd2-data-api JSON Patch output. Must match.

**Done when:** All tests pass. Engine matches current template system output and handles template stacking.

## Phase 6: Integration with pfsrd2-data-api

- Embed JS engine in Go service (goja or v8go)
- New API endpoints: load creature as engine object, apply conditions/templates, return resolved state with explain()
- Existing endpoints unchanged — this is additive
- The engine ships to Go as one script: `go run . bundle ..` in `goja/` prints it, and its last statement defines `Engine` (`applyTemplate`, `applyTemplateResult`, `templateObject`, `applyOps`, `diff`). pfsrd2-data-api vendors that file at a pinned 521-engine commit. CI runs the test suite (all but the files that read the repo from disk) and every recorded template parity pair in goja (`go run . ..`).

### Tests first (`test/integration.test.js` + Go integration tests)

**JS engine embedding:**
- Load the engine in the embedded JS runtime
- Create an instance, apply a game object, resolve — same results as native Node
- Hydration works in the embedded runtime (function compilation)

**API endpoints:**
- GET creature as engine object: returns valid game object JSON
- POST apply conditions: accepts creature + conditions, returns resolved state
- POST apply template: accepts creature + template, returns resolved state
- explain endpoint: returns full modifier breakdown for a given stat
- Existing endpoints unaffected (regression)

**Round-trip:**
- Load creature from pfsrd2-data → convert to engine object → resolve → compare against static schema values
- Apply condition → serialize → deserialize → resolve → same result

**Done when:** All tests pass. Let's Roll can call an API endpoint to get a creature with conditions applied and display the resolved stat block with modifier breakdowns.

## Future (Not Scoped)

- Spell effects as game objects
- Session layer for multi-instance encounters
- GM override UI in Let's Roll
- MonsterLab integration
- Character creation
- Standalone JS export
- Browser-side engine for offline/local resolution
