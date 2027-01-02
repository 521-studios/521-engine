# 521-Engine: Architecture Overview

## What This Is

A portable, DAG-based game engine for tabletop RPGs. Game objects (characters, monsters, equipment, spells, conditions) are JSON data. Declarative effects cover most rules; the rest reference vetted compute modules built at build time (doc 06). The engine resolves the DAG to produce computed state.

## Design Principles

1. **Game objects are their rules.** A sword carries its own resolution logic. The engine provides infrastructure, not game knowledge.
2. **Declarative data, real code for logic.** Structure is JSON. Behavior is JavaScript. No DSLs, no token grammars, no fake languages.
3. **Functional resolution.** No mutation. State is a pure function of base data + applied game objects. Remove something? Recompute from scratch.
4. **Portable.** The reference engine is pure JS with zero dependencies. Any host that provides a JS runtime can run it: browser natively, Go via embedded interpreter, Rust, Python, whatever.
5. **Isolated instances.** Each game object gets its own engine instance and DAG. Cross-instance interaction goes through a controlled session layer.
6. **Minimal dependencies.** Zero runtime dependencies in the engine. Node built-in test runner for tests. That's it.

## Layers

```
┌─────────────────────────────────────────────────┐
│  Session                                        │
│  Manages multiple engine instances,             │
│  mediates cross-instance effects (auras,        │
│  party buffs, environmental conditions)         │
├─────────────────────────────────────────────────┤
│  Engine Instance                                │
│  One per game object (character, monster, etc.) │
│  Owns a DAG, resolves it, exposes state         │
├─────────────────────────────────────────────────┤
│  DAG Resolver                                   │
│  Topological sort, node resolution,             │
│  stacking rules, slot management                │
├─────────────────────────────────────────────────┤
│  Game Objects                                   │
│  JSON + JS functions. Feats, spells, equipment, │
│  conditions, templates, class features, etc.    │
│  Declare nodes, slots, edges, modifiers.        │
├─────────────────────────────────────────────────┤
│  Hydration / Serialization                      │
│  JSON ↔ live objects. Function strings ↔        │
│  callable functions. Import/export.             │
└─────────────────────────────────────────────────┘
```

## Host Model

The engine is pure JavaScript. Hosts provide:

| Concern | Browser | Go Server | Other |
|---------|---------|-----------|-------|
| JS Runtime | Native | goja | Embedded interpreter |
| Persistence | localStorage / IndexedDB | PostgreSQL / S3 | Whatever |
| HTTP API | N/A | Net/http or chi | Whatever |
| Multi-instance | In-memory | In-memory per request | Whatever |

The Go server doesn't reimplement the engine in Go. It embeds the JS engine and calls into it. The Go layer is thin: HTTP, persistence, auth, integration with existing pfsrd2-data-api infrastructure.

### On a server

Devon, 2026-12-31: no JavaScript infrastructure on servers; the engine inside Go is fine. So on a server the engine runs only in [goja](https://github.com/dop251/goja), an interpreter written in Go, never in Node. Node is for building and testing. These keep it acceptable, and a change must not break them:

- **No packages.** `package.json` has no dependencies, and the engine is vendored as one file.
- **No network, files, environment or processes.** goja has none of these, and no host may add them.
- **JSON in, JSON out.** The engine can call only the functions its host passes in, such as `resolveSpell`, `resolveRecord` and `warn`. The host does the lookup and checks what was asked for. One that does more needs 521-architect's agreement.
- **What people write is data, never code.** There's no `eval` or `new Function` (`no-eval.test.js`).
- **The host sets the limits:** a new runtime for each call, a time limit, and a cap on the call stack, since goja has none of its own.

The rule for every repo is in 521-architect's `docs/standards/engineering-standards.md`, "No Node or npm on servers".

## Relationship to Existing Systems

```
pfsrd2-data (JSON)
    │
    ▼
pfsrd2-parser (Python) ──► 521-engine game objects (JSON+JS)
    │                           │
    ▼                           ▼
pfsrd2-data-api (Go) ◄──── 521-engine (JS, embedded in Go)
    │                           │
    ▼                           ▼
lets-roll (Rails+React) ── 521-engine (JS, in browser)
```

This was the plan. Today the browser copy runs in Monster Lab and Encounter Builder, and Let's Roll runs no engine code ([lane document](../LANE.md)).

The existing pfsrd2-data provides the raw game content. The engine consumes that content by wrapping it in game objects that add resolution logic. The API can serve both raw data (current behavior) and resolved state (new capability).

## What the Engine Does NOT Do

- **Rendering / UI.** The engine produces state. How you display it is your problem.
- **Networking.** The engine is synchronous and local. Session sync across clients is the host's responsibility.
- **Persistence.** The engine serializes to JSON. Where you put that JSON is your problem.
- **Game system rules.** PF2e stacking rules, condition logic, etc. are game objects loaded into the engine, not hardcoded in it. The engine is system-agnostic.
