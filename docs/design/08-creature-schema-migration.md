# Creature Schema Migration Guide

## Where We Are

The current creature schema (1.4) is a flat, static representation of a creature's stat block. It stores resolved values — AC 25, Fort +18, Jaws +22/+17/+12 for 2d8+9 piercing. This works well for display and for the current template engine, which modifies values via JSONPath targeting and numeric adjustments.

But the schema is approaching its limits:

1. **Values have no provenance.** AC 25 doesn't tell you it's 10 base + 8 item (armor) + 5 proficiency + 2 Dex. You can't ask "what happens if I remove the armor?"
2. **Templates are surgical patches, not composable effects.** Elite adds +2 to AC. A template that grants armor does too. Applying both requires the template engine to understand stacking — which it currently doesn't. It just adjusts numbers.
3. **Conditions can't be modeled.** Frightened 2 means -2 to checks and DCs. There's nowhere to express that as a live effect on a creature's state.
4. **Abilities are text, not mechanics.** "Grab" is a string description, not a function that modifies game state. The monster abilities collection helps but doesn't connect to resolution.
5. **Families describe variants in prose.** A dragon family has age categories with different stats, but the relationship between "Young Red Dragon" and "Ancient Red Dragon" is implicit — there's no computable transformation.

## Where We're Going

In the 521-engine model, a creature is a **game object** whose stat block is a **DAG of resolvable nodes**. Instead of storing "AC 25", we store the nodes and edges that produce 25. Templates, conditions, equipment, and abilities are all game objects that attach modifiers to those nodes.

The current schema doesn't go away — it remains the **display/reference format**. The engine format is a **parallel representation** that wraps the static data with resolution logic.

## Migration Strategy

### Don't Break What Works

The current pfsrd2-data pipeline and pfsrd2-data-api serve static creature data to lets-roll. That keeps working. The engine format is additive — it sits alongside the existing schema, not replacing it.

```
pfsrd2-data (schema 1.x)     ──► pfsrd2-data-api ──► lets-roll (current)
         │
         ▼
521-engine game objects       ──► 521-engine API  ──► lets-roll (enhanced)
```

### Phase 1: Decomposed Stat Block

**Goal:** Break the flat stat block into nodes that are *assembled from their components*, not stored as opaque final numbers.

#### The Problem with Flat Values

The current schema stores final computed values:

```json
{
  "stat_block": {
    "defense": {
      "ac": { "value": 42 },
      "saves": { "fort": { "value": 35 } }
    },
    "statistics": {
      "dex": 3,
      "skills": [{ "name": "Acrobatics", "value": 30 }]
    }
  }
}
```

AC 42 is an opaque number. We can't ask "what's the Dex contribution?" or "what happens without armor?" Similarly, Acrobatics +30 doesn't tell us it includes Dex mod +3, proficiency, and level. If a condition imposes Clumsy 2 (reducing Dex), we can't properly resolve the cascade — which skills use Dex? What else does Dex feed into?

#### Assembled Values

In the engine, most values should be **computed from their components via modifiers**, not stored as a single base number. The engine needs to reconstruct the math behind each value.

For **creatures specifically**, PF2e defines how stats are built:
- **AC** = 10 + Dex modifier (up to Dex cap) + proficiency bonus + item bonus (armor)
- **Saving throws** = ability modifier + proficiency bonus + item bonuses
- **Skills** = ability modifier + proficiency bonus + item bonuses
- **Attack bonus** = ability modifier + proficiency bonus + item bonus (weapon potency)
- **Perception** = Wisdom modifier + proficiency bonus + item bonuses

So the engine format for a creature looks like this (a sketch: the names and the remainder differ in what was built, see [As built](#as-built-phase-3-2026-12-22)):

```javascript
{
  "id": "creature:ancient-red-dragon",
  "type": "creature",
  "nodes": {
    // === Foundation — these are true base values ===
    "level":  { "type": "number", "base": 19 },
    "size":   { "type": "string", "base": "Huge" },

    // Ability modifiers — creatures publish mods directly
    "abilities.str_mod": { "type": "number", "base": 9 },
    "abilities.dex_mod": { "type": "number", "base": 3 },
    "abilities.con_mod": { "type": "number", "base": 6 },
    "abilities.int_mod": { "type": "number", "base": 5 },
    "abilities.wis_mod": { "type": "number", "base": 5 },
    "abilities.cha_mod": { "type": "number", "base": 5 },

    // === Defenses — assembled from components ===
    // AC starts at 10, everything else comes in as modifiers
    "ac": { "type": "number", "base": 10 },

    // Saves start at 0, assembled from ability mod + proficiency
    "saving_throws.fortitude": { "type": "number", "base": 0 },
    "saving_throws.reflex":    { "type": "number", "base": 0 },
    "saving_throws.will":      { "type": "number", "base": 0 },

    // HP is a true base — creatures don't decompose HP into components
    "hp_max": { "type": "number", "base": 425 },

    // Perception starts at 0, assembled from Wis mod + proficiency
    "perception": { "type": "number", "base": 0 },

    // === Skills — assembled, base 0 ===
    "skills.acrobatics":   { "type": "number", "base": 0 },
    "skills.arcana":       { "type": "number", "base": 0 },
    "skills.athletics":    { "type": "number", "base": 0 },
    "skills.deception":    { "type": "number", "base": 0 },
    "skills.diplomacy":    { "type": "number", "base": 0 },
    "skills.intimidation": { "type": "number", "base": 0 },
    "skills.stealth":      { "type": "number", "base": 0 },

    // === Collections — these are true base values ===
    "immunities":  { "type": "set",  "base": ["fire"] },
    "resistances": { "type": "list", "base": [{ "type": "cold", "value": 20 }] },
    "weaknesses":  { "type": "list", "base": [] },
    "traits":      { "type": "set",  "base": ["Dragon", "Fire", "Huge"] },
    "languages":   { "type": "set",  "base": ["Abyssal", "Common", "Draconic", "Dwarven", "Jotun", "Orcish"] },
    "senses":      { "type": "set",  "base": ["darkvision", "scent (60 feet, imprecise)", "smoke vision"] },

    // Speeds are true base values
    "speed.land": { "type": "number", "base": 60 },
    "speed.fly":  { "type": "number", "base": 180 }
  },

  // === Modifiers that assemble the computed values ===
  // These are the creature's own internal modifiers, decomposing
  // the published stat block into its components.
  "effects": [
    // AC assembly: Dex + proficiency + natural armor
    { "target": "ac", "compute": "({ graph }) => graph.resolve('abilities.dex_mod')", "bonus_type": "ability" },
    { "target": "ac", "value": 24, "bonus_type": "proficiency", "note": "level + master" },
    { "target": "ac", "value": 5,  "bonus_type": "item", "note": "natural armor equivalent" },

    // Fort save: Con mod + proficiency
    { "target": "saving_throws.fortitude", "compute": "({ graph }) => graph.resolve('abilities.con_mod')", "bonus_type": "ability" },
    { "target": "saving_throws.fortitude", "value": 29, "bonus_type": "proficiency", "note": "level + legendary" },

    // Reflex save: Dex mod + proficiency
    { "target": "saving_throws.reflex", "compute": "({ graph }) => graph.resolve('abilities.dex_mod')", "bonus_type": "ability" },
    { "target": "saving_throws.reflex", "value": 26, "bonus_type": "proficiency", "note": "level + expert" },

    // Will save: Wis mod + proficiency
    { "target": "saving_throws.will", "compute": "({ graph }) => graph.resolve('abilities.wis_mod')", "bonus_type": "ability" },
    { "target": "saving_throws.will", "value": 28, "bonus_type": "proficiency", "note": "level + master" },

    // Perception: Wis mod + proficiency
    { "target": "perception", "compute": "({ graph }) => graph.resolve('abilities.wis_mod')", "bonus_type": "ability" },
    { "target": "perception", "value": 30, "bonus_type": "proficiency", "note": "level + master" },

    // Skills: ability mod + proficiency
    // Acrobatics (Dex-based): 3 + 27 = 30
    { "target": "skills.acrobatics", "compute": "({ graph }) => graph.resolve('abilities.dex_mod')", "bonus_type": "ability" },
    { "target": "skills.acrobatics", "value": 27, "bonus_type": "proficiency" },

    // Athletics (Str-based): 9 + 28 = 37
    { "target": "skills.athletics", "compute": "({ graph }) => graph.resolve('abilities.str_mod')", "bonus_type": "ability" },
    { "target": "skills.athletics", "value": 28, "bonus_type": "proficiency" },

    // Arcana (Int-based): 5 + 30 = 35
    { "target": "skills.arcana", "compute": "({ graph }) => graph.resolve('abilities.int_mod')", "bonus_type": "ability" },
    { "target": "skills.arcana", "value": 30, "bonus_type": "proficiency" }

    // ... etc for all skills
  ],

  "slots": {
    "conditions":          { "type": "list" },
    "templates":           { "type": "list" },
    "offensive_actions":   { "type": "list" },
    "defensive_abilities": { "type": "list" },
    "reactive_abilities":  { "type": "list" },
    "spells":              { "type": "list" },
    "gear":                { "type": "list" }
  }
}
```

**Conversion is automated.** A converter script reads the current schema 1.4 JSON, extracts numeric values, sets, and lists, and emits game objects. No manual work for the base stat block decomposition.

### Phase 2: Attacks as Sub-Objects

Attacks are more complex than scalar nodes. A creature's Jaws attack has a to-hit bonus, damage formula, traits, and potentially multiple damage types. In the current schema:

```json
{
  "attack_type": "melee",
  "name": "jaws",
  "bonus": { "type": "stat_block_section", "subtype": "attack_bonus", "bonuses": [39, 34, 29] },
  "damage": [
    { "formula": "4d10+17", "damage_type": "piercing" },
    { "formula": "3d6", "damage_type": "fire" }
  ],
  "traits": ["fire", "magical", "reach 20 feet"]
}
```

In the engine, each attack becomes a nested game object or a node group:

```javascript
{
  // Attack nodes namespaced under the attack
  "attacks.jaws.bonus":        { "type": "number", "base": 39 },
  "attacks.jaws.bonus_2nd":    { "type": "number", "base": 34 },
  "attacks.jaws.bonus_3rd":    { "type": "number", "base": 29 },
  "attacks.jaws.damage":       { "type": "list", "base": [
    { "formula": "4d10+17", "damage_type": "piercing" },
    { "formula": "3d6", "damage_type": "fire" }
  ]},
  "attacks.jaws.traits":       { "type": "set", "base": ["fire", "magical", "reach 20 feet"] },
  "attacks.jaws.attack_type":  { "type": "string", "base": "melee" }
}
```

Now templates and conditions can target `attacks.jaws.bonus` or `attacks.*.bonus` (wildcard for all attacks). The elite template's "+2 to attack" becomes:

```javascript
{
  "effects": [{
    "target": "attacks.*.bonus",
    "value": 2,
    "bonus_type": "untyped"
  }]
}
```

This replaces the current JSONPath + adjustment approach with a typed modifier that participates in stacking.

### Phase 3: Abilities as Game Objects

Currently abilities are embedded objects with text descriptions:

```json
{
  "name": "Frightful Presence",
  "ability_type": "offensive",
  "action_type": { "name": "None", "action_cost": 0 },
  "text": "90 feet, DC 40..."
}
```

In the engine, Frightful Presence becomes a game object that can be applied to a session:

```javascript
{
  "id": "pf2e:ability:frightful-presence",
  "name": "Frightful Presence",
  "type": "ability",
  "tags": ["aura", "emotion", "fear", "mental"],

  "nodes": {
    "frightful_presence_dc":    { "type": "number", "base": 40 },
    "frightful_presence_range": { "type": "number", "base": 90 }
  },

  // When applied to a TARGET creature (via session):
  "effects": [
    {
      "target": "conditions",
      "operation": "add",
      "value": { "ref": "pf2e:conditions:frightened" },
      "condition": "({ graph, self }) => { /* will save vs DC logic */ }"
    }
  ]
}
```

This is where the engine starts earning its keep — abilities that actually do something computable, not just display text. But note: many abilities will still carry their text for display. The engine adds mechanical resolution on top of, not instead of, the descriptive content.

### Phase 4: Templates as Composable Game Objects

The current template engine uses JSONPath targeting and produces JSON Patches. In the 521-engine, templates are just game objects with effects:

```javascript
// Elite template
{
  "id": "pf2e:template:elite",
  "name": "Elite",
  "type": "template",
  "effects": [
    // Level: +1 (or +2 if level ≤ 0)
    {
      "target": "level",
      "compute": "({ graph }) => graph.resolve('level') <= 0 ? 2 : 1",
      "bonus_type": "untyped"
    },
    // AC, perception, saves, skills: +2
    { "target": "ac",                      "value": 2, "bonus_type": "untyped" },
    { "target": "perception",              "value": 2, "bonus_type": "untyped" },
    { "target": "saving_throws.*",         "value": 2, "bonus_type": "untyped" },
    { "target": "skills.*",               "value": 2, "bonus_type": "untyped" },
    // Attacks: +2
    { "target": "attacks.*.bonus",         "value": 2, "bonus_type": "untyped" },
    { "target": "attacks.*.bonus_2nd",     "value": 2, "bonus_type": "untyped" },
    { "target": "attacks.*.bonus_3rd",     "value": 2, "bonus_type": "untyped" },
    // HP: level-based
    {
      "target": "hp_max",
      "compute": "({ graph }) => { const l = graph.resolve('level'); if (l <= 1) return 10; if (l <= 4) return 15; if (l <= 19) return 20; return 30; }",
      "bonus_type": "untyped"
    },
    // Strike damage: +2 (limited ability damage: +4 instead)
    // ... damage modifier effects
  ]
}
```

Now you can stack Elite + Air template + a condition and the DAG resolves all of them with proper stacking. The current system can't do this — it applies templates sequentially and hopes the math works out.

### Phase 5: Families as Template Chains

Monster families describe progression (Young → Adult → Ancient). In the engine:

```javascript
// Base dragon family defines shared nodes and slots
{
  "id": "pf2e:family:dragon-red",
  "type": "family",
  "nodes": {
    "breath_weapon_dc":    { "type": "number" },
    "breath_weapon_damage": { "type": "string" },
    "breath_weapon_shape":  { "type": "string", "base": "cone" }
  },
  "slots": {
    "age_category": { "type": "string" },
    "innate_spells": { "type": "list" }
  }
}

// Age category as a game object
{
  "id": "pf2e:family:dragon-red:ancient",
  "type": "family_variant",
  "requires": ["pf2e:family:dragon-red"],
  "effects": [
    { "target": "level",                "value": 19, "bonus_type": "untyped" },
    { "target": "breath_weapon_dc",     "value": 42, "bonus_type": "untyped" },
    { "target": "breath_weapon_damage", "value": "20d6 fire" },
    // ... all age-specific stats
  ]
}
```

This is longer-term work. Families require understanding the transformation from base family to specific variant, which is partially manual (the stat differences aren't always formulaic).

## Converter Design

### As built (Phase 3, 2026-12-22)

The converter is `pf2e/convert.js` in this repo, not a Python script: it is plain JS that runs wherever the engine runs, goja included. Where it differs from the plan below:

- **The remainder is the node's base**, not a `proficiency` or `inherent` modifier. `ac` has base 11 and one effect, `{ from: 'attributes.dex', bonus_type: 'ability' }`. No bonus type competes with real bonuses that way.
- **Names:** `rules_level`, `attributes.str` … `attributes.cha`, `ac`, `saving_throws.{fortitude,reflex,will}`, `perception`, `skills.<slug>`, `hp_max` (more pools: `hp_max.1` …), `speed.<movement type>`, `attacks.<weapon>.{bonus,bonus_2nd,bonus_3rd}`, and the damage node `attacks.<weapon>.damage` ([doc 13](13-damage.md)). A repeated name gets `_2`, `_3`.
- **Each node's `pointer`** is the published value it came from, so `applyTo()` writes resolved values back into the stat block. Every creature in pfsrd2-data comes back unchanged (`test/creature-conversion.test.js`).
- **HP follows Con** (Devon): `hp_max` is a remainder plus a compute module, Con × `rules_level`. Extra pools are stored whole.
- **Attacks:** melee reads Str, finesse melee the higher of Str and Dex, ranged Dex. The 2nd and 3rd bonuses read the first, with the printed multiple attack penalty as their base. Melee and thrown main damage reads Str the same way. Each such stat records its attribute as node data (`{ attribute: 'str' }`), even when the creature has no score for it, so an effect's `where` can select by attribute ([doc 13](13-damage.md#decisions)).
- **Level** (Devon): `rules_level` is the printed level plus explicit adjustments such as elite's +1, and Con × level in HP reads it. `calculated_level` is what the stat block plays at, worked out from it (`pf2e/level.js`):
  - Each of AC, HP, mean save, Perception, best Strike attack, best Strike damage and best spell DC is placed on its GM Core table (`pf2e/tables.js`) as an implied level. `calculated_level` is a weighted sum of those, plus a constant. A missing stat counts as the mean of the present ones. The result lists each input's value, implied level and weight.
  - The weights are data (`LEVEL_WEIGHTS`): a least-squares fit on 3,140 published creatures, using monster-lab's `prototype/lvl.py` definitions. It gives the printed level for 77% of them and is within 1 for 98.7%.
  - It is a function of a stat block, run on a published creature or on `applyTo()` output, not a DAG node: nothing reads it.
  - **Encounter budget** (Devon, 2026-12-22): encounters use `rules_level`, the level on the stat block, for every creature, edited or not. Templates change it by their own rules as they are applied, and the GM can change it. `calculated_level` is advice only.
  - `rate(stat, level, value)` gives the nearest table column (extreme, high, moderate, low, terrible).
  - Not yet: weighted inputs from abilities (monster-lab is estimating them; they will be more weights).
- **Situational lines** (sfc6.3, Devon 2026-12-26): a printed AC, save, Perception or skill modifier relative to its value (`+1 status to all saves vs. magic`, `–1 status penalty to Will saves vs. death effects`, Will `+4 status vs. mental`) becomes an effect with `against` (the text after vs., versus or against, up to a parenthesis or a comma that starts another rule: `magic, iron mind` is `magic`; `Shove, Trip, or being knocked prone` stays whole), its bonus type, and the node it names or sits under (`saving_throws.*` for the saves line). It never changes the printed value; `explain()` gives the value against it, stacked with everything else. 821 lines on 788 published creatures and NPCs. These stay printed text only: absolute values (`22 against prey`, and a signed number with no bonus type and no scope that is more than the value it follows, as Will +17, `+21 vs. fear`), lines naming two defenses (`+1 status to AC and all saves vs. ...`), prose, and resistances' `double resistance vs. non-magical`. The printed text is never rewritten.
- **Not yet:** collections (traits, immunities, resistances, languages, senses), damage outside Strikes.


### The Decomposition Problem

The current pfsrd2-data stores final values. The engine needs decomposed values. The source data (Archives of Nethys HTML) also only has final values — it doesn't publish the breakdown of "AC 42 = 10 + 3 Dex + 24 proficiency + 5 natural."

So **the converter must reverse-engineer the decomposition** using PF2e's rules:

1. **Ability modifiers** — directly available in `stat_block.statistics.str`, `.dex`, etc.
2. **Level** — directly available
3. **Proficiency** — can be back-calculated: `published_value - ability_mod - known_bonuses = proficiency_contribution` (which is level + proficiency rank offset: 0/2/4/6/8)
4. **Item bonuses** — for creatures without gear, this is often 0 or implicit (natural armor equivalent)

For creatures, the decomposition is approximate but rule-consistent:

```
skill_value = ability_mod + proficiency_contribution
proficiency_contribution = skill_value - ability_mod
```

We know which ability each skill uses (Acrobatics → Dex, Athletics → Str, etc.), so this decomposition is deterministic for skills.

For AC and saves, it's more nuanced because creatures don't always follow PC construction rules. The approach:
- Extract ability mod contribution (known)
- The remainder is the "proficiency + item + other" bundle
- For creatures, we can store this remainder as a single proficiency value initially
- Over time, if we need finer decomposition (e.g., distinguishing natural armor from proficiency), we can refine

The key insight: **even a partial decomposition is vastly better than a flat number.** If we decompose AC into "ability + everything else", Clumsy (which reduces Dex-based values) now works correctly. We don't need perfect decomposition on day one.

### Input

Current pfsrd2-data creature JSON (schema 1.3 or 1.4).

### Output

521-engine game object JSON with decomposed values.

### What the Converter Handles Automatically

| Current Schema Field | Engine Representation | Decomposition |
|---------------------|----------------------|---------------|
| `stat_block.creature_type.level` | `nodes.level` | Direct (true base) |
| `stat_block.statistics.str` | `nodes.abilities.str_mod` | Direct (true base) |
| `stat_block.defense.ac.value` | `nodes.ac` + effects | base 10 + Dex mod (ability) + remainder (proficiency) |
| `stat_block.defense.saves.fort.value` | `nodes.saving_throws.fortitude` + effects | base 0 + Con mod (ability) + remainder (proficiency) |
| `stat_block.defense.saves.reflex.value` | `nodes.saving_throws.reflex` + effects | base 0 + Dex mod (ability) + remainder (proficiency) |
| `stat_block.defense.saves.will.value` | `nodes.saving_throws.will` + effects | base 0 + Wis mod (ability) + remainder (proficiency) |
| `stat_block.senses.perception.value` | `nodes.perception` + effects | base 0 + Wis mod (ability) + remainder (proficiency) |
| `stat_block.statistics.skills[*]` | `nodes.skills.*` + effects | base 0 + key ability mod + remainder (proficiency) |
| `stat_block.defense.hitpoints[0].hp` | `nodes.hp_max` | Direct (true base — HP decomposition is too complex for creatures) |
| `stat_block.offense.speed` | `nodes.speed.*` | Direct (true base per movement type) |
| `stat_block.defense.hitpoints[0].immunities` | `nodes.immunities` (set) | Direct |
| `stat_block.defense.hitpoints[0].resistances` | `nodes.resistances` (list) | Direct |
| `stat_block.defense.hitpoints[0].weaknesses` | `nodes.weaknesses` (list) | Direct |
| `stat_block.creature_type.traits` | `nodes.traits` (set) | Direct |
| `stat_block.statistics.languages` | `nodes.languages` (set) | Direct |
| `stat_block.senses.special_senses` | `nodes.senses` (set) | Direct |
| `stat_block.offense.offensive_actions[*].attack` | `nodes.attacks.*` + effects | Bonus decomposed into ability mod + remainder |
| `stat_block.gear` | Reference list of equipment game object IDs | Direct |

### Skill-to-Ability Mapping

The converter needs a lookup table for which ability modifier feeds each skill. In PF2e:

| Skill | Key Ability |
|-------|------------|
| Acrobatics | Dex |
| Arcana | Int |
| Athletics | Str |
| Crafting | Int |
| Deception | Cha |
| Diplomacy | Cha |
| Intimidation | Cha |
| Lore (*) | Int |
| Medicine | Wis |
| Nature | Wis |
| Occultism | Int |
| Performance | Cha |
| Religion | Wis |
| Society | Int |
| Stealth | Dex |
| Survival | Wis |
| Thievery | Dex |

This is a PF2e rule, so it lives as a game object (or a data table in the PF2e ruleset), not hardcoded in the engine. The converter uses it at conversion time.

### What Requires Manual/Incremental Work

| Content | Why |
|---------|-----|
| **Ability mechanics** | Text descriptions need to be converted to compute functions. The converter can scaffold the game object with the text and metadata, but the JS logic is manual or AI-assisted. |
| **Spell effects** | Spells have casting info but not mechanical effects as computable functions. |
| **Afflictions** | Stage-based progression (poison stages, disease stages) needs state machine logic. |
| **Conditional modifiers** | "AC 28 (24 vs. ranged)" needs a condition function distinguishing attack types. |
| **Family transformations** | Deriving age category variants from base family stats isn't always formulaic. |
| **Finer AC/save decomposition** | Distinguishing natural armor from proficiency in creature AC requires game knowledge beyond what the data provides. |

### Converter Approach

The converter is a Python script in `pfsrd2-automation` (where the existing pipeline tooling lives). It:

1. Reads a creature JSON from pfsrd2-data
2. Extracts ability modifiers as true base nodes
3. For each assembled value (AC, saves, skills, perception, attacks): subtracts the known ability modifier contribution, stores the remainder as a proficiency-typed modifier, and wires the ability mod as a computed dependency
4. Extracts collections (immunities, resistances, traits, etc.) as direct base values
5. Preserves the original `sources`, `edition`, `game-id`, `aonid` metadata
6. Carries forward `text`, `sections`, and display content as-is
7. Emits a 521-engine game object JSON
8. Logs any fields that couldn't be automatically converted for manual follow-up
9. **Validates**: re-resolves the emitted game object and compares against the original published values. Any mismatch is a conversion bug.

### Handling Conditional Modifiers

The current schema has modifiers on AC, saves, and other values:

```json
{
  "ac": {
    "value": 28,
    "modifiers": [
      { "name": "-4 vs. ranged attacks", "type": "stat_block_section", "subtype": "modifier" }
    ]
  }
}
```

In the engine, this becomes a conditional effect:

```javascript
{
  "target": "ac",
  "value": -4,
  "bonus_type": "untyped",
  "condition": "({ graph, context }) => context.attack_type === 'ranged'"
}
```

The converter can detect modifier patterns ("+N vs. X", "-N against Y") and attempt to generate condition functions. Complex cases get flagged for manual review.

### Multiple Hitpoint Pools

Some creatures (constructs, multi-part monsters) have multiple HP entries. The current schema handles this as an array. In the engine:

```javascript
{
  "nodes": {
    "hp_max":           { "type": "number", "base": 200 },
    "hp_hardness":      { "type": "number", "base": 10 },
    // For multi-part creatures:
    "hp_max.head":      { "type": "number", "base": 50 },
    "hp_max.body":      { "type": "number", "base": 200 },
    "hp_max.tail":      { "type": "number", "base": 75 }
  }
}
```

The node naming convention handles this naturally — namespaced nodes for each HP pool.

## Schema Version Strategy

This does NOT replace schema 1.x. It's a new schema lineage:

- **Schema 1.x** — Static display format. Continues to be produced by parsers, served by pfsrd2-data-api, consumed by lets-roll for display.
- **Engine format** — Resolution format. Produced by converter from schema 1.x data + manual rules authoring. Consumed by 521-engine for computed state.

Both formats reference the same `game-id`, so they can be linked. The API can serve both: raw data for display, engine objects for interactive use.

Over time, as the engine matures, lets-roll can progressively adopt engine-resolved state for features that need it (template application, condition tracking, buff management) while continuing to use static data for basic display.

## Migration Order

1. **Converter script** — automated extraction from schema 1.4 to engine nodes
2. **Elite/Weak templates** — prove the engine resolves what the current template system does
3. **Core conditions** — Frightened, Sickened, Clumsy, Enfeebled, Stupefied, Drained (the value-based conditions that modify stats)
4. **All other templates** — Air, Celestial, Fiendish, etc.
5. **Equipment effects** — weapons and armor as game objects with modifier effects
6. **Universal monster abilities** — Grab, Knockdown, Push, etc. as game objects
7. **Creature-specific abilities** — manually authored compute functions for unique abilities
8. **Family variants** — age categories, type variants as composable game objects
