# Hydration & Serialization

## Overview

Game objects are plain JSON. Rule logic is never stored in them as code: an effect is either declarative (`value`, `from`, `op`) or names a vetted compute module by its content-hashed id. Hydration looks those ids up; serialization writes the JSON back out unchanged. This document covers both, the stored application format, diffs against the host document, and the standalone export.

## Security model (Devon, 2026-11-10)

- **No runtime code compilation.** The engine never calls `eval`, `new Function` or `vm.RunString` on a string from game data. The SPAs can run under a CSP without `unsafe-eval`.
- **GM-authored content is declarative only:** `target`, `value`, `bonus_type` and the simple ops in [doc 02](02-game-objects.md#effects). No string a GM types is ever run.
- **Vetted rule logic is compiled at build time.** Registry compute bodies are reviewed, built into ES modules, and referenced by a content-hashed id (the same convention as pfsrd2's `game_id`). A changed body gets a new id, so a stored effect can never pick up new behaviour. Build output is append-only and old hashes stay loadable.
- **Compute must be pure:** no `Date`, `Math.random` or I/O; same inputs, same output. Client (browser) and server (goja, Phase 6) load the same built modules and must agree, or replay isn't exact.
- A Web Worker or goja interrupt is timeout insurance against a runaway compute, not the security control.

The cross-service contract is ContentRef: `docs/architecture/content-ref.md` in the 521-architect repo (accepted). Where this doc and that spec disagree, the spec wins.

## Stored Format (JSON)

```json
{
  "target": "attack_modifier",
  "compute": "cmp:9f2c41d07a3b",
  "bonus_type": "status"
}
```

`cmp:<hash>` is the content hash of the built compute module. The module exports a pure function of `({ graph, self, source })`.

## Hydration

`Registry.register` checks that every `compute` and `condition` id names a module added with `addModule`, and throws `unknown module: <id> in <object id>` otherwise. Ids stay ids; the resolver looks a module up with `registry.module(id)` when it needs one.

The hydrated object is still plain JSON, so there is nothing to undo on save and `JSON.parse(JSON.stringify(obj))` is a valid deep copy on every host (goja has no `structuredClone`). The earlier compile/decompile samples in this doc are gone: they stored the compiled function as the "source" and cloned objects holding functions, and neither problem exists without runtime compilation.

Examples elsewhere in these docs (03, 07, 08) still show compute bodies as inline strings. Read them as the source of a registry module, not as stored data.

## Applied entries (`modifications[]`)

What has been applied to a base object is a list of `Mod` entries, the shape ContentRef defines:

```json
{ "kind": "template", "id": "01JD3Q8Z5X7Y2W9V4T6R0P1M3K", "params": { "game_id": "…", "version": "1.3" }, "v": 1, "engine_version": "0.1" }
```

- `kind` decides how `params` is read. `id` is a ULID, unique per application, so the same template applied twice is two entries. `v` is the element's own shape version.
- **Unknown keys are preserved.** Elements are open; a reader that doesn't understand a key round-trips it.
- **Order is semantic.** Numeric stacking doesn't depend on order (stacking rules are data per bonus type), but `set`, list and string ops apply in array order, last wins.
- **Pins.** Every game object referenced from `params` carries its version, and a pristine base pins through its own `version`. Replay never refreshes pins; "refresh to latest" is an explicit user action.
- **Legacy elements** without `kind` are classified by key: `template_game_id` is a legacy `template`, `effect_game_id` a legacy `item_effect`. Anything else is an error.
- **`MonsterEntry.adjustment`** (`none|elite|weak`, encounter-builder's legacy field) maps to the Elite or Weak template id. It is honoured only on a pristine ref; a derived ref's template Mods win.

## Truth and cache

`modifications` is the truth; the stored `json` is a cache of the **full** resolution, GM overrides included, so overrides reach a released item. Overrides also stay in `modifications` as provenance. Anything computed from the creature (encounter budget, for instance) reads the resolved level, not the base level, so an Elite template moves the budget.

Conditions are not modifications. They are play-time state, owned by lets-roll (`encounter_monsters.combat_mods`, same `Mod` shape), resolved in the same pass as `content_ref.modifications`, and never baked into released `json`. See [doc 05](05-session.md#play-time-state).

## Diffs and pointers

A node can carry a `pointer`: the RFC 6901 path of its value in the host document (e.g. `/stat_block/defense/ac/value` in pfsrd2 JSON). That gives the engine two outputs consumers can use without knowing the DAG:

- `applyTo(doc)` returns a copy of the host document with every pointered node's resolved value written in place. It throws if a pointer's path is not in the document; `addNode` rejects a pointer that doesn't start with `/` or that equals or nests inside another node's, and a name a damage node has or owns. A renderer for the base schema (lets-roll's 1.3 stat block) keeps working unchanged.
- `diff(before, after)` returns RFC 6902 operations `{op, path, value}`. Arrays compare by index, matching wI2L/jsondiff in pfsrd2-data-api, so consumers highlight engine changes and template changes the same way. Item lists tagged by `tagItems` ([doc 07](07-pf2e-integration.md)) are the exception. When `before` is a non-empty list of objects, each with a `lab_id` unique in the list, items pair by `lab_id`. A Strike inserted mid-list is then one `add`, and a dropped item is one `remove`, instead of a change to every later item. An item in `after` with a new or missing `lab_id` is an `add`. The list goes by index when any item in `before` is untagged or shares an id, or when the kept items repeat an id or change order (that would need `move`). The operations stay a valid patch when applied in order. Grouping operations (pfsrd2-data-api's `PatchGroup`) is the caller's job.

`explain()` results carry the node's `pointer`, so a display can join the breakdown onto the field it describes.

## Standalone JS Export

A standalone export bundles a game object with ALL its transitive dependencies into a single runnable JS file. Use case: share a character build, archive a monster, portable offline use.

```javascript
// 521-engine standalone export
// Entity: Valeros (Fighter 10)
import cmp_9f2c41d07a3b from './compute/9f2c41d07a3b.js';  // built modules, by hash

const registry = new Registry();
registry.addModule('cmp:9f2c41d07a3b', cmp_9f2c41d07a3b);

registry.register({ id: "pf2e:rules:status-bonus-stacking", /* … */ });
registry.register({ id: "pf2e:conditions:frightened", /* … */ });

const base = { id: "character:valeros", name: "Valeros", type: "character", nodes: { /* … */ } };
const modifications = [ /* Mod entries */ ];

export function create(EngineInstance) {
  const instance = new EngineInstance(registry);
  instance.loadBase(base);
  for (const mod of modifications) instance.apply(mod);
  return instance;
}
```

The export carries no generation timestamp, so the same inputs produce the same file.

## Character Save Format (JSON)

```json
{
  "engine_version": "0.1",
  "base": { "id": "character:valeros", "name": "Valeros", "type": "character", "version": "1.3", "nodes": {} },
  "modifications": [
    { "kind": "template", "id": "01JD3R…", "params": { "game_id": "…", "version": "1.3" }, "v": 1 },
    { "kind": "gm_override", "id": "01JD3S…", "params": { "target": "ac", "value": 2, "bonus_type": "untyped" }, "v": 1 }
  ],
  "state": { "heroism_active": 1 },
  "resolved": { "ac": 29, "attack_modifier": 18, "hp_max": 108 }
}
```

The `gm_override` kind name is provisional: ContentRef lists GM overrides as planned (beads hzg8/kdv8). `state` holds mutable node values (toggles). `resolved` is the cache described above: stale if `modifications` changes, and recomputable because every input is pinned and `engine_version` says which stacking rules produced it.
