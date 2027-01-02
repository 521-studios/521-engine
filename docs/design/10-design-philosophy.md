# Design Philosophy

## Opt-In Complexity

Let's Roll is a die roller. It has incredible depth — variables, damage type breakdowns, formula shortcuts — but none of it is mandatory. You can roll 1d20 and never touch the advanced features. The complexity is there when you want it, invisible when you don't.

521-engine follows the same principle for character and creature state. The full power of the DAG, decomposed modifiers, computed dependencies, and explain() is available. But none of it is required.

### Valid Creature: Fully Decomposed

```javascript
{
  "id": "creature:ancient-red-dragon",
  "nodes": {
    "ac": { "base": 39, "data": { "attribute": "dex" } },
    "attributes.dex": { "base": 3 }
  },
  "effects": [
    { "target": "ac", "from": "attributes.dex", "bonus_type": "ability" }
  ]
}
// AC resolves to 42 with full explain() breakdown: the printed AC less Dex as the base, plus Dex
```

### Also Valid: Flat Number

```javascript
{
  "id": "creature:quick-goblin",
  "nodes": {
    "ac": { "type": "number", "base": 16 }
  }
}
// AC resolves to 16. No modifiers. That's fine.
```

### Also Valid: Partially Decomposed

```javascript
{
  "id": "creature:somewhat-detailed-ogre",
  "nodes": {
    "ac": { "type": "number", "base": 16 }
  },
  "effects": [
    { "target": "ac", "value": 2, "bonus_type": "item", "note": "armor" }
  ]
}
// AC resolves to 18. Some structure, but not fully broken down. That's fine too.
```

All three are valid engine objects. The engine doesn't care how much structure you've provided. It resolves whatever's there.

## GM and Player Freedom First

This is a design tool, not a rules enforcement engine. The system must never prevent a user from expressing the game state they want.

### What This Means in Practice

**No validation against game rules.** The engine validates structural correctness (is this a valid game object? are there cycles in the DAG?) but never game correctness (is this a legal character? does this feat have the right prerequisites? can a fighter really take this spell?). Game rule validation is a separate, optional layer that can be built on top — never baked into the core.

**Any value can be overridden.** Every node accepts modifiers from any source. A GM can override any computed value at any time. The system is a calculator, not a referee.

**No mandatory fields.** A creature doesn't need all the standard PF2e nodes. If you're running a quick encounter and only care about AC, HP, and attack bonus, that's all you need to define. The engine doesn't complain about missing saves or skills.

**Mixed fidelity in the same session.** The GM's carefully-built BBEG can be fully decomposed with 50 modifiers. The four random guards can be flat numbers. Both exist in the same session, both work fine.

**The system earns trust by being useful, not mandatory.** Players and GMs opt in to more structure because it helps them — they can see why a number changed, they can apply a condition and have it cascade correctly, they can stack templates and trust the math. They don't opt in because the system forces them to.

### The PCGen Lesson

PCGen started as a character validator. It enforced rules: you couldn't add a feat without meeting prerequisites, you couldn't exceed wealth-by-level, you couldn't have an illegal multiclass combination. This was seen as a feature — the tool ensured correctness.

In practice, this meant:
- GMs couldn't model house rules without modifying data files
- Players couldn't plan future builds (adding a feat they'd qualify for next level)
- Unusual but legal combinations required workarounds
- The tool became adversarial — users fighting the system instead of being helped by it

521-engine inverts this. The engine helps you model game state. It does math. It shows you the breakdown. It never tells you "no." If you want to give a goblin a +50 untyped bonus to AC, the engine happily computes AC 66 and shows you exactly why.

Rule validation (prerequisites, legality checks) can exist as an optional layer — a game object that runs checks and produces warnings, not errors. "This character doesn't meet the prerequisites for Power Attack" is useful information. Refusing to let you add Power Attack is not.

### Correctness Is a Capability, Not a Requirement

Being rules-correct and being permissive aren't opposites. The engine should support both — at the same time, in the same character, on the same stat block.

**When the system knows the rules better than you, that's a feature.** PCGen regularly got "bug reports" that were actually players learning the rules — "my AC should be 22 but PCGen says 24" turned into "oh, I forgot the shield bonus stacks with armor." When the engine builds a character from first principles (ancestry → class → feats → equipment), the computed values are authoritative. If your Acrobatics is higher than you expected, explain() shows you why. You learn something. That's valuable.

**When the system doesn't have full information, that's also fine.** A player fills in a character sheet with flat numbers. The system holds those numbers, does math, and shows explain() with "base: 22" and nothing else. No warnings, no red flags, no "this doesn't match expected values." It's their character.

**Both can coexist in the same character.** A player builds their core stats through the full rules engine — ancestry, class, proficiencies, ability scores all computed correctly. Then the GM hands them a homebrew amulet that gives +5 to Intimidation "because it's cool." That +5 goes in as a GM override. The system tracks the rules-correct parts with full provenance and the ¯\\\_(ツ)\_/¯ parts as overrides. explain() shows both:

```
Intimidation: +23
  base:                          0
  + ability (attributes.cha):    4   ← Ancestry + Boosts
  + proficiency:                14   ← Level 10 + Expert
  + item:                        1   ← +1 Skill item
  + gm_override:                 5   ← Amulet of Being Scary (GM)
  - status (frightened):        -1   ← Frightened 1
  ─────────────────────────────────
  = +23
```

The rules-aware parts and the hand-entered parts sit side by side. Neither invalidates the other.

### The Spectrum

The engine supports every point on this spectrum:

| Fidelity | What the User Does | What the Engine Does |
|----------|-------------------|---------------------|
| **Napkin** | Types in numbers | Stores them. Does arithmetic when asked. |
| **Partially modeled** | Sets base values, applies some conditions/templates | Resolves what's modeled, passes through what isn't. |
| **Fully modeled** | Builds from rules: ancestry, class, feats, equipment | Computes everything from first principles. Knows the rules better than you. Teaches you when you're surprised. |
| **Mixed** | Full build + GM overrides + house rules | Tracks provenance on the rules-correct parts, holds the rest without judgment. |

All four are first-class use cases. The engine scales its helpfulness to match how much structure you've given it.

## Implications for Engine Design

1. **All fields optional except `id` and `type`.** A game object with just an id and type is valid. It does nothing, but it's valid.

2. **Nodes with no modifiers resolve to their base.** If you set `"ac": { "base": 42 }` and never decompose it, AC is 42. The engine doesn't care.

3. **No schema enforcement on bonus types.** Any string is a valid bonus type. `"item"`, `"status"`, `"gm_because_i_said_so"`, `"bobs_special_house_rule"` — all fine. Unknown types default to stacking.

4. **explain() works at every fidelity level.** A flat number shows "base: 42, resolved: 42." A fully decomposed value shows every modifier. Both are correct explanations of how the value was computed.

5. **The registry is optional.** You can create an engine instance, load a base object, and never touch the registry. Dependencies and requires are only resolved if they're declared.

6. **The session layer is optional.** A single engine instance works standalone. You only need sessions for multi-instance interaction.

7. **Progressive enhancement.** You can start with flat numbers and incrementally decompose values over time. Add ability mod decomposition today. Add proficiency decomposition next month. Add equipment effects next quarter. At no point does the existing data break.

8. **Characters are a future consumer: no creature-only design.** Devon (2026-12-23): "the engine should eventually be able to do character building, so just keep that in mind." It began as a constraint; since then most of the preparation has been built ([14](14-choices-and-records.md), [lane document](../LANE.md)). Today's consumers are creatures (Let's Roll, Monster Lab, Encounter Builder), but the model, effects and resolver must not assume the object is a creature. Keep things like level, training ranks, ability scores and HP general to any game object, and put creature-specific rules (by-level tables, road maps, templates) in data or PF2e-layer game objects, not the core. A PC built from ancestry, background, class and feats should fit the same object, effect and explain() model. Monster Lab's class-levels step (bd_521Studios-h1hn.10) is the first place the two meet.
