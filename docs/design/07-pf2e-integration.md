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
    // Attribute modifiers (named as the creature converter builds them, doc 08 "As built");
    // boosts and flaws arrive as effects from ancestry, background and class
    "attributes.str": { type: "number", base: 0 },
    "attributes.dex": { type: "number", base: 0 },
    "attributes.con": { type: "number", base: 0 },
    "attributes.int": { type: "number", base: 0 },
    "attributes.wis": { type: "number", base: 0 },
    "attributes.cha": { type: "number", base: 0 },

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

pfsrd2-data conditions have descriptive text, so their effects are authored by hand in `pf2e/conditions.js`. `condition(key, value)` returns the game object for one value, a status penalty equal to the value on a set of checks and DCs (`CHECKS_AND_DCS`: `ac`, `perception`, `saving_throws.*`, `skills.*`, `attacks.*.bonus`):

- Frightened and Sickened: all of them.
- Clumsy (Dex), Enfeebled (Str), Stupefied (Int, Wis, Cha) and Drained (Con): those whose node says, in `data.attribute`, that it is built on that attribute. Enfeebled also lowers a Strike's Str-based damage. Drained also lowers `hp_max` by level (minimum 1) times its value, through a compute module that reads the value node `conditions.drained`.

Binary conditions take no value: `condition(key)`. Blinded, Off-Guard and Prone also take an options object, as `condition(key, undefined, options)` (below). Each adds the node `conditions.<key>` (base 1), whose `data.note` gives the rules that change no number. explain() reports the note, but nothing applies those rules.

- Off-Guard (alias `flat-footed`): -2 circumstance to AC, against everything. `condition('off-guard', undefined, { against: 'the flanker' })` makes it off-guard only to them (sfc6.3): AC is unchanged and `explain('ac').situational` gives AC against the flanker. The label is the host's words, trimmed. It adds no `conditions.off-guard` node, as the creature isn't off-guard to all, so several load together and with plain Off-Guard (their -2s are one circumstance penalty); `removeCondition(dag, 'off-guard')` takes off every one.
- Prone: Off-Guard's -2 circumstance to AC plus -2 circumstance to each Strike's attack bonus. With Off-Guard, circumstance stacking takes the -2 from AC once. Movement is in the note. `{ takingCover: true }` adds Take Cover's +4 circumstance to AC against ranged attacks, situational, so AC against them is 2 over the printed AC (still off-guard).
- Fatigued: -1 status to AC and saves.
- Blinded: -4 status to Perception. The rule gives this only if vision is the creature's only precise sense. The engine doesn't read a creature's senses, so the host says so: `condition('blinded', undefined, { otherPreciseSense: true })` drops the -4 and the note starts "Has another precise sense". Without it the penalty applies. Blinded takes only `otherPreciseSense`, Off-Guard only `against` and Prone only `takingCover` (a boolean); any other option, or an option on any other condition, throws. Auto-critical failures on sight checks, difficult terrain and overriding Dazzled are in the note too.
- Dazzled: no numbers. The note gives the DC 5 flat check for targeting, which a host reports and doesn't roll.
- Implied conditions: a condition that gives another carries that condition's effects under its own source, as Prone does Off-Guard's. Stacking counts a shared penalty once, and taking either one off leaves the other's. No node is added for the implied condition; the note names it.
  - Grabbed, Restrained, Paralyzed and Confused: Off-Guard's -2 circumstance to AC. Their other rules are in the note: Grabbed's DC 5 flat check on manipulate actions, Restrained's ban on attack and manipulate actions, and so on.
  - Immobilized: no numbers, a note only. Restrained overriding Grabbed changes no number.
  - Unconscious: -4 status to AC, Perception and Reflex, and Off-Guard's -2 circumstance to AC. Blinded's -4 to Perception is the same status penalty, so it is already counted. Prone isn't carried: its attack penalty is moot, and its AC penalty ties with Off-Guard's. The note covers falling prone and dropping held items.
  - Dying N: Unconscious's effects, with the value as the node `conditions.dying` and a note (dies at dying 4, less doomed). Dying 0 is no condition. Recovery checks and wounded are the host's.
  - Encumbered: Clumsy 1 (-1 status to Dex-based checks and DCs, under Encumbered's own source) and -10 untyped to every `speed.*` node. Converted speed nodes have `data.min: 5`, so no penalty takes a Speed below 5 feet and a Speed of 0 stays 0 (doc 03, Floor). A Monster Lab `bonus` or `set` on a Speed is an edit of the number itself, so the edit (`addToNumber` in `pf2e/apply.js`) drops the edited node's `min` and a GM can set 3 or 0; a penalty then leaves a Speed already under 5 where it is. A character's speed nodes will need the same `min`.
- Fascinated: -2 status to Perception and every skill. The ban on unrelated concentrate actions and how it ends are in the note.
- Deafened: no numbers. Its -2 is only to initiative and Perception checks that involve sound, and the engine has no node for either, so the note gives it with the DC 5 flat check for auditory actions.

Effects name generic nodes and read the attribute from the node, never a document path or a creature-only table, so the same object works on a converted creature or a character. For a valued condition, value 0 has no effects, and the value is play-time state held by the host: to change it, `removeCondition(dag, key)` and load the new one. `removeCondition` takes any condition, and an alias such as `flat-footed`. explain() names the condition as the source, and status stacking keeps only the worst penalty. Losing current HP to Drained is the host's job, like durations.

### Templates → Engine Game Objects

`pf2e/templates.js` (Phase 5) applies a pfsrd2-data monster template or family by reading its own `changes` and `effects`, as pfsrd2-data-api's Go template engine does. Each function follows the Go function of the same name, quirks included, so the document matches what `POST /templates/apply` gives the Lab and Encounter Builder today. `tools/template-parity.mjs` checks this (doc 12, Phase 5).

- `applyTemplate(creature, template, selections)` returns the creature with the template applied, as a new pfsrd2 document. Targets are JSONPath-like strings (`$.defense.ac.value`, `[*]` wildcards) and conditionals a small comparison language (`$.creature_type.level <= 1 && ...`, `default`). Within one change, effects on the same target and operation form a group. `adjustment` takes the first effect whose conditional holds; `add_item` takes every one. A changed number is also changed where it shows in its ancestors' `name`, `text` and `formula`. From schema 1.4, special senses get the ability shape afterwards, as Go does for every template.
- `applyTemplateResult(creature, template, selections)` returns `{ creature, patch_doc }`: the same creature, and the patch document pfsrd2-data-api's Go engine sends with it (055m), op for op. `applied_patches` has a group for each change, answered selection (with `selection_id`) and then the undead strip that changed something (null if none did), each RFC 6902 ops as `wI2L/jsondiff` v0.7.0 makes them (`goDiff`). `selections` lists the template's choices whose conditional holds, plus any the caller answered whose conditional doesn't, with `unmet: true` (qrc8p: the pick still applies, and the GM can see it and clear it; an answer that picks nothing doesn't count), and `applied_selections` the ids that changed something. Go diffs the whole creature at every step, which costs about 7 times `applyTemplate` in goja, so this copies and diffs only the parts of the stat block a step's targets reach. Every other part is checked against what was last seen of it, and on any difference the apply is recorded again in full (and `warn` is told). Parity compares the patch document as well as the creature.
- `templateObject(creature, template, selections)` gives the same numeric changes as a game object (`pf2e:template:<game-id>`, named for the template), so loading it over the creature's own object makes `explain()` name the template. It has one untyped modifier per converted number the template changes. A number computed from another gets only its own share: a Strike's 2nd and 3rd attacks follow its 1st, and HP's Con × level part follows the level change, so the template's HP line is the rest of its HP change. A template writes the printed number, as a Lab edit does, so a number it takes below a penalty floor is a `set`, not a modifier: the jiang-shi's −10 feet on a 10-foot walk gives 0, as in Go, where a −10 modifier would stop at Speed's 5 feet. Changes with no node, such as a damage entry it adds or a DC in an ability's text, are only in `applyTemplate`'s document; the object's `elsewhere` lists their paths.
- Built so far: `adjustment` and `add_item` (hgv6.2), enough for Elite and Weak. All four files (Elite and Weak, both editions) match Go on all 4,563 published creatures, 18,252 creature-template pairs, and on all of them each converted number resolves through `templateObject` to the number `applyTemplate` writes. Then the numeric operations (hgv6.3): `replace`, `raise_to` (only upwards), `size_increment` (along Tiny to Gargantuan, clamped, renaming the size trait), `replace_highest_with` (the fastest Speed becomes the item, at that speed), `replace_one_die` (one die of a Strike's damage becomes another type), `set_reach`, `value_from` (a path, `/ N` rounded down to 5 feet, `| max`, `| min` and the GM Core `*_for_level` tables from `pf2e/tables.js`, with `minimum`) filters on a field (`[?(@.value >= 10)]`), and `no_op`, which does nothing. No published template besides Elite and Weak uses only these, so they were checked on derived templates: each of the 61 templates and families that uses them, cut down to just those effects, matches Go on every creature, 278,343 pairs (253,686 of them changed). Then the rest (hgv6.4):
  - `add_item` in full: a movement of a type already there is raised if faster, else left; a name already there (any case) has its value raised if lower, else is left; a bare `name` joins a list of strings as a string, a list of items as `{ name }`. `value_from` into an item sets its value, and a speed's name follows (`swim 15 feet`).
  - `level_value: { times: 0.5 | 1 | 2, minimum? }` on an `add_item`'s item, in place of a `value` (6vuhg; 521-architect monster-lab.md §3): a number print makes equal to the creature's level, half of it or twice it. The value is `times` × level rounded down, never under `minimum` (0 when absent), and it stays marked: each later level change, a template's or a `level` step's in either mode, moves it by the difference, right after the effects that changed the level, so a GM's own bonus stays. The item's `name`, `text` and `formula` follow, but an equal number that is a distance, a duration, dice, an ordinal, a level, a DC or an AC stays: "fast healing 6 (within 6 feet)" becomes "fast healing 7 (within 6 feet)". So it isn't for a Speed or another distance, whose name would stay behind. `move` leaves it out of its table, and `moveItem` moves a borrowed one too. When it meets a same-name item (a resistance or weakness: with the same modifiers), one entry stays with the higher value and the mark, its `minimum` raised to the unmarked one's value: a printed 7 with Unkillable at 6 stays 7 and is 8 at level 8. A bad mark, a mark with a `value` or `value_from`, or a marked `add_items` item with no number fails the apply before anything in that change applies; a bad one already on the creature is left alone, with a warning. An embedded family's options (`creature_type.family`) are never touched. No published data uses it yet.
  - `remove_item` (by exact `name`, or `names`, a list, the same as one removal per name, c6b6; both together, or a `names` that isn't a non-empty list of strings, is an error; in a picked option, each missing name is its own missing-removal entry), `remove_all_except` (keeps one movement type), `add_modifier` (unused by any published template), and `add_strike`: a natural Strike copied from the melee Strike with the lowest average first damage, with the item's weapon, traits and damage type and only that first damage, unless a Strike's weapon already holds the weapon or a `skip_if_weapons` one as whole words.
  - `add_items`: the template's abilities (every change's, then its own) by name filter, from its `sections` tree, or the whole pool, a sense (by its `ability_category`, never its name: u07x, as every ability pfsrd2-data grants has one; Go also goes by name until its half lands, which no published template reaches) going to special_senses; an ability is an object, never a bare string; into offensive_actions, a plain ability gets the wrapper real creatures use. A name already in the list is not added again. A template with abilities but no changes adds each one where its `ability_category` puts it.
  - For Mana Wastes Mutant (e9zx7; the rules are on PFSRD2-Parser-03mm):
    - `add_strike` with `item.copy`: `"highest"` copies the melee Strike with the highest average first damage. `"agile"` copies the highest agile one or, with none, the highest cut to three-quarters (the dice step down until their average fits, the rest is the flat bonus; never more than the source's average). "Most damaging" looks at the first damage entry only. A copy's multiple attack penalty follows its own traits. `item.extra_damage` lists entries to add after the copied one ("plus Grab").
    - `increase_reach`: every melee Strike's reach grows by `value` feet, from 10 when its Reach trait has no number, from 5 when it has no Reach trait (the `item` is added). With the target `[*].attack` it also counts for Strikes `add_strike` adds later, so the order of the picks doesn't matter. That holds within one apply: a Strike from a second apply of the template doesn't get it.
    - `value_from: "<path> | max * 0.1"`: an exact fraction, rounded down, at least 1. A hydra's heads are HP entries too, so a target of `hitpoints[*]` raises them by the body's share; `$.defense.hitpoints[0].hp`, for the target and the value, is the body only.
  - `set_tradition_skill`: the skill of each spell tradition the creature casts in (Arcana, Nature, Occultism, Religion) takes the value.
  - Selections, by id `c<change>/e<effect>`: `option_indices` (at most `max`), extra `effects`, `skill` for a `choose_skill` (written into the ability's name and text), and `spell_swaps` for a `replace` with a trait `constraint` (same rank, cantrip for cantrip), which need `applyTemplate`'s `resolveSpell` option (an entry id or a game id → spell document). A swap names its spell by `replacement_entry_id`, `replacement_game_id` or both; the entry id is resolved first, then the game id (quck; 521-architect docs/architecture/content-ref.md, "Entry ids"). Two or more swaps replace the original spells all at once (dlgs): A→B with B→C gives B and C, and A→B with B→A swaps them; a spell named twice is a bad selection. An unanswered selection takes its `default` option. Each chosen effect applies as its own change. Caller mistakes throw `bad selection: ...` with `code: 'bad_selection'` (pfsrd2-data-api sends a 400); an error from `resolveSpell` itself goes on unchanged. The patch document lists a selection only if its `conditional` holds on the creature as the template's changes left it (4dqj: Air's sub-8th fly Speed is not offered at 9th); one not listed takes no default, but an answer to it still applies, so a saved answer never becomes a bad selection.
  - `choose_deity` (w6dve; `pf2e/deity.js`; 521-architect monster-lab.md §1, "A choice can take a deity"): an option that takes any published deity, in place of `effects`. How to read a deity is the engine's; `parts` says what the page takes and where it goes. Built for the Divine Wardens (279 and 581) so far.

    ```json
    { "name": "Another deity", "choose_deity": {
      "from": { "type": "deity", "edition": "legacy" },
      "except": ["<entry id>"],
      "parts": {
        "alignment": { "traits": ["<the Lawful, Neutral, Chaotic, Good and Evil trait objects>"] },
        "sanctification": { "replaces": ["c4/e0"], "effects": { "holy": ["<effects>"], "unholy": ["<effects>"] } },
        "font": { "replaces": ["c6/e0"], "effects": { "heal": ["<effects>"], "harm": ["<effects>"] } },
        "cantrip": { "replaces": ["c7/e0"], "effects": ["<effects first>"], "name": "Divine Warden Innate Spells", "spell_type": "Innate Spells",
          "spell": "<link to divine lance>", "neutral": "<link to daze>", "dc": "<value_from>", "attack": "<value_from>" },
        "domains": { "count": 2, "effects": ["<effects first>"], "name": "Divine Warden Domain Spells", "spell_type": "Cleric Domain Spells",
          "focus_points": 1, "advanced": { "level": 10, "focus_points": 2 }, "dc": "<value_from>" },
        "weapon": { "target": "$.offense.offensive_actions[?(@.name=='Faithful Weapon')].ability", "text": "... favored weapon, in this case {weapon}. If ..." }
      } } }
    ```

    - Every part is optional, and they apply in the order above, whatever order the data has. An unknown part fails the apply. `test/fixtures/choose-deity.json` has both families in full.
    - `from.edition` is only what a list opens on: the engine takes either edition. `except` lists the entry ids it refuses.
    - `alignment`: the deity's `alignment` in full words (LG → "Lawful Good") with a trait per word. "No Alignment", "Any" or no field leaves the creature's own. `replace` adds no missing field, so a creature with no `alignment` gets the traits only, as with print's sample.
    - `cantrip`: `spell` always, or, when `neutral` is given, `neutral` for a neutral deity and one whose alignment is "No Alignment" or "Any". A deity with no `alignment` field is unknown, not neutral, so where the page has `neutral` it is a question, and no entry is added until it is answered. `attack` goes with `spell` only.
    - `cantrip` and `domains` add a spell entry at half the creature's level rounded up (1 to 10). `domains` adds each picked domain's spell, and from `advanced.level` its advanced one with `advanced.focus_points`. Alternate domains aren't offered.
    - `weapon`: replaces the ability's `text`, `{weapon}` being "a dagger" or "jaws", and adds the weapon's link. No Strike.
    - `replaces`: the page's own selects this part's value wins over. An answer to one isn't applied, whichever comes first, even while the deity's question is open; it is listed with `replaced_by: "<selection id>"`.
    - The choice is `{ id, option_indices, record, answers? }`. `record` is a full ref (`entry_id`, `game_id`, `version`, `name`), and any other field on it is ignored (Monster Lab keeps `edition` there); `answers` is `{ domains: [ref, ref], font: "heal" | "harm", weapon: "<name in lower case>", sanctification: "holy" | "unholy", cantrip: "divine lance" | "daze" }`.
    - The listed selection gets `questions: [{ id, description, count, optional?, open?, options }]`, one per part print leaves open. An answered one stays listed, so it can be changed; `open: true` means it still needs an answer. `options` are full refs for domains, `{ id, name }` for the rest. A part with one possible value has no question, and an open question never fails: what is known applies.
    - An answer the deity doesn't offer, one too many, or one for a part the page doesn't take is left out and listed in `dropped_answers: [{ id, answer }]`.
    - `missing: [<part id>]` names the parts the page takes that the deity has nothing for, in the order above; absent when there are none. A part with a question, open or optional, is never in it. `alignment` is in it for "No Alignment", "Any" and no field; `sanctification` for a deity that allows neither. It isn't the result's top-level `missing` (removals that found nothing).
    - `resolveRecord(ref)` is an `applyTemplate` option beside `resolveSpell`. It takes the choice's `record` as sent, or a link's `{ 'game-obj', aonid }`, and returns the document, a list of every match, or undefined. It is called for the deity and each of its domains. Documents must be plain JS data (under goja, parsed with JSON.parse, not Go values). Return every match: two different entries fail the apply as a fault in our data, and so does a domain it can't find. No deity named, one not found, one in `except` or no `resolveRecord` is a bad selection. Its own error goes on unchanged.
  - `set_moral_axis` (3shq): "it becomes evil" in the Lich, Siabrae, Vampire Nosferatu and Vampire Vrykolakas families. `{ target: '$.creature_type.alignment', value: 'Evil', item: <the Evil trait> }` sets the alignment's moral word (NG→NE, LG→LE, N→NE, CN→CE); the alignment traits follow one per word, a word already there keeping its trait and the value's word, if new, a copy of `item` (an ethic word with no trait gets none), where the first alignment trait was; `creature_types` swaps the old word for the new. Only `Neutral` or `<Lawful|Neutral|Chaotic> <Good|Neutral|Evil>` changes: an alignment already of that moral word, `Any`, anything else, or none (a remastered creature, which warns that the target resolves to nothing; Go is silent) is left as it is. The Go half and the families' data effects follow it.
  - The undead strip: when a template makes a living creature undead, its abilities that need a living body go (a disease, an olfactory aura, Deep Breath, Hold Breath, and on a skeleton Swallow Whole). Its creature types stay (kgnp, Devon 2026-12-27); a family that prints the loss of its living traits will drop them as data (PFSRD2-Parser-i48u.2).
  - A path's `[N]` picks element N in both engines (Go since pfsrd2-data-api #161, 4d140e0; no published template uses one). Where the engine goes past Go (brnt): `applyTemplate`'s `warn` option (a function taking a message) hears what Go leaves silent: an effect other than an add whose target isn't on the creature; a pool ability no `add_items` names, counting select options, single or bundled, which Go's own warning misses (the cryptid families); and a named ability sent to a list other than its `ability_category`'s, checked on every option, chosen or not. Warnings don't change the document.
  Every recorded parity pair matches Go, the data-api's golden selection cases included, and all 687 template and family files match Go on the five sample creatures. The full corpus sweep is hgv6.5.
- Which file a creature gets: the data-api's `template_game_id` path fetches the template's `alternate_link` for a creature of the other edition. Elite and Weak link remastered (Monster Core) to legacy (Bestiary) both ways, and the parity runs cover every creature with all four files. Choosing the file is the caller's job; the engine applies the one it is given.

### Monster Lab steps (`pf2e/apply.js`)

Monster Lab stores a creature as a base plus steps (521-architect `docs/architecture/monster-lab.md`). Two functions here run its engine steps, and the Lab's API (under goja) and its web app both call them:

- `tagItems(doc, origin)` gives each object in an array a `lab_id` of `<origin>.<slug>.<nth>`, unique within its list. The slug is the first non-empty of `name`, `damage_type`, `effect` or `type`, lowercased with other characters as `-`. Items that already have a `lab_id` are left alone. `untagItems(doc)` removes them.
- `applyStep(doc, step)` returns `{ doc, status: 'applied' }`, or `{ status: 'waiting' | 'failed', reason }` with the reason in plain words. It never changes `doc`.
  - `target` is a JSON Pointer whose list items are written `@<lab_id>`. A position is allowed only in an array of plain values.
  - Waiting: the target's item or field isn't there. Failed: the step can't apply where it points (an unknown kind, a bonus on a non-number, a position into a list of items).
  - `bonus` with `on: 'value'` adds `amount` as an untyped modifier, so GM bonuses always stack. Where the converter models the number, the change flows through the DAG (Con moves HP and Fortitude); any other number is added in place.
  - A value bonus on a damage `formula` adds to its flat part (`1d6+2` and +2 give `1d6+4`; a flat of 0 is dropped), so it stacks with what Strength moves. A formula that isn't dice and/or a number fails. Changing the dice is a `set` of the formula.
  - Printed text follows a changed number: a speed's `name` (`fly 25 feet`), a save's `text` (`DC 41 basic Will save`), and its ability's prose: `text`, `effect`, the four degrees of success and each affliction stage's `text`, matching whole numbers only (`DC 41`, not `DC 410`; `2d6`, not `12d6`). The prose is left alone while another save or damage entry of that ability has the old or the new number, or no longer appears in it, so it can go stale but is never wrong. Every mention of the DC in the ability follows, an `Escape DC` included: the books print an ability's Escape DC equal to its save DC (Radiate Cold: `immobilized (Escape DC 37)`). Damage is rewritten only where the prose says it once, since a second `1d4` is often something else (`for 1d4 rounds`).
  - `proseSpan(ability, entry)` gives `{ field, start, end }`, where the ability's `text` or `effect` (only those) states the save's DC or damage formula, for the Lab to make clickable; null unless it is said exactly once and no other entry shares it. It is computed, never stored on the creature.
  - A set on an ability damage entry's `damage_type` or `persistent` rewrites the words that say it, `<formula> [persistent ]<type>` ('2d6+2 force' to '2d6+2 mental'), where the ability's prose (any degree or stage) says them exactly once and no other entry of the ability shares them, before or after, nor are they the tail of a longer formula ('4 fire' in '1d6+4 fire') (h1hn.65); otherwise the text is left. `damageWordsSpan(ability, entry)` gives that place, or null, so the Lab can say where the text won't follow. In pfsrd2-data, 3,389 of 3,621 plain entries and 391 of 401 persistent ones are said once.
  - `bonus` with `on: 'roll'` leaves the value alone and appends `{ name: note, type: 'stat_block_section', subtype: 'modifier' }` to the `modifiers` of the nearest object holding it. With no note, the name is the signed amount, such as `+2`.
  - `set` writes the value. On a number it is stored as the difference from the current value, so the value lands as typed and what it is built on still moves it. On an item it keeps the item's `lab_id`.
  - `level { by, mode }` changes `/stat_block/creature_type/level` by `by`, a whole number other than 0.
    - `keep` changes only the level, at any level: a typed level is never refused.
    - `move` also moves each number by the difference, between the old and new rows, of its nearest column in the GM Core creature-building tables (`pf2e/tables.js`). The column is read from the number as it stands, so earlier GM edits shape it and survive. Each number moves once, as a delta in place; nothing is re-derived through attributes (HP doesn't get Con × level again).
    - What moves: AC, Fort/Ref/Will, the main HP pool, Perception, every skill, each Strike's attack bonus (its later attacks with it, keeping the multiple attack penalty) and its first damage formula (below), each spellcasting entry's DC and spell attack, every ability save DC (spell DC table) except a flat check's (`save_type: Flat Check`, such as `DC 15 flat check`: it doesn't scale with level, h1hn.27), each resistance and weakness value in every HP entry (GM Core's Resistances and Weaknesses table, p. 119, columns maximum and minimum, the same as the Gamemastery Guide's Table 2-8; a9t6): a value keeps its place between the old level's minimum and maximum, rounded, so a smaller one never overtakes a larger one. One printed over the maximum stays as printed going up, or rises to the new maximum if that's higher, and going down shrinks in proportion (v × new maximum / old maximum). One under the minimum moves in proportion to the minimum, never below 1. Where the old level's minimum and maximum are the same (level −1), a value counts as at the maximum. Halves round up, and a move up then back down needn't give the printed value back (20 at level 1 stays 20 at 10, then is 5 back at 1). Rule from monster-lab and 521-Design; Skeleton Guard's fire 5 at level −1 is 9 at level 6, not 13), and each Recall Knowledge DC, by the difference in GM Core's DCs by level (p. 53), so a rarity adjustment stays (bd rmj3; a template that changes the level, such as Elite or Weak, moves it the same way). DC text and ability prose follow as for `bonus`. Attributes, speeds and ability damage stay.
    - A Strike's damage formula: its column comes from the Strike's average damage, persistent left out; a formula that is not dice and/or a number keeps it. It moves by its flat part, unless GM Core's Strike damage table prints a different dice count at the two levels, or adding alone would print a flat part below 0, or a Strike with fewer dice than the table's at the new level would print a flat part over the table's (bd v7f8). Then it takes the table's dice count at the new level and the flat part that keeps the average; a natural attack's die steps up while the flat part is over the table's, and down while it is below 0; a manufactured weapon (pf2e/weapons.js) keeps its die; fewer dice come next, and the flat part is never below +0 (bd rkdr).
    - Failed when either level is outside −1 to 24, where the tables stop.
  - `roadmap { road_map, level, toughness? }` starts a creature from scratch (GM Core pp. 112–116). It sets the level and writes the six attribute modifiers, Perception, AC, Fort/Ref/Will, one HP pool, one Strike (the book's dice for damage, `bludgeoning` until the GM names a weapon; ranged for a sniper) and, for a magical striker or spellcaster, a `Spells` entry with a DC, spell attack and an empty `spell_list` for the GM to fill. Each number is its table's row at the level, in the column the road map names (`ROAD_MAPS` in `pf2e/rules.js`, the book's seven base road maps); unlisted stats are moderate, and where the book offers a choice the first one named is used. `toughness` (high, moderate or low) overrides the road map's HP column. Skills, speeds and special abilities are left to the GM; what the creature already has stays (the new Strike goes before its other actions, and the first HP pool keeps its other fields). Failed for an unknown road map, a level outside −1 to 24, a toughness that isn't high, moderate or low, or a creature that already has numbers. A book range (`20–17` HP) is its midpoint, rounded half away from zero.
  - `training { skill, rank }` sets a skill's or Perception's (`skill: 'perception'`) proficiency rank: untrained, trained, expert, master or legendary (521-architect monster-lab.md §4). The rank is stored on the entry, and the number moves by the proficiency between the old rank and the new one: trained and better add level + 2 per step above untrained (`proficiency` in `pf2e/level.js`), untrained adds nothing, so untrained to trained moves level + 2. The old rank is the stored one, or else Monster Core p. 7's usual rank at the creature's level (`defaultRank`, from `DEFAULT_RANKS` in `pf2e/rules.js`: skills trained, expert at 5, master at 9, legendary at 17; Perception expert, master at 7, legendary at 13), which is computed and never stored, so a `level` step leaves a stored rank alone and only the default follows the level. A skill the creature doesn't list is added as its attribute modifier plus the rank's proficiency (a Lore, named like `Sailing Lore`, uses Int), and waits while that attribute isn't there. A stored rank that isn't one of the five counts as the default. Failed for an unknown skill or rank, or a listed skill with no number; waiting while the creature has no level or no Perception. Only `value` moves: a skill's printed modifiers (`+28 in forests`) stay as they are, as in a level step.
  - `remove { target }` takes out the list item at `target`, written `@<lab_id>` (521-architect monster-lab.md §1). An item that is already gone waits. Any other target fails: a field, an item's field, or a plain value by position, since positions don't survive replay. Nothing else is needed for a Strike or Speed: each step rebuilds the DAG from the document, so a Strike's later attacks and damage go with it, and later steps that target it wait.
  - `add { section, item }` appends a copy of a hand-written item to the list at `section`. A missing list on an existing parent is made, and a missing parent waits. The item and anything nested in it get lab_ids from `tagItems` with the step's id as origin (`<step id>.<slug>.<nth>`), so every replay gives the same ids; any lab_id it came with is replaced. Fails for a section that isn't a list, or a list of plain values, or an item that isn't an object. Items go at the end, except a Strike (`offensive_action_type: attack`, melee or ranged) added to `offense/offensive_actions`, which goes in book order as equip's Strikes do: after the last Strike of its kind, a ranged Strike with none before it after the last melee one, otherwise first. A spell entry (`offensive_action_type: spells`) goes after the last spell entry, or else after the last Strike, or else first. A trait added to `creature_type/traits` goes in book order (eotr), as 4,784 of 4,789 published creatures and NPCs print them: a rarity trait after any rarity, an alignment trait after the last rarity or alignment, a size trait after those, and anything else before the first later name among the rest (alphabetical, ignoring case), the printed traits staying where they are; with `replaces`, too. Added to an entry's `spells/spell_list`, the item is a rank holding one spell (`{ level, level_text, cantrips?, constant?, spells: [spell] }`): a rank with the same level, cantrips and constant takes the spell alphabetically and keeps its own id, the spell getting the step's id; otherwise the rank goes in book order (ranks high to low, then cantrips, then constant lists), before the first rank that sorts after it. A rank's `N slots` sits in its last spell's count_text, maybe with a note (`self only; 4 slots`). A spell added last takes the slots part, after any note of its own (`; `); a spell left with no count_text gets `count: 1`, as printed, and a slots holder has no count. `remove` of a spell gives its slots part to the new last spell, and removing a rank's last spell removes the rank; the entry stays. `replaces` (a spell's lab id in the same entry; anything but a non-empty string fails, and only a spell_list takes it) takes that spell out first, as remove does, so a spell changes rank or becomes constant in one step; it waits when that spell is gone. Over the published creatures, removing the last spell of each rank and adding it back gives the printed rank in 4,859 of 4,897 cases; the rest are printed out of alphabetical order, with a rank twice, or with the slots before a note. A language added to `statistics/languages/languages` goes in book order (ly7c): alphabetical, ignoring case, before the first name that sorts after it, Common included (2,489 of the 2,490 published creatures and NPCs with two or more languages print them so: 'Aklo, Common'); with `replaces`, too. Skills are added through `training`, which keeps them in book order. Catalog items aren't added this way: a Strike comes through `equip`.
  - `add` with `replaces` (a lab id) takes that item out in the same step, so undo brings it back (h1hn.11: a borrowed claw for the creature's own, fire 10 over fire 5). For offensive_actions and the automatic, reactive and interaction lists it is found in any of the four, since one creature's automatic ability is another's reactive one; for any other list, in that list. The new item takes the old one's place when both are in the same list, except a Strike, spell entry or trait, which goes where `add` puts it. A `replaces` that's gone waits; one that isn't a non-empty string fails. (In a spell_list, `replaces` is the spell rule above.)
  - `moveItem(section, item, fromLevel, toLevel)` (not a step: the Lab calls it when the GM picks an item from another creature, then stores the result as an `add`) moves one item's numbers as a `level` step with `move` would, the item alone in a stat block at `section`: a Strike's attacks and main damage, an ability's saving_throw DCs and the DC in its words, a spell entry's DC and attack, a resistance's or weakness's value (section `/stat_block/defense/hitpoints/<n>/resistances` or `/weaknesses`). It returns `{ item, moved: [{ path, from, to }], left: [{ path, text }] }`, paths within the item. `left` is each number that stays as printed: a Strike's other damage, a DC or dice in words that didn't follow. At the same level nothing changes; outside -1 to 24 nothing moves and every number is left.
  - `add` under `/stat_block/statistics/languages` works on a creature with no languages object (990 of the 4,563 published): it makes the object first.
  - A creature_type repeats its traits as fields. In all 4,563 published creatures, `size` is the size trait, `rarity` is the uncommon, rare or unique trait (Common if none), and `alignment` is the alignment traits joined with spaces. After an `add`, `remove` or `set` on the traits, those fields follow. With no size trait left, `size` stays as it was; with no alignment trait, `alignment` is dropped. Removing a trait, or replacing it with an `add`'s `replaces` (26ld), also drops its name from `creature_types`, the plain list pfsrd2-display draws badges from. `add` doesn't write `creature_types`: nothing in the engine reads it. The reverse works for alignment: a `set` on `/stat_block/creature_type/alignment` to one of the nine alignments (`Neutral` is one word) replaces the alignment traits, one per word where the old ones were or at the front, tagged with the step's id, and `''` removes them and the field. Anything else fails, and it waits while the creature has no creature_type.
  - An ability's DCs are its `saving_throw` and `checks` (skill_check and action_check, PFSRD2-Parser-2cby) and those of its `degree_effects` (1n2za). `level` moves each on the spell DC table, a flat check's never. When one changes, by hand or by level, each `DC n` in the ability's words goes to the entry it's about: the only one with that number, or the one whose own `text` covers it, the longest first, so in `DC 33, … Escape DC 33` an edit of the save leaves the Escape DC. A degree's own DC is in that degree's words. If that can't be told, or some stored DC isn't in the words at all, the words stay as they were, except that a level move that gives every entry of one number the same new one needs no telling apart. All the words change at once, so no number changes twice.
  - A template's DCs are also rewritten once a change, not once a target (raose): a save of 22 and an Escape DC of 20 under Weak read 20 and 18. Any other number's text is written after each group of effects, since a later one may read a name or a formula.
  - An equipped item's gear line carries its data beside its name (pxjpz): `game_id`, `entry_id`, `entry_type`, `qty: 1`, `variant` for a grade of an item (its printed name), and `runes` and `material` when it has them, in the shape creature gear data has (PFSRD2-Parser-ow0r). A rune's `grade` is its level, given even for a rune with only one. A rune made with a choice keeps it as the data API writes it, `choices: { damage_type: 'fire' }` (4fnk6); one with none has no key. The line's name doesn't say it. If a rune or the material has no `game-id`, neither is written and `pending` is `'rune'`. A person's own item has no `game-id`, so only a name and links. A character's and a companion's gear lines are the same.
  - `set` on a gear line's name (`/stat_block/gear/@<lab_id>/name`) may carry `gear`, the line's data after the change (mchxw, 521-Architect): `runes` (the full list, `[]` for none; each needs `game_id` and `entry_type`, as a `material` does, and may have `choices`, which a material may not), `material` and `variant` (`null` takes the key off), and `game_id`, `entry_id` and `entry_type` together. A key left out stays, and `pending` goes. Only a line that has a `game_id` takes it; on any other only the name changes. A name changed without `gear`, as in every rune step saved before it, drops `runes` and `material` and sets `pending: 'rune'`: they're unknown, so readers check `pending` first, though `game_id` stays. The rest of the line (`qty`, `ammunition`, `attached`, `differs`) is left alone. A wrong shape, an unknown key, or `gear` on another target fails the step.
  - `equip { item }` and `unequip { target: /stat_block/gear/@<lab_id>, item }` take the item's catalog entry, which the caller resolves (521-architect `encounter-lifecycle-bridge.md`, "Gear in the stat block"). A printed block can't be split into armor, proficiency and Dex (doc 08), so both work as changes to the printed numbers:
    - A weapon adds a Strike after the last of its kind, based on the creature's best printed Strike of that kind, preferring one whose weapon is in its gear. A Strike wields a gear weapon when one name ends with the other, ignoring a plural and the gear's runes: gear `+1 striking warhammer` or `+1 daggers` against Strikes `holy warhammer` or `dagger`. The die, damage type and traits are the item's, less its rarity (no printed Strike lists one), with a distance written `20 feet` rather than the weapon entry's `20 ft.`, as printed Strikes write it; Strength is re-based (melee and thrown add it, propulsive half a positive one, other ranged none). Agile takes −4/−8. A ranged weapon gets a `Range` trait. Unequipping a weapon removes its gear entry and every Strike with that weapon. Unequipping any gear entry, a shield or armor included, also removes the Strikes of each weapon it links to (xymg): `+1 striking double-barreled musket with bayonet` links both, `steel shield with shield boss` its boss, `+1 staff with an owlbear claw talisman affixed` the staff, and a misprinted `+1 strikingcomposite shortbow` still links the bow. A Strike that another gear entry still holds by name stays: Jahsi's two daggers each link `dagger`, and taking off `+1 striking silver dagger` leaves the `disrupting cold iron dagger` Strike. A shield or armor swapped out with `replaces` takes its linked Strikes the same way (k4c8): a plain steel shield swapped in for Doorwarden's `steel shield with shield boss` takes the boss Strike off.
    - Armor adds its item bonus less any Dex over its cap. Its check penalty goes on every Str and Dex skill, and its Speed penalty on every Speed, whose name follows; a penalty never takes a Speed below 5 feet. A creature whose Str modifier meets the armor's Strength value (`strength_requirement.remastered_value`) takes no check penalty and 5 feet less Speed penalty, never a bonus. A creature wears one armor: equipping armor waits while its gear has an entry linking to Armor (explorer's clothing included, since it is armor too), unless the step swaps it with `replaces`. Without this, a removal undone in Monster Lab would put the old suit back on top of the new one. A few published creatures list two suits (Commander Arsiella Dei: `+1 leather armor` and `breastplate`; Kingmaker companions: `explorer's clothing` and armor), with an AC that counts one (Devon, 19rs): the suit adding the most AC (its bonus and potency, less Dex over its cap; the first in the gear on a tie), and clothing (catalog `statistics.category` Unarmored) only when no armor is worn. Unequipping a suit that isn't counted changes no numbers; unequipping the counted one takes its numbers off and puts the next one's on. So for unequip, and for a swap, the caller passes `worn`: each other armor gear entry's catalog entry, by lab id (`{ "<lab id>": item }`). One missing fails, naming the entry and its lab id. A known limit: 13 creatures have a gear entry that AoN links to Armor 22 (the gi) though it isn't armor (`religious symbol`, `tekko-kagis`, a venom), so equip ignores a link to Armor 22 unless the entry's name has the word `gi`, until that link is fixed in the data (bead 2cez). Unequip takes the same off, and gives the whole Speed penalty back even when equip stopped at 5 feet, as nothing records what equip took: a Speed of 10 with a 10-foot penalty goes to 5, then to 15.
    - A new Strike's attack is re-based on its attribute: Dex for ranged, and for finesse when Dex is higher than Str, otherwise Str. Damage keeps Strength.
    - Runes: a printed gear entry names them (`+2 greater striking warhammer`, `+1 resilient chain mail`, and after a property rune too, `+2 fire resistant resilient hide`); a composed item from the data API's `/items/apply` carries potency and resilient as item bonuses (`weapon_modes[].modifiers`, `defense.modifiers`) and striking as `damage[].dice_count`. A new Strike takes the reference's runes off and the item's on: attack bonus by potency, dice count by striking. Armor potency goes on AC and resilient on every save. An equipped item's gear entry is named with its runes.
    - `equip { item, replaces }` swaps a weapon in, for Monster Lab. `replaces` is the lab id of a Strike of the weapon's kind (either kind, for a combination weapon) with a bonus and damage dice. The new Strike is based on that Strike, rather than the best one, and takes its place. The old weapon's gear entry goes (the exact name over a longer one: `longsword`, not `silver longsword`), unless another Strike has the same weapon (a dagger's thrown Strike). A Strike that's gone waits; any other misuse of `replaces` fails.
    - A shield (`ac_bonus.bonus_type: shield`) adds AC only while raised. A creature holds one shield: equipping a shield waits while another is in its gear, unless swapped with `replaces`. The stat block prints this as an AC note, `21 with shield raised`. Equip writes the note as AC plus the shield's bonus, replacing an earlier one, and puts its Hardness, HP and BT on its gear entry as modifiers. It also adds the Shield Block reaction (Devon's call), unless the creature already has it. Unequip drops the note and Shield Block, unless another shield is held. The note follows every later AC change (a bonus, armor, a level move), on printed creatures too.
    - `equip { item, replaces, replaced }` swaps armor or a shield in one step, for Monster Lab. `replaces` is the lab id of the old gear entry and `replaced` its catalog entry, which the caller resolves. Armor: the counted suit's numbers come off and the new counted suit's go on, counting the new armor with the other suits in `worn`, so swapping a suit that wasn't counted for a weaker one changes nothing. A new shield's AC note is written over the old one's, and a printed Shield Block stays. The new gear entry takes the old one's place. A gear entry that's gone waits; a missing `replaced`, or armor for a shield, fails.
    - Property runes (the data API's composed item records them in `stat_block.runes` with form `property`): each one with printed extra damage adds it to the new Strike, as printed creatures carry it (flaming `1d6 fire`, wounding `1d6` persistent bleed; a greater rune deals the same), from `PROPERTY_RUNE_DAMAGE` in `pf2e/rules.js`. A legacy creature (`edition: 'legacy'`) takes `LEGACY_PROPERTY_RUNE_DAMAGE` instead, from the Core Rulebook: holy `1d6 good`, unholy `1d6 evil`, anarchic `1d6 chaotic` and axiomatic `1d6 lawful`; the rest deal the same in both editions. A damage entry with `rune` (the base name, no grade) is what the rune's published effect added to the item: it's left out when the table has that rune, and used when it doesn't (fc82.81). Every property rune's name goes into the gear entry (`+1 striking flaming longsword`). Their other effects are prose, left to the GM.
    - A template applied before the equip (Elite, Weak, Ghoul) left its damage on the base Strike as a bare signed number with no damage type (`+2`, notes `Elite`). The new Strike copies those entries after its own damage, as it inherits the attack bonus. Templates don't run again after gear, which would break stack order and count the attack bonus twice. No printed Strike has an entry of that shape (13,778 checked), so the shape is enough to recognise one.
    - A combination weapon (axe musket, cane pistol) has a melee and a ranged mode, each with its own damage, traits and range. Equip adds a Strike per mode, each based on the creature's best printed Strike of that kind and carrying the item's traits plus the mode's, as printed creatures carry them. A mode with no printed Strike of its kind is left out; the weapon fails only when no mode can be based. With `replaces`, the mode of the replaced Strike's kind takes its place and the other is added. Unequip removes both.
    - Encounter Builder runs equips before unequips, so a loadout swap bases the new weapon on the printed Strikes, the old one included.

## Conversion Strategy

Phase 1: **Creatures and templates** — prove the engine can replicate what pfsrd2-data-api's template system already does, but with richer capabilities.

Phase 2: **Conditions** — add game state management that doesn't exist today.

Phase 3: **Equipment** — weapons, armor, shields with their modifier effects.

Phase 4: **Character building** — ancestry, class, feats, spells. The full character creation pipeline.

Each phase builds on the last. The DAG grows more complex but the resolution model stays the same.
