# DAG Resolver

## Overview

The DAG (Directed Acyclic Graph) is the core data structure of the engine. Each engine instance owns one DAG. Nodes are resolvable values. Edges are effects (modifiers) that flow into nodes. Resolution walks the graph in topological order, computing each node's final value from its base + all incoming modifiers after stacking rules are applied.

## Concepts

### Node

A named value in the graph. Has a type, a default/base value, and zero or more incoming modifiers.

```javascript
{
  name: "ac",
  type: "number",          // number, string, list, set, boolean
  base: 10,                // default value before modifiers
  modifiers: [],           // incoming effects
  dependents: [],          // nodes that depend on this one (outgoing edges)
  dependencies: [],        // nodes this depends on (for compute functions)
  resolved: null,          // cached resolved value (invalidated on change)
  owner: "pf2e:ancestry:elf"  // game object that created this node
}
```

### Slot

A slot is a node that explicitly advertises extensibility. Structurally identical to a node, but semantically it signals "other game objects should attach here."

Example: a character's `attack_modifier` node is a slot. A weapon, a feat, and a spell can all attach modifiers to it without knowing about each other.

Slots can also be **created dynamically** by game objects. A class feature might create a `ki_pool` slot that monk feats then target.

### Edge (Modifier)

An edge flows from a source game object into a target node.

```javascript
{
  source_id: "pf2e:spells:heroism",   // game object providing this modifier
  target: "attack_modifier",           // node being modified
  value: null,                         // static value (if no compute)
  compute: fn,                         // live function (if dynamic)
  bonus_type: "status",                // stacking type
  condition: fn,                       // guard function (may be null)
  active: true                         // resolved condition result (cached)
}
```

## Resolution Algorithm

### 1. Topological Sort

Before resolution, sort all nodes so that dependencies are resolved before dependents. Detect cycles and throw — a cycle is always a bug in the game data, never valid.

### 2. Node Resolution

For each node in topological order:

```
resolve(node):
  1. Collect all incoming modifiers where condition is met (active = true)
  2. For each active modifier:
     - If it has a compute function, evaluate it to get the value
     - Otherwise use the static value
  3. Apply stacking rules to the collected (value, bonus_type) pairs
  4. Combine with the node's base value
  5. If the node's data has a min, raise the result to the floor (see below)
  6. Cache the result
  7. Return
```

**Floor (`data.min`).** A node whose data has a number `min` can't be taken below it by penalties: the floor is `min`, or the node's value before penalties (its base or set value plus kept bonuses) if that is lower, so a node that starts below `min` stays where it is. When the floor raises the result, explain() adds a kept line `{ source: 'data.min', op: 'floor', value, reason }` for the difference, so resolved is still the base plus the kept lines. The core knows no game's floors: PF2e sets `min: 5` on speed nodes (no penalty takes a Speed below 5 feet).

### 3. Stacking Rules

Stacking rules are themselves game objects (type: "rule"). The engine ships with no built-in stacking logic. A PF2e ruleset would load:

```
- Status bonuses: highest wins
- Circumstance bonuses: highest wins
- Item bonuses: highest wins
- Status penalties: lowest (most negative) wins
- Circumstance penalties: lowest wins
- Untyped bonuses: all stack (sum)
- Untyped penalties: all stack (sum)
```

The resolver looks up the stacking rule for each bonus_type and applies it:

```
stack(modifiers):
  group by bonus_type
  for each group:
    if stacking_rule[bonus_type] == "highest":
      keep max(group) for positives
      keep min(group) for negatives
    if stacking_rule[bonus_type] == "sum":
      keep sum(group)
    if no rule defined:
      default to "sum" (all stack)
  return sum of all kept values
```

### 4. Invalidation

When a game object is added or removed from an engine instance, the entire DAG is re-resolved. No incremental invalidation in v1 — the graph should be small enough (hundreds of nodes, not thousands) that full recomputation is fast.

Future optimization: dirty-flag nodes whose inputs changed and only re-resolve the affected subgraph.

## Wildcard Targeting

Effects can target `"saving_throws.*"` or `"skill_checks.*"`. On application:

The modifier is stored once with its pattern. When a node resolves, it collects every modifier whose target equals its name or matches it as a pattern, so nodes added later are covered.

`*` matches exactly one non-empty dot-separated segment: `attacks.*.bonus` matches `attacks.jaws.bonus` but not `attacks.jaws.damage.0.flat`. Nothing else in a target is special. A pattern that matches no node adds nothing. `removeNode` drops modifiers aimed at that exact name but keeps pattern modifiers, which still apply to the nodes that remain. `explain()` gives a wildcard modifier a `target` field holding the pattern, so a breakdown shows where it came from.

## Dynamic Graph Modification

Game objects can:
- **Add nodes** — introduce new values to the graph
- **Add slots** — advertise extension points
- **Add edges** — apply modifiers to existing nodes
- **Add nodes that depend on other nodes** — compute functions reference other node values

When a game object is removed, all nodes and edges it owns are removed, and the graph is re-resolved.

## API

```javascript
class DAG {
  // Node management
  addNode(name, { base, pointer, data })  // data: facts a modifier's where selects on, e.g. { attribute: 'str' },
                              // and min, a floor penalties can't take it below (Node Resolution);
                              // fold: 'rank' makes it a proficiency rank, folded level by level (doc 14 §3)
                              // refuses a damage node's name or one of its numbers
  addDamage(name, { pointer, components })  // damage components; count, die and flat become number nodes (doc 13)
  removeNode(name)            // a damage node goes with its count, die and flat nodes; one of those alone throws
  hasNode(name)
  getNode(name)

  // Edge management
  addModifier(modifier)       // exactly one of value, from (a node name) or compute (a function of { graph, args });
                              // explain() lists the nodes a compute read; only a compute may read a list (its entries). op 'set' replaces the base:
                              // the last set added wins, and add modifiers stack on top of it.
                              // where: { key: value } applies it only to target nodes whose data matches.
                              // against or situation: 'label' (an add, or an append, fc82.21) makes it situational:
                              // never in resolve(), see explain() and view()
                              // op 'append' on a damage node adds a component (doc 13)
                              // ops 'rank' (value 0-4) and 'increase' only on a rank node; level: when it counts (doc 14 §3)
  removeModifiersBySource(sourceId)

  // Game objects
  load(gameObject, registry, { app, level })  // its stacking rules, nodes, damage nodes and effects; compute ids resolve via the registry.
                              // app: sources become <id>@<app> and {app} in names is filled; level: the application's (doc 14 §1, §3).
                              // All or nothing; throws on a node that exists or a conflicting stacking rule

  // Resolution
  resolve(name)               // resolve a single node, returning its value; throws for a damage node, and with a code
                              // ('cycle', 'missing_node', 'unknown_node') when it can't (doc 14 §5)
  explain(name)               // a node's base, data, modifiers (with any where; a data.min floor is a line of its own) and resolved value;
                              // with situational modifiers, situational: [{ against, situation?, resolved, modifiers }], one
                              // per switch (sorted; a label compares trimmed and ignoring case, spelled as the first source
                              // in sorted order writes it; against and situation with one label are two): the node's own
                              // modifiers and that switch's, stacked together, so a situational
                              // status bonus and one that always applies count once. A node reading another reads its value.
                              // a damage node's formula and components
  resolveAll()                // resolve the entire graph
  view([{ against } | { situation }])  // fc82.21: a read-only view with those switches on, its own memo; same nodes and
                              // modifiers. A keyed line or appended component counts while its key is on, through the one
                              // total, so stacking is right; from and compute reads go through the view. Its situational()
                              // lists only the keys that are off, on top of what's on; parts() includes lines that are on.
                              // With nothing on it equals the graph. Make another after the graph changes.
  getResolved()               // return all resolved values as a plain object

  // Stacking rules
  registerStackingRule(bonusType, strategy)

  // Introspection
  getDependencies(name)       // what does this node depend on?
  getDependents(name)         // what depends on this node?
  getModifiers(name)          // what modifiers target this node?
  topologicalOrder()          // current sort order
  validate()                  // check for cycles, missing dependencies
}
```
