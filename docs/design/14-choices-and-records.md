# Choices and Records

Status: **DRAFT** (521-engine, 2026-12-26), for 521-architect's review. No code is scheduled. Devon (2026-12-26, via the PM): write this doc; the character schema and a hand-made fighter wait for a separate approval. Written against labs.md as merged in 521-architect #95 (7c65baf).

This is how the engine carries out the Labs model in 521-architect's `docs/architecture/labs.md` (`fc82`). That doc owns the product model, the published file format and what users see. Where the two disagree, labs.md wins and this doc is fixed. It covers what labs.md §11 leaves to the engine:

- how a record's `choices` and `grants`, and the answers to them, become nodes and effects (§1–§4);
- replay: which answers apply, in what order, and why it always ends with one result (§3);
- `.js` overlays: how they are written, built, hashed and loaded, in the browser and under goja (§5);
- what the engine checks to keep user-written records declarative (§6);
- what the engine needs from format 0.1 (§7), and how to measure speed before building (§8).

Background read for it: PSRD-Engine (`~/PSRD-Engine`) and PCGen's source (`github.com/PCGen/pcgen`, LGPL 2.1, ideas only, no code). What they taught us is in labs.md §5 and §6, and in §9 here.

## 1. Records and applications

A **record** is a game object (doc 02) with two more optional fields, `choices` and `grants` (labs.md §5). A class, ancestry, feat or the built-in `pf2e:rules:character` record are all records.

An **application** is one use of a record in a build. Its id is a path:

| Brought by | Application id |
|---|---|
| the build itself | `root` |
| a step that picked it | the step's id (a ULID) |
| a grant in another application | `<parent application>/<grant id>` |

- **Every effect's source is its application**, not its record: `source: '<record id>@<application id>'`. Today `DAG.load()` uses `obj.id`, so a second copy of one feat would merge with the first and `removeModifiersBySource` would take both. This is labs.md §11 point 2.
- **Choice and grant ids may not contain `/`, `@`, `.`, `*`, `{` or `}`.** The path uses `/`. An append's source must be one name segment (doc 13), so no dots. The rest are taken by targets.
- **A record's own nodes.** Today `load()` refuses a node that already exists, so a feat that adds a node can be loaded only once. A node name may now include `{app}`, which is filled with the application id: `feats.{app}.uses`. A record whose nodes name no `{app}` keeps global names, and a second application of it is refused only if the record isn't `repeatable` (labs.md §5). A repeatable record must put `{app}` in every node it adds. The registry checks that when it loads the record.
- **Picked or granted** is read from the path: a step id first means picked, `root` first means it came with the character. explain() shows it ("granted by Fighter 1", "Fighter feat 2nd").

## 2. Choices become effects

A **slot** is `<application id>/<choice id>`. It exists when its application is in the build and the level the player chose (the answer to the root record's level choice, not a node) has reached the choice's `level`.

**A picked record** becomes a new application named by the step's id, and its own `choices` and `grants` open in turn.

**A picked value** runs the choice's `effects` with `{pick}` filled in:

- `{pick}` may stand only for one whole segment of a target, written in the record: `skills.{pick}.rank`, never `skills.{pick}` followed by more text in the same segment, and never in a value.
- The value must match `^[a-z][a-z0-9_]*$` (a node-name segment). Anything else is refused as a bad answer, the same error code as a bad template selection (`bad_selection`).
- **The filled target must exist** as a node, or the choice says `new: '<parent>'` (labs.md §5). Then the engine adds `<parent>.<pick>` with base 0 and `data.label` set to the pick's `name`, and the effect applies to it. Under `new`, a target outside `<parent>` is refused when the record loads.
- **Without `new`, a target that doesn't exist makes the answer wait** with a reason, since a record that adds the node may still arrive.

**Ranks only go up.** A record that makes you trained or expert adds to `<thing>.rank` with `bonus_type: 'rank'`, and the system registers `rank` as `highest` (doc 03 stacking). "You become an expert" then never lowers a master, and explain() says which record gave the rank that counts. For characters, rank is a number that records add to, not a field a `training` step writes (labs.md §11 point 4).

**Shared pools** (Devon, 2026-12-26: "choices can spend from a shared pool as well as having their own counts"). A pool is a number node, so any record can add to it, like a count:

- A choice names it with `pool: '<node>'`, beside or instead of `count`.
- Each pick in that choice spends 1 from the pool, and every choice naming the same node spends from the same budget.
- A choice with both must fit both: its own count, and the pool across all its choices.
- A record declares the pool node like any other node, e.g. `pools.skill_increases`, and records add to it with ordinary effects.

**Counts, pools, filters, `distinct` and repeats are checked at the end** (§3, step 4), never while answers are applied.

## 3. Replay

```
build(rootRecord, steps, { loadRecord, level })  →  { graph, applications, steps: [{ id, status, reason? }], marks, open }
```

`loadRecord(pick)` is the host's: it returns the record for a ref (pfsrd2 record plus its overlay, §5) or a user record's copy, or nothing. The engine never searches. It sees only records that were picked or granted, which matches labs.md §5 ("replay needs only the picked and granted records").

1. **Start** with `root`: load the root record and its grants that the chosen level reaches, depth first.
2. **Pass:** go through the waiting steps in stored order. A step applies if its slot exists, its record loads (if it picks one), and its target exists or is `new` (if it picks a value). Applying it adds its application, and that application's grants, to the build.
3. **Repeat step 2** until a pass applies nothing. Nothing ever leaves the build during a replay, so a step that applied stays applied, and one that's waiting can only start to fit, never stop. Each pass applies at least one step or is the last, so there are at most N+1 passes for N steps. The answer set is the same whatever the stored order (labs.md §5).
4. **Check, once:** resolve the graph, then mark:
   - `over_count`: a choice holding more picks than its `count` resolves to. The latest in stored order carry the mark.
   - `over_pool`: the choices naming one pool hold more picks than the pool resolves to. The latest in stored order, across all of them, carry the mark.
   - `off_list`: a pick outside `options`, or a record that fails `from` (§4).
   - `not_distinct`: a repeated pick in a `distinct` choice.
   - `repeated`: a record taken twice that isn't `repeatable`.

   Marked answers stay applied (GM freedom, docs 09 and 10).
5. **Report** every step's status (`applied` or `waiting`, with a reason), the marks, and `open`: the slots that exist with fewer answers than their count and, if they name a pool, with some of the pool left.

**Why it ends, and with one result:**

- The rules in labs.md §5 make every "may this apply?" question depend only on things a replay adds and never takes away: applications, the chosen level, and nodes. That's why no choice or grant may open on a condition over the character's numbers. If one did, an answer could unlock something, then a later number could lock it again, and the order would matter.
- Counts, pools and filters do depend on numbers, which is why they only mark (step 4) and never gate.
- **Grants that loop:** while loading grants depth first, a record already on the path to the root is skipped, and the skip is reported on that deeper grant. A build also stops at 2,000 applications and reports it; the cap is a guess to be set by §8.
- **The browser and goja agree** only when both run the same engine bundle and get the same records. Refs pin a schema version, and an entry can change under it, so `loadRecord` is the place to pin harder if that matters (content-ref.md, entry ids). A step's `engine_version` is what explain() shows when the two runs disagree.

**Steps 2 and 3 never resolve the graph.** Slot existence, record loading and node existence are structural, so a pass is cheap. Only step 4 resolves, once. That's the main reason replay should be fast enough on every click (§8).

**Changing an early answer** replays from scratch (doc 10: recompute, don't patch). Answers under a removed application find no slot and wait. Going back restores them, because their steps were never deleted.

**Other step kinds** (Monster Lab's `bonus`, `set`, `add`, `remove`, `equip`, `template`…) keep their own rules in `pf2e/apply.js` and run in stored order after the choices settle. They are creature-document edits today. Making them work on a character document is part of the character schema work (labs.md §13, step 3) and is out of scope here.

## 4. Filters

`from` is checked against the picked record only, at step 4:

- `type`, `traits` (all must be present) and `level` (`{ min, max }`) read the record's own fields.
- A value written as `{ node: 'ancestry.trait' }` reads the character, resolved at step 4 (labs.md §5).
- `{ list: 'skills' }` names a list the system defines. A value pick is on the list or it is `off_list`.
- A filter field the engine doesn't know marks the pick `off_list` with the field named, rather than passing silently.

The host uses the same filter to build the picker's list from the index. Only the check here is the engine's.

**Prerequisites** stay prose for now (labs.md §5). A record may later carry a reviewed `prerequisite` module (§5) whose result only marks.

## 5. Records that carry rules (`.js` overlays)

labs.md §6 decided the shape: `.js` is what we write, JSON plus reviewed modules is what runs, and overlays live in this repo. The engine side:

**Layout.** `pf2e/records/<type>/<name>.js`, one record per file, each naming its pfsrd2 record by `entry_id` and `game_id`. A file may contain only `import` lines from `pf2e/helpers/` and one `export default { … }`. The build refuses anything else at the top level. A function inside the record may use only its arguments and the imported helpers, so nothing outside the hash can change what it does.

**The build** (a dev-time tool, `tools/build-records.mjs`, run in CI):

1. Import each record file in Node, at build time only. This is not runtime evaluation (doc 06).
2. Take out every function value: `compute`, `condition` and, later, `prerequisite`.
3. Hash it: sha256 over the function's source plus the source of every helper file it imports, transitively, sorted by path. The id is `cmp:<first 12 hex>`, the same form as today's `pf2e/modules.js`. A changed helper changes every id that uses it (labs.md §11 point 8).
4. Write the record as plain JSON naming those ids, and write each function into a generated module file keyed by its id.
5. Generated module files are append-only: an id once built stays loadable, so a saved build never picks up new behaviour under an old id (doc 06).

**Loading.** The registry gets the JSON records and the module map.

- In the browser, the bundle imports the generated modules.
- Under goja, `goja/main.go bundle` already concatenates `src/` and `pf2e/`, and it adds the generated module files the same way.
- Neither ever compiles a string. `test/no-eval.test.js` covers the new files too.

**Merging with pfsrd2.** `loadRecord` gives the engine two things: the published record, for name, text, traits, level and licence, and its overlay, for `choices`, `grants` and `effects`. The engine merges them; the overlay never repeats published text.

- **A published record with no overlay** loads with no effects. It shows its text, and explain() lists it as "not encoded" (labs.md §6: Character Lab can ship before every feat is done).
- **An overlay has a `rev`**, an integer bumped whenever its choices or grants change. A step records the `rev` it was answered against, so a waiting answer can say "Fighter's choices changed (rev 3 → 4)".

**Conditional effects** (labs.md §11 point 5). `condition` stays refused in `load()` until it's built. When it is, it's a reviewed module only, evaluated at resolve time, and explain() lists the effect as off with the condition's module named. It may not decide whether a slot or a grant exists (§3).

**Contexts** (PSRD-Engine's `apply.weapon` against `apply.wielder`). A feat that changes some Strikes targets them with `where` on the Strike nodes' `data` (doc 02), e.g. `{ target: 'strikes.*.attack', where: { group: 'sword' } }`. No new context mechanism is needed.

## 6. User-written records stay declarative

The engine exports one check, used by the browser and by the server (under goja) on every write and import (labs.md §8):

```
checkUserRecord(record) → { ok } | { ok: false, errors: [...] }
```

- **Effects** may have only `target`, `where`, `op`, `value`, `from` and `bonus_type`. Any `compute` or `condition` key is refused, including one naming an existing `cmp:` id. The check reads effects and choice effects, not every key with that name in the record.
- `choices`, `grants`, `distinct`, `new` and `count` are allowed. They're declarative.
- **Grants** may name published refs, or other user records carried as copies (labs.md §8).
- **Ids:** a user record's id is `user:<owner>:<id>`, so it can never shadow a published or reviewed one.
- **Nodes** it adds must use `{app}`, so two user records can't fight over one name.
- **Size caps:** records, effects, choices, string length and depth, the same numbers the import check uses.

A user record can target any existing node with a declarative effect, as a GM override can (doc 09). There's no privileged node to protect. What the check protects against is code running and sheer size. The `{pick}` rules (§2) keep an answer from writing outside the targets its record wrote.

## 7. What the engine needs from format 0.1

Sent to 521-architect for labs.md §7, which owns the format:

- A step is `{ kind, id, v, params, engine_version? }`. A `choice` step is `params: { slot, pick, rev? }`.
- `pick` is one of: a published ref (`entry_id`, `game_id`, `version`, `name`); `{ value, name? }`; or a user-record copy `{ json, lab: { type, id } }`.
- A slot is `<application id>/<choice id>` (§1). Ids never contain `/`, `@`, `.`, `*`, `{` or `}`.
- An unknown step kind is kept and waits with the reason "unknown step kind".
- `v` is the step's own version. The engine refuses a `v` it doesn't know with a message, and never guesses.

## 8. Measuring speed before building

labs.md §11 point 9: a level-20 character may be a hundred records. Before any build work:

- **Fixture:** a generated build of 120 applications, about 2,000 effects and 1,000 nodes, with wildcards and `where` in the same proportion as today's creature conversions. It needs no real class data.
- **What to time:**
  - a full replay (passes plus one resolve);
  - one changed answer (a full replay again);
  - explain() of one node.
- **Where:**
  - Node (CI);
  - a browser (Playwright, one named session, closed after, as TEAM.md asks);
  - goja, through the existing `goja/main.go` harness. pfsrd2-data-api's server replays on every change.
- **Known hotspot:** `DAG.#explain` filters every modifier for each node it resolves (`matches` on every target), so a full resolve is roughly nodes × modifiers. If it's too slow, index modifiers by target prefix first.
- **Budget:** set from the first measurement. I'd propose a changed answer under 50 ms in the browser and under 250 ms in goja, to be confirmed with Devon once the numbers exist.

## 9. What PSRD-Engine and PCGen taught (for this doc)

| From | Idea | Here |
|---|---|---|
| PSRD-Engine `core.js` | each application gets its own guid | application paths (§1), stable instead of random |
| PSRD-Engine `conditions.js` | a failing condition throws and blocks the object | not kept: marks, never blocks (§3) |
| PSRD-Engine contexts | one object, effects on wielder and weapon | `where` on Strike data (§5) |
| PCGen `ConcretePersistentTransitionChoice.remove` | removing a choice drops every answer under it | not kept: those answers wait and come back (§3) |
| PCGen `CDOMChoiceManager` | a count is a formula; over-count picks are kept | count follows a node, checked at the end, marked (§3) |
| PCGen `AbilityCategory` pools | one budget spent by many choices | `pool` on a choice, a node any record can add to (§2) |
| PCGen `PCGVer2Parser` | load in a fixed type order, then reconcile | not needed: replay settles in any order (§3) |

## 10. Not decided here

- **Devon decided** (2026-12-26, via the PM): a pick that no longer fits stays applied and flagged (§3), and choices can spend from shared pools (§2). PCGen's per-pick cost (`choicesPerUnitCost`) is left out: every pick costs 1 until a rule needs more.
- **The character document** (what `json` looks like, and how creature-document steps apply to it) is labs.md §13 step 3, waiting for approval.
- **`h1hn.10`** (class levels on a creature) reads the same class records and is the first real test.
