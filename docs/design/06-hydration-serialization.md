# Hydration & Serialization

## Overview

Game objects contain JavaScript functions stored as strings in JSON. Hydration compiles those strings into callable functions. Serialization reverses the process. This document covers both, plus the standalone export format.

## JSON Round-Trip

### Stored Format (JSON)

Function bodies are stored as strings:

```json
{
  "compute": "({ graph, self, source }) => self.rank >= 6 ? 2 : 1",
  "condition": "({ graph }) => graph.resolve('heroism_active') > 0"
}
```

### Hydrated Format (Runtime)

After hydration, those strings become callable:

```javascript
{
  compute: ({ graph, self, source }) => self.rank >= 6 ? 2 : 1,
  condition: ({ graph }) => graph.resolve('heroism_active') > 0
}
```

### Hydration Process

```javascript
function hydrate(gameObjectJSON) {
  const obj = JSON.parse(gameObjectJSON);

  for (const effect of obj.effects ?? []) {
    if (typeof effect.compute === 'string') {
      effect.compute = compileFunction(effect.compute);
      effect._computeSource = effect.compute;  // preserve original string
    }
    if (typeof effect.condition === 'string') {
      effect.condition = compileFunction(effect.condition);
      effect._conditionSource = effect.condition;  // preserve original string
    }
  }

  return obj;
}
```

### compileFunction

The function compiler takes a string and returns a callable. The implementation varies by host:

- **Browser**: `new Function('return ' + source)()`
- **Go (goja)**: `vm.RunString('(' + source + ')')`
- **Go (v8go)**: Compile and run in V8 isolate

The compile step is where sandboxing happens. The host controls what globals are available to the function. At minimum, functions get:
- `graph` — the DAG instance (read-only resolve access)
- `self` — the effect's own metadata
- `source` — the parent game object

Functions do NOT get:
- `window`, `document`, `process`, `require`
- Network access
- File system access
- Mutation access to the graph (resolve only, no writes)

## Dehydration (Serialization)

```javascript
function dehydrate(gameObject) {
  const obj = structuredClone(gameObject);

  for (const effect of obj.effects ?? []) {
    if (typeof effect.compute === 'function') {
      effect.compute = effect._computeSource ?? effect.compute.toString();
    }
    if (typeof effect.condition === 'function') {
      effect.condition = effect._conditionSource ?? effect.condition.toString();
    }
    delete effect._computeSource;
    delete effect._conditionSource;
  }

  return JSON.stringify(obj);
}
```

## Standalone JS Export

A standalone export bundles a game object with ALL its transitive dependencies into a single runnable JS file. Use case: share a character build, archive a monster, portable offline use.

### Format

```javascript
// 521-engine standalone export
// Generated: 2026-03-23T00:00:00Z
// Entity: Valeros (Fighter 10)

const registry = new GameObjectRegistry();

// === Dependencies (rules, conditions, etc.) ===
registry.register({
  id: "pf2e:rules:status-bonus-stacking",
  name: "Status Bonus Stacking",
  type: "rule",
  // ... full rule definition
});

registry.register({
  id: "pf2e:conditions:frightened",
  name: "Frightened",
  type: "condition",
  // ... full condition definition with live functions
});

// ... all other transitive dependencies

// === Base Entity ===
const base = {
  id: "character:valeros",
  name: "Valeros",
  type: "character",
  nodes: { /* ... */ },
  // ...
};

// === Applied Game Objects ===
const applied = [
  { id: "pf2e:equipment:longsword-plus-1", /* ... */ },
  { id: "pf2e:feats:power-attack", /* ... */ },
  // ...
];

// === Instantiate ===
export function create(EngineInstance) {
  const instance = new EngineInstance(registry);
  instance.loadBase(base);
  for (const obj of applied) {
    instance.apply(obj);
  }
  return instance;
}
```

This file can be loaded in a browser with a `<script>` tag, imported as an ES module, or run in any JS runtime that provides the `EngineInstance` class.

## Character Save Format (JSON)

When saving a character's current state (not standalone):

```json
{
  "engine_version": "0.x",
  "saved_at": "2026-03-23T00:00:00Z",
  "base": {
    "id": "character:valeros",
    "name": "Valeros",
    "type": "character",
    "nodes": {}
  },
  "applied": [
    "pf2e:equipment:longsword-plus-1",
    "pf2e:feats:power-attack",
    "pf2e:class:fighter:10"
  ],
  "state": {
    "frightened_value": 2,
    "heroism_active": 1
  },
  "resolved": {
    "ac": 25,
    "attack_modifier": 18,
    "hp_max": 108
  }
}
```

`applied` is a list of game object IDs — the registry provides the full definitions. `state` captures mutable node values (condition values, toggles). `resolved` is a snapshot for display without re-resolution (stale if applied changes).
