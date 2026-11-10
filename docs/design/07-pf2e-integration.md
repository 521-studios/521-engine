# PF2e Integration

## Overview

The engine is system-agnostic. This document describes how Pathfinder 2nd Edition rules map onto the engine's primitives, and how the existing pfsrd2-data pipeline feeds into it.

## PF2e Stacking Rules as Game Objects

PF2e has a clean bonus type system. Each type is a rule game object:

```javascript
// These are loaded as foundational rules before any character content
const pf2eStackingRules = [
  { id: "pf2e:rules:stacking:status",        bonus_type: "status",        resolution: "highest" },
  { id: "pf2e:rules:stacking:circumstance",   bonus_type: "circumstance",  resolution: "highest" },
  { id: "pf2e:rules:stacking:item",           bonus_type: "item",          resolution: "highest" },
  { id: "pf2e:rules:stacking:untyped",        bonus_type: "untyped",       resolution: "sum" },
  { id: "pf2e:rules:stacking:proficiency",    bonus_type: "proficiency",   resolution: "highest" },
  { id: "pf2e:rules:stacking:ability",        bonus_type: "ability",       resolution: "highest" },
  // Penalties
  { id: "pf2e:rules:stacking:status-penalty", bonus_type: "status",        sign: "negative", resolution: "lowest" },
  { id: "pf2e:rules:stacking:circ-penalty",   bonus_type: "circumstance",  sign: "negative", resolution: "lowest" },
  { id: "pf2e:rules:stacking:untyped-penalty",bonus_type: "untyped",       sign: "negative", resolution: "sum" },
];
```

## PF2e Base Character as a Game Object

A PF2e character's base is a game object declaring all the standard nodes and slots:

```javascript
{
  id: "pf2e:base:character",
  name: "PF2e Character Base",
  type: "base",
  nodes: {
    // Ability scores
    "abilities.strength":     { type: "number", base: 10 },
    "abilities.dexterity":    { type: "number", base: 10 },
    "abilities.constitution": { type: "number", base: 10 },
    "abilities.intelligence": { type: "number", base: 10 },
    "abilities.wisdom":       { type: "number", base: 10 },
    "abilities.charisma":     { type: "number", base: 10 },

    // Derived ability modifiers
    "abilities.str_mod": {
      type: "number",
      compute: "({ graph }) => Math.floor((graph.resolve('abilities.strength') - 10) / 2)"
    },
    // ... other ability mods

    // Defenses
    "ac":             { type: "number", base: 10 },
    "saving_throws.fortitude": { type: "number", base: 0 },
    "saving_throws.reflex":    { type: "number", base: 0 },
    "saving_throws.will":      { type: "number", base: 0 },
    "hp_max":         { type: "number", base: 0 },
    "hp_current":     { type: "number" },

    // Offense
    "attack_modifier":  { type: "number", base: 0 },
    "damage_modifier":  { type: "number", base: 0 },
    "class_dc":         { type: "number", base: 10 },

    // Skills
    "skill_checks.acrobatics":   { type: "number", base: 0 },
    "skill_checks.arcana":       { type: "number", base: 0 },
    "skill_checks.athletics":    { type: "number", base: 0 },
    // ... all skills

    // Perception
    "perception":       { type: "number", base: 0 },

    // Speed
    "speed.land":       { type: "number", base: 25 },

    // Proficiencies (0=untrained, 2=trained, 4=expert, 6=master, 8=legendary)
    "proficiency.unarmed":       { type: "number", base: 0 },
    "proficiency.simple":        { type: "number", base: 0 },
    "proficiency.martial":       { type: "number", base: 0 },
    "proficiency.unarmored":     { type: "number", base: 0 },
    "proficiency.light_armor":   { type: "number", base: 0 },
    "proficiency.medium_armor":  { type: "number", base: 0 },
    "proficiency.heavy_armor":   { type: "number", base: 0 },
    "proficiency.fortitude":     { type: "number", base: 0 },
    "proficiency.reflex":        { type: "number", base: 0 },
    "proficiency.will":          { type: "number", base: 0 },
    "proficiency.perception":    { type: "number", base: 0 },

    // Level
    "level":            { type: "number", base: 1 },

    // Collections
    "traits":           { type: "set", base: [] },
    "languages":        { type: "set", base: [] },
    "senses":           { type: "set", base: [] },
    "immunities":       { type: "set", base: [] },
    "resistances":      { type: "list", base: [] },
    "weaknesses":       { type: "list", base: [] },
    "speeds":           { type: "list", base: [] }
  },

  slots: {
    // Open slots for class features, ancestry features, etc.
    "class_features":   { type: "list" },
    "ancestry_features":{ type: "list" },
    "feats":            { type: "list" },
    "equipment":        { type: "list" },
    "spells_known":     { type: "list" },
    "conditions":       { type: "list" },
    "actions":          { type: "list" }
  }
}
```

## Mapping pfsrd2-data Content to Game Objects

The existing pfsrd2-data JSON contains rich structured content. Converting it to 521-engine game objects means adding resolution logic.

### Creatures → Engine Game Objects

A pfsrd2-data creature JSON has a `stat_block` with AC, HP, attacks, etc. as static values. The engine game object wraps this with nodes and slots so templates, conditions, and buffs can modify it:

```
pfsrd2-data creature JSON
    ↓ (converter)
521-engine game object:
  - Base nodes populated from stat_block values
  - Slots for conditions, templates, equipment
  - Abilities as game objects with compute functions
  - Attacks as sub-objects with their own modifier nodes
```

### Equipment → Engine Game Objects

pfsrd2-data equipment has `stat_block.offense` (for weapons) or `stat_block.defense` (for armor) with static bonuses. The engine game object expresses those as effects:

```
pfsrd2-data equipment JSON (e.g., +1 striking longsword)
    ↓ (converter)
521-engine game object:
  - effects: [{ target: "attack_modifier", value: 1, bonus_type: "item" }]
  - nodes for weapon-specific state (damage dice, traits, etc.)
```

### Conditions → Engine Game Objects

pfsrd2-data conditions have descriptive text. The engine game object adds the mechanical effects:

```
pfsrd2-data condition JSON (e.g., Frightened)
    ↓ (converter + manual rules authoring)
521-engine game object:
  - nodes: { frightened_value: { type: "number", min: 0, max: 4 } }
  - effects: penalties to checks and DCs based on frightened_value
```

Note: conditions require manual rules authoring because pfsrd2-data stores descriptive text, not mechanical effects. The converter can scaffold the game object, but the compute functions need to be written.

### Templates → Engine Game Objects

The existing template system in pfsrd2-data-api uses JSON Patch (RFC 6902). The engine approach replaces this with game objects that add modifier edges:

```
pfsrd2-data template (Elite)
    ↓ (converter)
521-engine game object:
  - effects on AC, attack, damage, saves, skills, HP, etc.
  - compute functions that reference creature level for scaling
```

This is a superset of what JSON Patch can do — the engine can handle conditional templates, level-scaling, and template stacking naturally.

## Conversion Strategy

Phase 1: **Creatures and templates** — prove the engine can replicate what pfsrd2-data-api's template system already does, but with richer capabilities.

Phase 2: **Conditions** — add game state management that doesn't exist today.

Phase 3: **Equipment** — weapons, armor, shields with their modifier effects.

Phase 4: **Character building** — ancestry, class, feats, spells. The full character creation pipeline.

Each phase builds on the last. The DAG grows more complex but the resolution model stays the same.
