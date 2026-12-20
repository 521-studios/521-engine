# Transparency & GM Authority

## Core Principle

Every computed value in the engine is a visible, auditable stack of modifiers. This is not a debugging feature — it is the primary user-facing value proposition. The entire architecture exists so that at any moment, anyone can ask "why is this number what it is?" and get a complete answer.

This was the founding motivation behind CDOM and PSRD-Engine. It carries forward as a first-class design requirement, not an afterthought.

## Transparency: explain()

Every resolved node supports `explain()`, which returns the full breakdown:

```
Armor Class: 40
  base:                         10
  + ability (dex_mod):           3   ← Ancient Red Dragon
  + inherent:                   29   ← Ancient Red Dragon
  - status (frightened):        -2   ← Frightened 2 (from Bard's Dirge of Doom)
  ─────────────────────────────────
  = 40
```

```
Acrobatics: +28
  base:                          0
  + ability (dex_mod):           3   ← Ancient Red Dragon
  + inherent:                   27   ← Ancient Red Dragon
  - status (frightened):        -2   ← Frightened 2 (from Bard's Dirge of Doom)
  ─────────────────────────────────
  = +28
```

Every modifier shows:
- Its value
- Its bonus type (for stacking context)
- Its source (which game object contributed it)
- Whether it's active or suppressed by stacking

When a typed bonus is suppressed (e.g., a +1 item bonus doesn't stack with an existing +2 item bonus), the explain output shows it with its reason:

```
Attack Bonus: +39
  base:                          0
  + ability (str_mod):           9   ← Ancient Red Dragon
  + inherent:                   28   ← Ancient Red Dragon
  + item:                        2   ← +2 Striking Rune
  + item:                        1   ← Bracelet of Strikes  [SUPPRESSED: lower item bonus]
  ─────────────────────────────────
  = +39
```

This is how you answer:
- "Why isn't this number higher?" → look at the stack, see what's suppressed or missing
- "Why did this go up?" → a new modifier appeared, see its source
- "Why did this go down?" → a penalty was applied or a bonus was removed
- "These two bonuses should stack, why don't they?" → they're the same type, the system shows you that

## GM Authority: Ad-Hoc Modifiers

GMs need to be able to override anything, at any time, with no ceremony. The engine supports this by treating GM overrides as game objects — they participate in the same system as everything else.

A GM override has a fixed, declarative schema: each effect is `{target, value, bonus_type}`, optionally with one of the simple ops from [doc 02](02-game-objects.md#ops). Nothing a GM types is ever run as code (doc 06). Stored as a `Mod`, an override gets its own `id` (a ULID) every time it's applied, so two "+2 AC" overrides on the same creature are two entries that can be removed separately. The `gm_override` kind name below is provisional until ContentRef defines it (hzg8/kdv8).

### Simple Override

"You get +3 to Stealth from the shadow cloak":

```javascript
{
  "id": "gm:adhoc:shadow-cloak",
  "name": "Shadow Cloak (GM)",
  "type": "gm_override",
  "effects": [
    { "target": "skills.stealth", "value": 3, "bonus_type": "item" }
  ]
}
```

### Untyped Override

"Just add +2 to your AC, I don't care about the rules":

```javascript
{
  "id": "gm:adhoc:ac-bump",
  "name": "+2 AC (GM)",
  "type": "gm_override",
  "effects": [
    { "target": "ac", "value": 2, "bonus_type": "untyped" }
  ]
}
```

Untyped always stacks. The GM doesn't need to understand bonus types to use the system.

### Multi-Target Override

"You're blessed — +1 to all saves":

```javascript
{
  "id": "gm:adhoc:blessing",
  "name": "GM Blessing",
  "type": "gm_override",
  "effects": [
    { "target": "saving_throws.*", "value": 1, "bonus_type": "untyped" }
  ]
}
```

### Override Properties

GM overrides are game objects, so they:
- Show up in `explain()` — players can see them, no hidden math
- Participate in stacking — the GM can choose whether their bonus is typed (respects stacking) or untyped (always stacks)
- Can be added, modified, or removed at any time
- Can target any node, including ones created by other game objects
- Can't carry compute or condition logic. A GM who wants level scaling picks a vetted registry object that already does it
- Persist in `modifications` like any other applied object, as provenance
- Are included in the cached `json`, so an override reaches a released item or stat block

### The GM Never Fights the System

The worst outcome is a GM wanting to do something and the system saying "no" or making it hard. In this engine:
- Every node is targetable
- Untyped bonuses always stack
- No permission model on who can create game objects
- The session layer lets the GM apply effects to any instance

If the system's stacking rules produce a result the GM disagrees with, they can override it with an untyped modifier. The system is a tool, not a referee.

## Implications for UI

The lets-roll frontend should surface `explain()` directly. When a player or GM taps/clicks on any number on a character sheet or stat block, they see the full modifier stack. This is the primary interaction model — not a hidden debug panel, but the normal way you look at your character's stats.

This means the engine API needs to serve explain data efficiently, not just final values. The `getAll()` response should optionally include modifier breakdowns, and individual node queries should always support explain.
