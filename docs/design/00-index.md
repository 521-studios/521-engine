# 521-Engine Design Documents

Working on a ticket here? Start with the **[lane document](../LANE.md)**: how to test, how a change reaches the apps, standing decisions, traps.

## Documents

1. **[Architecture Overview](01-architecture.md)** — Layers, principles, host model, relationship to existing systems
2. **[Game Object Format](02-game-objects.md)** — The universal JSON+JS format for all game content
3. **[DAG Resolver](03-dag-resolver.md)** — Graph structure, resolution algorithm, stacking rules, wildcards
4. **[Engine Instance](04-engine-instance.md)** — Per-entity runtime, API, explain/debug, registry
5. **[Session Layer](05-session.md)** — Multi-instance container, cross-instance effects
6. **[Hydration & Serialization](06-hydration-serialization.md)** — JSON round-trip, function compilation, standalone export
7. **[PF2e Integration](07-pf2e-integration.md)** — Mapping PF2e rules and pfsrd2-data content to the engine
8. **[Creature Schema Migration](08-creature-schema-migration.md)** — Migrating from flat stat blocks to assembled DAG nodes, decomposition strategy, converter design
9. **[Transparency & GM Authority](09-transparency-and-gm-authority.md)** — explain() as first-class UX, GM ad-hoc overrides, "the GM never fights the system"
10. **[Design Philosophy](10-design-philosophy.md)** — Opt-in complexity, GM/player freedom first, the PCGen lesson, progressive enhancement
11. **[Open Questions](11-open-questions.md)** — Cross-instance dependencies, damage formulas, duration tracking, action economy, resource tracking, performance
12. **[Roadmap](12-roadmap.md)** — Phased implementation plan, focused on Let's Roll encounter management first
13. **[Damage](13-damage.md)** — Damage as a list of components with number nodes for count, die and flat; ops, explain(), applyTo()
14. **[Choices and Records](14-choices-and-records.md)** — Choices, grants and answers in the graph; replay that always ends; `.js` overlays built to JSON; keeping user records declarative (fc82, built)

How much of what's published the character rules read, by book and level: **[Coverage](../coverage.md)**, written by `tools/coverage.mjs`.

## Key Design Decisions

- **Opt-in complexity.** Everything works at any fidelity level — flat numbers, partial decomposition, or full DAG resolution. The system never demands more structure than you want to give it.
- **GM and player freedom first.** The engine does math and shows its work. It never says "no." Rule validation is an optional layer, not the core.
- **Game objects are their rules.** No DSL. JSON for data, JS for logic.
- **DAG with open slots.** Not a fixed document tree. Game objects can extend the graph dynamically.
- **Functional resolution.** No mutation. Recompute from scratch on change.
- **Engine is pure JS.** Reference implementation has zero dependencies. Host-agnostic.
- **Stacking rules are data.** The engine has no built-in knowledge of any game system. Bonus types are free-form strings.
- **Isolation between instances.** Session layer mediates cross-instance effects.
- **Progressive enhancement.** Start with flat values, decompose incrementally. Existing data never breaks.

## Origin

This design draws on experience with PCGen (ennie-winning open-source character generator) and PSRD-Engine (Pathfinder 1e effect resolution engine). Key lessons:

- **From PCGen**: LST token formats fail when game rules need Turing-complete logic. Embed a real language instead of inventing a bad one.
- **From CDOM (Character Document Object Model)**: Model game state like a browser models a document — declarative rules that cascade and resolve. Evolved here from a tree (DOM) to a DAG with open slots.
- **From PSRD-Engine**: Functional recomputation beats surgical add/remove. Typed bonus stacking is the core primitive. The engine should be small; the content carries the complexity.
