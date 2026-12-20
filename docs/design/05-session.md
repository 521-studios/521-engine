# Session Layer

## Overview

A session is a container for multiple engine instances that need to interact. An encounter with 4 PCs and 3 monsters is a session with 7 engine instances. The session mediates cross-instance effects.

**A Session is optional.** A consumer that only needs one creature's numbers uses a single engine instance and never creates a Session. Encounter Builder works this way.

## Why Sessions Exist

Engine instances are deliberately isolated — they don't know about each other. But game mechanics require interaction:

- A bard's Inspire Courage affects all allies
- A dragon's Frightful Presence imposes conditions on nearby creatures
- An aura grants bonuses to adjacent allies
- Environmental effects (difficult terrain, darkness) affect everyone

The session layer bridges instances without breaking their isolation.

## Model

```javascript
class Session {
  constructor(registry)

  // Instance management
  addInstance(id, engineInstance)      // Add a character/monster to the session
  removeInstance(id)                   // Remove from session
  getInstance(id)                     // Get by ID
  listInstances()                     // All instance IDs

  // Cross-instance effects
  applyTo(targetIds, gameObject)      // Apply a game object to specific instances
  applyToAll(gameObject)              // Apply to every instance
  removeFrom(targetIds, gameObjectId) // Remove from specific instances
  removeFromAll(gameObjectId)         // Remove from all

  // Batch resolution
  resolveAll()                        // Re-resolve all instances

  // Serialization
  toJSON()
  static fromJSON(json, registry)
}
```

## Cross-Instance Effects

When a bard casts Inspire Courage, the session:

1. The bard's instance gets the spell applied (tracks duration, action cost, etc.)
2. The session applies the buff game object to each ally instance
3. Each ally's DAG independently resolves the incoming modifier
4. When the spell ends, the session removes the buff from all allies

The buff is the same game object applied to multiple instances. Each instance resolves it independently — if one ally is immune to mental effects, their condition function returns false and the modifier is inactive in their DAG. The session doesn't need to know about immunity rules.

## Session vs. Instance Boundary

| Concern | Instance | Session |
|---------|----------|---------|
| "What is my AC?" | Yes | No |
| "Apply Heroism to myself" | Yes | No |
| "Apply Inspire Courage to all allies" | No | Yes |
| "Who is within 30 feet of the dragon?" | No | Yes (spatial) |
| "Does this bonus stack with my existing bonus?" | Yes | No |
| "Track initiative order" | No | Yes |
| "Resolve my frightened condition" | Yes | No |
| "End of round: reduce all frightened values by 1" | No | Yes (orchestration) |

## Play-time state

Conditions, HP and initiative are play-time state, not content. lets-roll runs live combat (Devon, 2026-11-10) and stores a creature's conditions in `encounter_monsters.combat_mods`, a list in the ContentRef `Mod` shape:

```json
{ "kind": "condition", "id": "01JD…", "params": { "game_id": "…", "version": "1.3", "value": 2 }, "v": 1 }
```

The engine resolves `[...content_ref.modifications, ...combat_mods]` in one pass, so explain() shows the condition next to the template and item effects. Conditions never enter `content_ref.modifications`, so a released snapshot never carries them. A condition at value 0 is removed, not stored.

## Future: Spatial Awareness

Sessions may eventually track spatial relationships (distance, adjacency) for aura effects and range-dependent modifiers. This is out of scope for v1 but the session layer is where it would live.
