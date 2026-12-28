# Game Object Format

## Overview

A game object is the universal unit of content in 521-engine. Everything is a game object: a character, a monster, a longsword, a feat, a spell, a condition, a class feature, a rule (like "status bonuses don't stack"). Game objects are plain JSON. Effects are declarative; rule logic that can't be declarative lives in vetted registry modules, built at build time and referenced by content-hashed id ([doc 06](06-hydration-serialization.md#security-model-devon-2026-11-10)). No string in a game object is ever run as code.

## Structure

```javascript
{
  // === Identity ===
  "id": "pf2e:spells:heroism",           // Namespaced identifier
  "name": "Heroism",
  "type": "spell",                        // Content type
  "tags": ["mental", "tradition:occult", "tradition:divine", "rank:3"],
  "source": {                             // Provenance
    "book": "Player Core",
    "page": 330,
    "game_id": "abc123..."               // pfsrd2-data game_id if applicable (see note below)
  },

  // === Graph Declarations ===
  "nodes": {                              // Nodes this object introduces to the DAG
    "heroism_active": {
      "type": "number",
      "default": 0
    }
  },

  "slots": {                              // Open slots other objects can attach to
    "heightened_bonus": {
      "type": "number",
      "description": "Additional bonus from heightening"
    }
  },

  // === Effects ===
  "effects": [
    {
      "target": "attack_modifier",        // Node to modify (can be a path)
      "value": 1,                         // Static value, or...
      "compute": "cmp:9f2c41d07a3b",      // ...content-hashed id of a vetted registry module
      "bonus_type": "status",             // For stacking resolution
      "condition": "cmp:4be07d55c1a9"     // Also a module id: heroism_active > 0
    },
    {
      "target": "saving_throws.*",        // Wildcard — applies to all saving throw nodes
      "value": 1,
      "bonus_type": "status",
      "condition": "cmp:4be07d55c1a9"
    },
    {
      "target": "skill_checks.*",
      "value": 1,
      "bonus_type": "status",
      "condition": "cmp:4be07d55c1a9"
    }
  ],

  // === Dependencies ===
  "requires": [                           // Other game objects this depends on
    "pf2e:rules:status-bonus-stacking"
  ],

  // === Metadata ===
  "schema_version": "1.0",
  "engine_version": "0.x"
}
```

## Field Reference

### Identity

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `id` | string | yes | Namespaced unique identifier |
| `name` | string | yes | Display name |
| `type` | string | yes | Content type (spell, feat, equipment, condition, rule, etc.) |
| `tags` | string[] | no | Searchable tags, traits, categories |
| `source` | object | no | Publication provenance |

`source.game_id` is content-addressed (an MD5 of the citation), so it reconciles across data sources. Entries the parser gives no game_id (monsters/npcs and a few other types) get an indexer fallback id, `<game-obj>:<aonid>` or a file path. A fallback id is unique but not content-addressed: never reconcile across sources on it.

### Graph Declarations

| Field | Type | Description |
|-------|------|-------------|
| `nodes` | object | New DAG nodes this object introduces. Keys are node names, values define type and default. |
| `slots` | object | Open attachment points. Other game objects can target these slots to extend the graph. Slots are nodes that explicitly advertise "things can plug in here." |

### Effects

An effect is a modifier applied to a target node. Effects are the edges of the DAG.

| Field | Type | Description |
|-------|------|-------------|
| `target` | string | Node path to modify. Supports `*` wildcards. |
| `where` | object | Optional. Applies the effect only to target nodes whose `data` has every one of these key/value pairs, e.g. `{ "attribute": "str" }`. A node's `data` holds facts about it, such as the attribute it is built on. A data value that is an array matches when it includes the value: `{ "traits": "agile" }` reaches a Strike whose `traits` include agile. |
| `op` | string | What the effect does to the target. Defaults to `add`. See below. |
| `value` | number/string/array | Static value. Exactly one of `value`, `from` and `compute`. |
| `from` | string | Read another node's resolved value as this effect's value. |
| `compute` | string | Content-hashed id (`cmp:<hash>`) of a vetted registry module, a pure function of `{ graph, self, source }`. Registry content only: GM-authored objects can't use it. |
| `bonus_type` | string | Stacking type: status, circumstance, item, inherent, untyped, etc. Untyped and unknown types always sum; the others follow the stacking rules registered for the system. |
| `condition` | string | Module id, like `compute`. If present, the effect applies only when it returns truthy. |
| `against` | string | Optional, on an `add`, or on a damage `append` (fc82.21: the component counts only in that situation, [doc 13](13-damage.md)). Labels compare trimmed and ignoring case. A situational effect: it applies only against the attackers or effects the label names (`"ranged attacks"`, `"the flanker"`, `"magic"`), which the instance never knows. It never counts in the node's value; `explain()` lists the node's value in each situation (sfc6.3). The label is for the host to show as it is. |
| `situation` | string | Optional, on an `add` (or an `append`, below). As `against`, for a place or a moment rather than a foe (`"in forests"`): it never counts in the value, and a host prints it as written, with no "vs.". An effect has `against` or `situation`, not both; `explain().situational` marks such an entry `situation: true`. |

#### Ops

Templates such as Elite and Weak change more than numbers: the name, strike damage, lists of traits. So effects can edit strings, lists and dice, not only add.

| `op` | Target type | Meaning |
|------|-------------|---------|
| `add` | number | Typed modifier; stacks by `bonus_type`. The default. |
| `set` | any | Replace the value. |
| `prefix` / `suffix` | string | Prepend or append text (e.g. `"Elite "`). |
| `append` / `remove` | array | Add or remove list members (traits, immunities). On a damage node, `append` adds a component ([doc 13](13-damage.md#how-effects-change-damage)). |

Numeric `add` stacking is order-independent. `set`, string, list and dice ops apply in the order the objects were applied, and the last `set` wins. `explain()` lists every op, including overwritten ones, with its source. `add`, `set` and damage `append` are built; the other ops are designed but not built yet. Damage uses these same ops on its component nodes ([doc 13](13-damage.md)).

### Dependencies

| Field | Type | Description |
|-------|------|-------------|
| `requires` | string[] | IDs of game objects that must be loaded before this one. |

## Function Signatures

A registry compute module's source is reviewed and built at build time (doc 06). Its exported function receives a context object and must be pure: no `Date`, `Math.random` or I/O.

```javascript
// compute function — calculates the modifier value
({ graph, self, source }) => {
  // graph  — the DAG instance, can resolve other nodes
  // self   — this effect's metadata
  // source — the game object this effect belongs to
  return 2;
}

// condition function — determines if effect is active
({ graph, self, source }) => {
  return graph.resolve('some_node') > 0;
}
```

## Hydration

On load from JSON:
1. Parse the JSON
2. Check that every `compute` and `condition` id names a loaded registry module (unknown id: error)
3. Register nodes and slots in the DAG
4. Wire effects as edges

Nothing is compiled, so saving is just serializing the object. A standalone export collects the object and its transitive `requires` and imports the built modules by hash. Details in [doc 06](06-hydration-serialization.md).

## Examples

### Simple Equipment

```javascript
{
  "id": "pf2e:equipment:longsword-plus-1",
  "name": "+1 Longsword",
  "type": "equipment",
  "tags": ["weapon", "martial", "sword"],
  "effects": [
    {
      "target": "attack_modifier",
      "value": 1,
      "bonus_type": "item"
    }
  ]
}
```

### Condition with Value

`condition('frightened', 2)` in `pf2e/conditions.js` returns this object. Each value has its own object with literal penalties, so the penalties need no compute module. Drained's max-HP loss is the one compute (below):

```javascript
{
  "id": "pf2e:condition:frightened",
  "name": "Frightened 2",
  "type": "condition",
  "effects": [
    { "target": "ac", "value": -2, "bonus_type": "status" },
    { "target": "perception", "value": -2, "bonus_type": "status" },
    { "target": "saving_throws.*", "value": -2, "bonus_type": "status" },
    { "target": "skills.*", "value": -2, "bonus_type": "status" },
    { "target": "attacks.*.bonus", "value": -2, "bonus_type": "status" }
  ]
}
```

Clumsy, Enfeebled, Stupefied and Drained add `where: { attribute }` to each effect, so it reaches only the checks built on that attribute. Only Drained has a value node (`conditions.drained`), which its max-HP compute module reads. Binary conditions (Off-Guard, Prone and others) add a `conditions.<key>` node whose `data.note` gives the rules that change no number. The full list is in [doc 07](07-pf2e-integration.md).

Which creature is frightened, and at what value, is play-time state held by the host (lets-roll's `combat_mods`), not part of the creature's game object; see [doc 05](05-session.md#play-time-state).

### Rule (System Mechanic)

```javascript
{
  "id": "pf2e:rules:status-bonus-stacking",
  "name": "Status Bonus Stacking",
  "type": "rule",
  "tags": ["core", "stacking"],
  "meta": {
    "stacking_rule": {
      "bonus_type": "status",
      "resolution": "highest"
    }
  }
}
```
