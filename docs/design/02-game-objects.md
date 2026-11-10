# Game Object Format

## Overview

A game object is the universal unit of content in 521-engine. Everything is a game object: a character, a monster, a longsword, a feat, a spell, a condition, a class feature, a rule (like "status bonuses don't stack"). Game objects are JSON with embedded JavaScript function bodies.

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
    "game_id": "abc123..."               // pfsrd2-data game_id if applicable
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
      "compute": "({ graph, self }) => self.rank >= 6 ? 2 : 1",  // ...JS function body
      "bonus_type": "status",             // For stacking resolution
      "condition": "({ graph }) => graph.resolve('heroism_active') > 0"
    },
    {
      "target": "saving_throws.*",        // Wildcard — applies to all saving throw nodes
      "value": 1,
      "bonus_type": "status",
      "condition": "({ graph }) => graph.resolve('heroism_active') > 0"
    },
    {
      "target": "skill_checks.*",
      "value": 1,
      "bonus_type": "status",
      "condition": "({ graph }) => graph.resolve('heroism_active') > 0"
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
| `value` | number/string | Static value. Mutually exclusive with `compute`. |
| `compute` | string | JS function body (as string). Receives `{ graph, self, source }`. Mutually exclusive with `value`. |
| `bonus_type` | string | Stacking type (status, circumstance, item, untyped, etc.). |
| `condition` | string | JS function body. If present, effect only applies when this returns truthy. |

### Dependencies

| Field | Type | Description |
|-------|------|-------------|
| `requires` | string[] | IDs of game objects that must be loaded before this one. |

## Function Signatures

All embedded JS functions receive a context object:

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
2. For each `compute` and `condition` string, compile to a callable function
3. Register nodes and slots in the DAG
4. Wire effects as edges

On save to JSON:
1. Convert live functions back to their source strings
2. Serialize the full object

On export to standalone JS file:
1. Collect the game object and all its `requires` dependencies (transitive)
2. Emit as a self-contained JS module with all function bodies inline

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

```javascript
{
  "id": "pf2e:conditions:frightened",
  "name": "Frightened",
  "type": "condition",
  "nodes": {
    "frightened_value": {
      "type": "number",
      "default": 0,
      "min": 0,
      "max": 4
    }
  },
  "effects": [
    {
      "target": "check_modifier.*",
      "compute": "({ graph }) => -graph.resolve('frightened_value')",
      "bonus_type": "status",
      "condition": "({ graph }) => graph.resolve('frightened_value') > 0"
    },
    {
      "target": "dc_modifier.*",
      "compute": "({ graph }) => -graph.resolve('frightened_value')",
      "bonus_type": "status",
      "condition": "({ graph }) => graph.resolve('frightened_value') > 0"
    }
  ]
}
```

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
