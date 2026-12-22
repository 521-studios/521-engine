# Engine Instance

## Overview

An engine instance is the runtime context for a single game entity (character, monster, item). It owns a DAG, a set of loaded game objects, and a game object registry for resolving dependencies.

## Lifecycle

```
1. Create instance
2. Load base object (character, monster, etc.)
3. Load rule objects (PF2e stacking rules, condition definitions, etc.)
4. Apply game objects (equipment, feats, active spells, conditions)
5. Resolve — walk the DAG, produce computed state
6. Query resolved state
7. Modify — add/remove game objects, re-resolve
8. Serialize — export to JSON or standalone JS
```

## API

```javascript
class EngineInstance {
  constructor(registry)

  // Loading
  loadBase(gameObject)                // Set the base entity (character, monster)
  apply(gameObject)                   // Apply a game object (feat, spell, equipment)
  remove(gameObjectId)                // Remove a game object by ID
  getApplied()                        // List all applied game object IDs

  // Resolution
  resolve()                           // Re-resolve the entire DAG
  get(nodeName)                       // Get a resolved node value
  getAll()                            // Get all resolved values as plain object
  query(pattern)                      // Get resolved values matching a pattern

  // Introspection
  explain(nodeName)                   // Show base value + all modifiers + final value
  validate()                          // Check for missing dependencies, cycles, etc.

  // Serialization
  toJSON()                            // Export full state as JSON (with function strings)
  toStandalone()                      // Export as self-contained JS module
  static fromJSON(json, registry)     // Hydrate from JSON
}
```

## Registry

The registry is a shared catalog of available game objects. When an engine instance encounters a `requires` dependency, it looks it up in the registry.

```javascript
class Registry {
  register(gameObject)                // Add a game object (needs string id, name, type; ids are unique)
  get(id)                             // Retrieve by ID (a copy; unknown id throws)
  has(id)                             // Check existence
  find({ type, tags, name })          // Search; all given tags must match; sorted by id
  withRequires(id)                    // The object and its transitive requires, dependencies first
  addModule(id, fn)                   // A vetted build-time module, id cmp:<hash> (doc 06)
  module(id)                          // Look one up (unknown id throws)
}
```

`register` rejects an object whose `compute` or `condition` names a module the registry doesn't have.

Multiple engine instances can share one registry. The registry is read-only during resolution — game objects in the registry are templates, not live state.

## Resolution Flow Detail

When `resolve()` is called:

```
1. Start with the base object's nodes → seed the DAG
2. For each applied game object (in application order):
   a. Check requires — all dependencies must be in registry
   b. Add declared nodes to DAG
   c. Add declared slots to DAG
   d. For each effect:
      - Resolve target (expand wildcards against current DAG nodes)
      - Create modifier edge(s)
3. Topologically sort the DAG
4. Resolve each node in order
5. Cache results
```

## explain()

`explain()` is a debugging tool that shows how a value was computed:

```javascript
instance.explain("ac")
// {
//   node: "ac",
//   base: 10,
//   modifiers: [
//     { source: "pf2e:equipment:chain-mail", value: 6, bonus_type: "item", active: true, kept: true },
//     { source: "pf2e:equipment:ring-of-protection", value: 1, bonus_type: "item", active: true, kept: false, reason: "lower than chain-mail item bonus" },
//     { source: "pf2e:spells:shield", value: 1, bonus_type: "circumstance", active: true, kept: true },
//     { source: "pf2e:conditions:frightened", value: -2, bonus_type: "status", active: true, kept: true }
//   ],
//   stacking: {
//     item: { kept: 6, candidates: [6, 1] },
//     circumstance: { kept: 1, candidates: [1] },
//     status: { kept: -2, candidates: [-2] }
//   },
//   resolved: 15
// }
```

This makes it trivial to answer "why is my AC 15?" — the exact question that motivated PSRD-Engine in the first place.
