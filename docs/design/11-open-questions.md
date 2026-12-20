# Open Questions & Known Challenges

Design problems we've identified but aren't solving in v1. Documented here so they inform the architecture without blocking progress.

## 1. Cross-Instance Circular Dependencies

**The problem:** A magic item's capabilities can depend on the wielder, and the wielder's stats depend on the item. Examples:

- An intelligent weapon that grants different abilities based on the wielder's class or alignment
- A PF2e invested item whose effects scale with the wielder's level or ability score
- An artifact that grows in power as the wielder meets certain conditions
- In PF1e: a Holy Avenger grants paladin-specific bonuses only to paladins, while simultaneously boosting the paladin's capabilities

Within a single engine instance, the DAG forbids cycles — that's a hard constraint, and correctly so. But across instances (wielder + item, each in their own instance within a session), the dependency can appear circular:

```
Wielder's attack bonus ← depends on ← Sword's enhancement bonus
Sword's enhancement bonus ← depends on ← Wielder's class/level
```

**Why it's not truly circular (usually):** In practice, the wielder's *foundation nodes* (class, level, ability scores, ancestry) are base values — they don't depend on the item. The item reads those foundation nodes to determine its effects. The wielder then receives the item's effects as modifiers on *derived* nodes (attack bonus, saves, etc.). So the real dependency is:

```
Wielder foundation (base) → Sword effects (computed) → Wielder derived (computed)
```

That's a clean DAG across instances. The session just needs to resolve in the right order: wielder foundations first, then item effects, then wielder derived values.

**When it could be actually circular:** An item that grants a class feature that the item itself depends on. "This weapon treats you as having the Champion class for the purpose of its abilities, and grants Champion-specific bonuses." Now the wielder's effective class depends on the item, and the item depends on the wielder's effective class. These cases are rare and arguably degenerate game design, but they exist.

**Possible approaches (not decided):**
- **Foundation/derived split:** Distinguish between base nodes (never influenced by applied objects) and derived nodes (computed from base + modifiers). Cross-instance reads can only target base/foundation nodes. This prevents true cycles but may be too restrictive for edge cases.
- **Resolution phases:** The session resolves in explicit phases — phase 1: all foundation nodes across all instances; phase 2: cross-instance effects; phase 3: derived nodes. Guarantees ordering.
- **Fixed-point iteration:** Resolve everything, check for changes, re-resolve until stable. Converges for well-behaved data, but needs a cycle/divergence detector.
- **Just declare it unsupported and make the GM use an override.** If an item creates a true dependency cycle, the GM manually sets the value. Pragmatic, fits the design philosophy.

**Current stance:** Document it, design the session layer with phase-ordered resolution in mind, and solve specific cases as they arise. The foundation/derived split is probably the right long-term answer and aligns well with how PF2e actually works (your class and level aren't computed from your equipment).

## 2. Damage Formula Resolution

The engine handles numeric modifiers well, but damage in PF2e is a formula: "2d8+9 piercing plus 3d6 fire." This isn't a single number — it's a structured expression with dice, flat modifiers, and multiple damage types.

Questions:
- Are damage formulas a special node type? A string? A structured object?
- How do modifiers interact with formulas? "+2 damage" adds to the flat modifier. "Striking rune" changes the dice count. "Resistance 10 fire" only affects the fire component. These are different operations on different parts of the formula.
- How does explain() work for damage? You want to see "2d8 (base) + 9 (Str) + 2 (elite template) piercing, plus 3d6 fire (dragon breath)" — that's a breakdown of a compound formula, not a single number.

This likely needs its own node type or a sub-DAG for damage resolution. Not blocking v1 (damage can be stored as structured data without full resolution), but important for conditions that modify damage.

## 3. Duration and Turn Tracking

Conditions and spell effects have durations: "Frightened decreases by 1 at the end of your turn", "Heroism lasts 10 minutes", "Shield spell lasts until the start of your next turn." The engine computes state at a point in time but doesn't track time progression.

Questions:
- Does the engine have a concept of turns/rounds, or is that entirely the session layer's job?
- When Frightened decreases by 1, is that a session event that modifies the `frightened_value` node? Or does the engine internally model turn-based decay?
- Concentration/sustain: a spell effect exists only while the caster sustains it. Is "sustained" a condition on the effect, or a session-level concern?

Current leaning: the engine is stateless with respect to time. The session (or host application) manages turn order and triggers state changes ("end of turn: reduce frightened by 1" is the session calling `instance.get('frightened_value')` and setting a new value). The engine just resolves the current state.

## 4. Action Economy and Activation

PF2e's three-action economy means some effects cost actions to use. Raising a shield is an action that grants a circumstance bonus to AC until next turn. The engine can model the bonus (it's a modifier), but the "costs one action" and "until next turn" parts are game flow, not state resolution.

This overlaps with duration tracking. The engine probably doesn't model actions — it models the state that results from actions taken. The host/session handles "player spent an action to raise shield, apply the shield effect."

## 5. Spell Slot and Resource Tracking

Spellcasters have limited spell slots. Martial characters may have limited-use abilities (focus points, reactions per round). The engine can model the *effects* of these abilities, but tracking available uses is resource management, not state resolution.

Should the engine have resource nodes (e.g., `spell_slots.3rd` as a number that decrements)? Or is resource tracking entirely a host concern?

## 6. Performance at Scale

The "recompute everything from scratch" model is clean but has a cost. A fully-modeled PF2e character with ancestry, class, 20 feats, 10 equipment items, 5 active conditions, and 3 buff spells might have hundreds of nodes and thousands of modifier edges.

Questions:
- Is full recomputation fast enough? Probably yes for a single instance (hundreds of nodes is trivial). Might matter for a session with many instances.
- Should we add dirty-flag incremental resolution as an optimization, or is it premature?
- How large can a realistic game object get? What's the upper bound?

Current stance: build the simple version, profile it, optimize only if needed. JavaScript is fast enough for this scale of computation.

## 7. Data Migration Completeness

The creature schema migration (doc 08) describes converting ~20,800 creatures from flat stat blocks to engine game objects. The converter can decompose ability mods and compute proficiency remainders automatically.

Open questions:
- How do we validate correctness at scale? Reconverting and comparing against published values catches math errors, but doesn't catch misattributed ability mods or wrong skill-to-ability mappings.
- Some creatures have intentionally "wrong" stats (they break the normal creature building guidelines). The converter shouldn't flag these as errors.
- Bestiary errata may change published values. The converter needs to handle schema 1.3 and 1.4 creatures, which may have different values for the same creature.

## 8. Registry Loading

`requires` is transitive. Loading everything a monster pulls in up front is simple but may be slow in the SPA. Open: whether the registry lazy-loads transitive requires (and built compute modules) on first use, and how that stays deterministic when the same set must load on the server.

## 9. Encounters of 20–40 Creatures

`resolveAll()` memoises within one resolution, but each instance resolves from scratch. Open: whether an encounter view needs memoisation across instances (shared registry rules, identical stat blocks resolved once) or whether plain recomputation is fast enough. Profile with a real 40-creature encounter before adding anything (see #6).
