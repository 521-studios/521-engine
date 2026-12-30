# Choices and Records

Status: **DRAFT** (521-engine, 2026-12-26), for 521-architect's review. No engine code is scheduled. Devon (2026-12-26, via the PM): write this doc, then the character schema and a hand-made fighter, which are `schemas/lab-record-0.1.schema.json` and `test/character-format.test.js` (#86). 521-architect's review of #86 (2026-12-27) added `{pick}` in `from` and an effect's own `level` (§2, §3), and expansions (§2). Written against labs.md as merged in 521-architect #95 (7c65baf), plus #96.

This is how the engine carries out the Labs model in 521-architect's `docs/architecture/labs.md` (`fc82`). That doc owns the product model, the published file format and what users see. Where the two disagree, labs.md wins and this doc is fixed. It covers what labs.md §11 leaves to the engine:

- how a record's `choices` and `grants`, and the answers to them, become nodes and effects (§1, §2, §4);
- ranks, which need their own rule (§3);
- replay: which answers apply, why it always ends with one result, and what happens when something can't be fetched or resolved (§5);
- `.js` overlays: how they are written, built, hashed and loaded, in the browser and under goja (§6);
- what the engine checks to keep user-written records declarative (§7);
- what the engine needs from format 0.1 (§8), and how to measure speed before building (§9).

Background read for it: PSRD-Engine (`~/PSRD-Engine`) and PCGen's source (`github.com/PCGen/pcgen`, LGPL 2.1, ideas only, no code). What they taught us is in labs.md §5 and §6, and in §10 here.

## 1. Records and applications

A **record** is a game object (doc 02) with two more optional fields, `choices` and `grants` (labs.md §5). A class, an ancestry, a feat and the built-in `pf2e:rules:character` record are all records. An entry in a choice's `options` is a value or, since fc82.6.1, `{ id, when }`: an option that holds only while a node is in range (§4).

An **application** is one use of a record in a build. Its id is a path:

| Brought by | Application id |
|---|---|
| the build itself | `root` |
| a step that picked it | the step's id (a ULID) |
| a grant in another application | `<parent application>/<grant id>` |

- **Picked or granted is read from the path.**
  - A path that ends in a grant id is granted: `root/attack-of-opportunity` and `01JE…/<grant id>` both are.
  - A path that is a single step id is picked.

  explain() shows it ("granted by Fighter 1", "Fighter feat 2nd").
- **Every effect's source is its application**, not its record: `source: '<record id>@<application id>'`. `DAG.load(obj, registry, { app, level })` does this (step 4 PR 2); without `app` it uses `obj.id`, so a second copy of one feat would merge with the first (labs.md §11 point 2).
- **Choice and grant ids may not contain `/`, `@`, `.`, `*`, `{` or `}`.** The path uses `/`, an append's source must be one name segment (doc 13), and the rest are taken by targets.

**Nodes a record adds.** Today `load()` refuses a node that already exists. Instead:

- A node name may include `{app}`, which is filled with the application id: `feats.{app}.uses` (`load()` fills it in node and damage names and pointers, targets, `from` and `args`, and build() in a choice's (§2); not yet in `where`). Such a node belongs to its one application and never clashes. A record uses it for state each copy must keep apart.
- A node without `{app}` is global. The first application to declare it, in load order (§5), creates it.
- A later declaration of the same node shares it, whether from another copy of the same record or from a different record. If the later one gives a different `base` or `data`, its declaration is ignored and its application is marked `node_conflict` with both sources named. Its effects still apply.
- Whether an expansion (§2) runs depends on the root alone: under `new`, it runs, once, unless the root itself declares the node. A node another record also declares is then shared by the rule above (the expansion loads at level 0, so it declares first, and a record giving a different `base` or `data` is marked `node_conflict`). So the result doesn't depend on which record applied first.
- The same goes for damage nodes: a global damage node is shared, and a second declaration's effects still apply to it.
- **A weapon is its own Strike** (521-architect, #92): two daggers can carry different runes and different edits. So a weapon record puts `{app}` in every node it owns. Its overlay says which Strikes it has and which of the published record's `weapon_modes` each uses: `strikes: { melee: { mode: 'melee' }, thrown: { mode: 'melee', kind: 'ranged' } }` (18 published weapons have a melee and a ranged mode, and a dagger can be thrown). Its nodes are `strikes.{app}.<strike>.attack`, `.map2`, `.map3` and `.damage`, with no pointers: the character document places each Strike (PR 4). The name, traits, range and damage type come from the published record, through the same code Monster Lab's equip uses. Wildcards such as `strikes.*.melee.attack` still reach every copy, since `{app}` fills one segment. Two equipped daggers are then two Strikes, with no marks, and an effect on one leaves the other alone. Built in step 4 PR 4: `load()` fills `{app}` in damage names and in pointers, and a damage node may have no pointer (`applyTo` skips it; the host reads it through `explain()`).
- **A second copy of a record that isn't `repeatable`** is applied, shares the first copy's global nodes, and is marked `repeated` (labs.md §5: marked, never refused).

## 2. Choices become effects

A **slot** is `<application id>/<choice id>`. It exists when its application is in the build and the character's level (§5, "Level") has reached the choice's `level`.

**A picked record** becomes a new application named by the step's id, and its own `choices` and `grants` open in turn.

**A picked value** runs the choice's `effects` with `{pick}` filled in:

- **`{app}` in a choice** (its effects, `count`, `pool` and filter nodes) is the application that offers the choice, not the pick's step: `count: { node: 'feats.{app}.uses' }` reads that copy's node.
- `{pick}` stands for one whole segment of a target or a `from` written in the record: `skills.{pick}.rank`, or `from: 'attributes.{pick}'` for a class DC that follows the key attribute the player picked. Never part of a segment, and never a value. A filled `from` naming a node that doesn't exist makes the answer wait, as a target does.
- The value must match `^[a-z][a-z0-9_]*$`. A step whose value doesn't is not applied: it waits with the reason "not a valid name". Refusing it outright belongs to the write and import checks (§7), so one bad answer never fails a build.
- **The filled target must exist,** or the choice says `new: '<expansion>'` (below).
- **Without `new`, a target that doesn't exist yet makes the answer wait,** since a record that adds the node may still arrive.

**Expansions: nodes made on first use.** A new node needs more than itself: a Lore needs a rank node, a modifier node, and the effects that put Intelligence and proficiency into the modifier. If each record that grants Legal Lore declared those, two of them would add Intelligence twice (`ability` has no stacking rule, so it sums), and a Lore the player makes up would get no number at all. So the root says how such a node is built, once:

```js
expansions: {
  skill: {
    nodes: { 'rank.skills.{new}': { base: 0 }, 'skills.{new}': { base: 0 } },
    effects: [
      { target: 'skills.{new}', from: 'attributes.int', bonus_type: 'ability' },
      { target: 'skills.{new}', compute: 'cmp:…', args: { rank: 'rank.skills.{new}' } },
    ],
  },
},
```

- **`new: 'skill'`** on a choice or on one of a record's effects says its target may be a node of that expansion. For a pick, `{new}` is the pick. For an effect, it's the segment of the target that stands where the expansion's node name has `{new}`. A target that matches none of the expansion's node names is refused when the record loads.
- **It runs once,** the first time a name is used, whoever uses it. Its nodes and effects are the root's, with source `<root id>@root/new:<expansion>:<name>`, and load at level 0. A later record naming the same node uses it and adds nothing. Two records that grant Legal Lore share one Lore, counted once.
- **`data.label`** on the new nodes is the pick's `name` when it has one (a Lore the player names), else the name.
- **`args`** are filled like the rest and passed to the module, which gets `{ graph, args }`. One proficiency module then serves every skill. The DAG passes an effect's `args` to its module, copied and frozen once (step 4 PR 2); filling them is build()'s.
- **Who may declare one:** the root and other reviewed records. A user record may name one with `new` and may not declare one (§7).
- The core skills could be made the same way, at the start of every build. That's for the build work to decide, by speed (§9).

**A number choice** has `number: { min, max }` and a `node`. Its pick is `{ "number": 5 }`, written to that node as a `set`. Only the root record's level choice uses it today (§5).

**Counts, pools, filters, `distinct` and repeats are checked at the end** (§5, step 6), never while answers are applied.

- **`count`** defaults to 1.
- **A shared pool** (Devon, 2026-12-26: "choices can spend from a shared pool as well as having their own counts") is a number node, so any record can add to it.
  - A choice names it with `pool: '<node>'`. Each pick spends 1, and every choice naming the node spends from the same budget.
  - A choice with a pool and no `count` has no limit of its own. With both, a pick must fit both.
  - PCGen's per-pick cost (`choicesPerUnitCost`) is left out until a rule needs it.

## 3. Ranks

PF2 has two kinds of rank change, and neither stacking rule in doc 03 does both:

- **A grant:** "you become an expert". It never lowers a higher rank, so it takes the highest.
- **An increase:** "increase your proficiency rank by one step". It raises whatever rank you have at that moment.

Adding increases on top of grants is wrong. Trained at 1, increased to expert at 3, then granted expert at 5 is expert, not master.

So a rank is a node with `data: { fold: 'rank' }`, and its effects are of two ops:

- `{ op: 'rank', value: 2 }` grants trained (1), expert (2), master (3) or legendary (4).
- `{ op: 'increase' }` raises by one.

Each effect carries the level of its application:

- The root's level is 0.
- Any other application's level is the higher of two: its own choice's or grant's `level`, and the level of the application that offered that choice or grant.
- A value pick's effects take the same rule, with the choice's application as the parent.
- **An effect may carry its own `level`,** as Skilled Human's "at 5th level, you become an expert in the chosen skill" does: `{ target: 'rank.skills.{pick}', op: 'rank', value: 2, level: 5 }`. It counts from the higher of that and its application's level, and only once the character's chosen level reaches it (labs.md §5: "or later if it says so").

A feat taken at 8 whose inner grant says level 1 therefore folds at 8, after the increases made at 3, 5 and 7. Resolving folds level by level, from the node's base (0, untrained):

```
for each level, ascending:
  rank = max(rank, every grant at this level)
  rank = rank + number of increases at this level, never past 4
```

- An increase that would pass legendary is kept: false, with a reason.
- explain() lists the rank after each level that changed it, with the source of each step (`steps: [{ level, rank, sources }]`).
- Other ops on a rank node are refused when the record loads.

Built in step 4 PR 2: `load(obj, registry, { level })` gives each effect the higher of its own `level` and its application's, and a node with `data: { fold: 'rank' }` folds as above. A grant that changes nothing is listed kept: false too. An op that reaches the wrong kind of node by wildcard, or before the node exists, can't be refused at load, so it is listed kept: false with a reason. Which effects count at the character's chosen level (an effect's own `level` above it) is build()'s, in PR 3.

## 4. Filters

`from` is checked against the picked record only, at the end (§5, step 6):

- `type`, `traits` (all must be present) and `level` (`{ min, max }`) read the record's own fields. All conditions must hold.
- `any: [filter, …]` holds if one of its filters does: a fighter feat slot that also takes archetype feats, or an elf's two sets of ancestry feats from a versatile heritage (labs.md §5).
- A value written as `{ node: 'ancestry.trait' }` reads the character at the end.
- `{ list: 'skills' }` names a list the system defines. A value pick is either on it or `off_list`.
- A filter field the engine doesn't know marks the pick `off_list` with the field named, rather than passing silently.

**Conditional options** (fc82.6.1). An entry in `options` is a value, or `{ id, when: { node, min?, max? } }`: that option is on the list only while the node resolves within `min`..`max`, both inclusive plain numbers. So a picker must read `id` from an object entry. It shows an option whose `when` fails as disabled, not hidden, so the player sees it exists.
- `when` is read in the end check (§5, step 6) like any filter, so it only marks and never gates: a pick of it stays applied, marked `off_list` 'not in options'. That is the reason even on a choice with `access`, since asking the GM about access is the wrong advice there; a value not in `options` keeps the access wording.
- A `when` naming a node the build doesn't have marks the choice `bad_reference` once and isn't checked, so the pick gets no `off_list` too.
- The end state decides, not the order of steps: a voluntary Con flaw stored before the alternate boosts has no mark.

- **An option may carry its own `effects`** (fc82.39): `{ id, when?, effects: [...] }`. They run after the choice's own, through the same path and checks, when that option is picked: Canny Acumen's saves and Perception, or Specialty Crafting, where each option is its own switch. A pick runs one option, so a line's index (the choice's effects, then the option's) names one line. A value that isn't an option gets none of them, and when the choice has no effects of its own the mark adds "it changes nothing". User records can't use it: not needed yet, though it's plain data. An option may also have a `name`, which a list entry it adds takes.
- **`temporary: true` on a `rank` effect** (fc82.39: Ancestral Longevity's trained skill until your next daily preparations): it counts as a floor under the finished rank, so no increase builds on it. explain() keeps its line and, while it raises the rank, gives the rank without it as `lasting`. A choice's or option's `when` reads `lasting` ("you can't use it as a prerequisite") unless the choice is `daily` too. `nothing_new` marks the temporary pick when the lasting rank is as high, never the lasting one. Refused on any other op, and in user records.
- **`{pick}` in `where`** (fc82.39: Unconventional Weaponry's weapon): filled in its string values. A pick's effect may also have a wildcard target its record wrote (`strikes.*.*.familiar`), which applies though nothing matches it yet.
- **`taken_by: N` on an effect** (fc82.39): it counts only if its record or pick came by level N. Natural Skill trains a skill before the class only as a 1st-level feat, so taken at 5th it gives no other class skill. User records can't use it.
- **A grant may answer the granted record's choices** (fc82.39): `{ id, level, ref, answers: { <choice id>: answer } }`, for "you gain the Assurance skill feat with Athletics". An answer is a value, `{ value, name }` with the printed name of a Lore, or `{ pick: '{app}/<choice id>' }`, the value picked in the granting record's own choice ("in your chosen skill").
  - It runs as a pick does, with the grant as its source. It's never a step: `result.picks` gives it `grant`, the grant's path, instead of `step`.
  - Until the pick it reads is made, `open` lists the granting slot only. If that slot has extra picks, the one that counts (the smallest step id) is used.
  - It takes its place before anyone's own pick, so a person's pick there is the `over_count` one, and stays applied. An answer is never marked `off_list`: print gives it.
  - A choice the granted record doesn't have, or an answer nothing takes, is `bad_reference`. A `pick` that reads anything but `{app}/` is `bad_record`.
  - Crossing out the granted record whole drops its answers' effects too, since nobody can change them; a person's own pick there stays. An answer can't be crossed out alone: the step waits, 'an answer a grant gives: cross out the feat'.
  - User records can't have `answers`.
  - Backgrounds get theirs from the printed note, for Assurance and Additional Lore: a core skill or a Lore by name, or the chosen one. Any other note is quoted, as before.
  - `character.feats` entries carry `picks`: the feat's own value choices, by choice id, with printed names, whether a grant or a person picked them.
- **A choice with `new` and neither options nor a filter** (a Lore the player names) marks a pick the root already declares, such as Athletics, `off_list` 'not a new skill'.
- **`new` beside `from: { list }`** (fc82.45): the pick makes what the list lacks, and a value the build made as that kind isn't `off_list`. The choices that train or raise any skill have it, since a Lore is a skill: skill increases, a class's `skills`, Skill Training, Skilled Human, and a background's open skill choice. A picker offers the list, and a field to name a Lore.
  - `made: 'skill'`, beside a list or options, allows a value something else made and never makes one: Assurance, Automatic Knowledge.
  - The root's expansion may say how its names end: `names: { end: '_lore', text: 'not a skill or a Lore' }`. A pick with `new` or `made` whose made name ends otherwise (`athletcs`) is still made and applied, but `off_list` with that text. So a host adds `_lore` to the name a player gives.
- **A choice's own `when`** (fc82.45): `{ node: 'rank.skills.{pick}', min?, max? }`, checked as an option's is, with `{pick}` filled in. Its reason names the node and the bound: 'needs rank.skills.stealth at 1 or more'. The list, `made` and options are checked first; if one fails, `when` isn't read. An option's `when` and the choice's must both hold. It reads the finished build, so Assurance taken at 2nd level in a skill trained at 3rd isn't caught.
- **`distinct` as a string is a group** (fc82.45): every choice with the same string, on any application, is one distinct group, for "each time, choose a different skill". Both editions of Assurance share one. A grant's answer comes first, then the smallest step id; an answer is never marked, and one under a feat crossed out whole isn't in the group.
- User records can have `new` beside `from`, but not `made`, a choice's `when`, or a string `distinct`: a group could mark a published feat's pick.

The host uses the same filter to build the picker's list from the index. Only the check is the engine's.

**Prerequisites** stay prose for now (labs.md §5). A record may later carry a reviewed `prerequisite` module (§6) whose result only marks.

## 5. Replay

```
build(rootRecord, steps, loadRecord)
  → { status: 'done' | 'unfinished', missing, graph, applications, steps: [{ id, status, reason? }], marks, open }
```

**`loadRecord(ref)` is the host's, and synchronous.** It returns one of three things:

- the record: the published record merged with its overlay (§6), or a user record's copy;
- `null`, meaning no such record;
- `undefined`, meaning not fetched yet.

A composed item (fc82.23, content-ref.md: `{ base, modifications, json }`) is fetched from its base and modifications alone: the host makes it through the data API's item apply (GET for the first effect, then POST for each further one, in order) and returns `mergeOverlay(composed, overlayFor(base))`. **The host ignores `ref.json` when `base` is there:** it comes from the player, so a sword edited to 10d12 would otherwise count with no mark. The engine never reads it either.

The engine never searches. It sees only records that were picked or granted, which matches labs.md §5.

**Fetching without a round trip per level.** The engine exports `refsOf(rootRecord, steps)`: every record the build can need, collected in one go. That's possible because grants are known without fetching:

- grants of published records live in overlays, which ship inside the engine bundle (§6);
- grants of a user record are inside its copy, in the step.

So the host fetches that list in one batch, then calls `build`.

**Backgrounds from print** (fc82.38, 521-Architect). A published background needs no overlay: `printedRules` reads `background.attribute_boosts` and `benefits.training`.
- Boosts: the count is the text's. There's one restricted pick when attributes lists any (fixed if one); with none and one more than the free count, it's open to all six with the printed text. Then come the free picks, each `when` its `background.{app}.boost.<attr>` node is 0, so it goes to a different attribute.
- Skills: a skill or Lore is trained (a Lore through `new: 'skill'` on the effect), and a list is a choice. A note alone is a choice from the skills list with the note as its text, and "Lore" alone is a Lore the player names.
- Feats: refs come from `pf2e/feat-refs.js`, generated by `tools/gen-pf2e-feat-refs.mjs`, because print links only an aonid, sometimes the other edition's. A choice among them filters `from: { names }`, and `feat_kind` is the feat's (skill, general or bonus).
- Every other sentence of the benefits is not_encoded, quoted. Already trained (fc82.38 PR 2, Player Core p. 92: "If your class would make you trained in a skill you're already trained in… you can select another skill"): the root has `skills.before_class.<skill>` rank nodes. A background, or Skilled Human's pick, grants 1 for each core skill it trains, so a skill the class trains too isn't `nothing_new`; a Lore's starts at 1, since no class trains one; a record that prints its own "if you're already trained" rule doesn't, nor does a give. A class sets `skills.class_trains.<skill>` for each skill it trains, fixed or picked. Its `skills` choice counts `class.{app}.skill_slots`: Intelligence plus its number, at least 0, plus one for each skill where both are above 0 (the SKILL_SLOTS module). It's one choice, so `distinct` holds, and the slot shows until it's filled. A swap that removes the overlap marks the extra pick over_count.

One exception (fc82.35): a published shield grants Shield Bash from print, by its edition, so that grant exists only once the shield is loaded. A host calls `refsOf` again after each fetch, passing a `loadRecord` that returns what it has, until it lists nothing new. Until then `build` reports the bash as missing and the build unfinished, which is correct.

A shield whose traits attack (fc82.36: Treasure Vault's Integrated, Shield Throw and Launching) carries them as weapon modes on its own merged record, beside the granted bash. Each mode has an `id`, and its Strike's `mode` names that id, since a Razor Disc has two ranged modes. A mode lookup goes by `id` when the mode has one, else by subtype. A mode with `own_traits` prints and matches only its own traits, never the shield's ("Integrated 1d6 S"), and may carry its own `category` and `name` ("razor disc (shield bash)", "launching dart"). The record stays a shield: `gearKind` and `itemRunes` check the subtype first.

- If `build` still reports `missing` (an index that changed in between), the build is `unfinished`, not a set of waiting answers. A network failure never looks like a changed character (labs.md §5).
- `null` is different: the answer waits with the reason "no such record".

**Level.** The character's level is the root record's level choice, a number choice (§2). It's read before the passes, from the steps that answer `root/level` and are on.

- If more than one answers it, the highest counts and the others are marked `superseded`, so stored order doesn't matter.
- With no answer the level is 1, and `open` lists the level choice.
- A feat can add to the `level` node's value for other purposes, but slots open on the answer alone.

**The passes:**

1. **Skip** steps that are switched off (`on: false`): their status is `off`, as in Monster Lab's replay.
2. **Start** with `root` and its grants that the level reaches, depth first. A record already on the path to the root is skipped, and the skip is reported on that deeper grant. A build stops at 2,000 applications and reports it; the cap is a guess to be set by §9.
3. **Pass:** go through the waiting `choice` steps in stored order. A step applies if its slot exists, its record loads (for a record pick), and its target exists or is under `new` (for a value pick). Applying it adds its application and that application's grants.
4. **Repeat step 3** until a pass applies nothing.
   - Nothing leaves the build during a replay, so a step that applied stays applied, and one that's waiting can only start to fit.
   - So there are at most N+1 passes for N steps, and the applied set is the same whatever the stored order (labs.md §5).
   - Passes are structural: slots, loads and node names. They never resolve the graph, so they're cheap.
5. **Load, in a fixed order.**
   - The applications collected are loaded into the graph sorted by level (§3: never below the parent's), then by application path, never in pass or stored order. A `set` and a rank fold depend on order (labs.md §5).
   - The other step kinds then run in stored order. They're Monster Lab's `bonus`, `set`, `add`, `remove`, `equip`, `template` and so on, today creature-document edits in `pf2e/apply.js`. Making them work on a character document is labs.md §13 step 3, out of scope here.
6. **Check, once, after everything:** resolve the graph, then mark. A GM's bonus to Intelligence raises a count too, which is why this comes last.
   - `over_count`: a choice holding more picks than its `count`. The smallest step ids are kept and the rest marked (fc82.4).
   - `over_pool`: the choices sharing a pool hold more picks than the pool. The picks with the smallest step ids, across all of them, are kept, and the rest carry the mark (fc82.4).
   - `over_max`: a node declared with `data.max` resolves above it, `{ node, max, value }` (fc82.15: `armor.worn`, max 1, since you wear one suit of armor). The numbers stay as the effects give them; the GM may allow it.
   - `off_list`: a pick outside `options` or failing `from` (§4).
   - `not_distinct`: a repeated pick in a `distinct` choice, marked on every copy but the one with the smallest step id, or in a `distinct` group (§4). `by` is the step, or the grant's answer, that has the value.
   - `nothing_new` (info, fc82.44): a value pick that only grants ranks something else already gives. It stays applied, and `by` names the sources. A rank gives nothing if the rank just before its level (increases included) or another grant at its level is as high. The largest step id is tried first, against what is left, so of two picks alike one is marked. A pick with any other effect, an increase or no effect is never marked, nor one already `not_distinct`.
   - `repeated`: a second copy of a record that isn't `repeatable` (§1).
   - `node_conflict` and `superseded`: as above.

   Marked answers stay applied (GM freedom, docs 09 and 10; Devon confirmed it on 2026-12-26).
7. **Report** each step's status (`applied`, `waiting` with a reason, or `off`), the marks, and `open`: the slots that exist with fewer answers than their count and, if they name a pool, with some of the pool left.

**Why it ends, with one result.** Every "may this apply?" question depends only on things a replay adds and never takes away: applications, the level answer and node names. That's why no choice or grant may open on a condition over the character's numbers (labs.md §5). Counts, pools and filters do read numbers, which is why they only mark and never gate.

**A resolve that fails loses only its cause, never the build.** User records may use `from`, so two records that each pass the user check can together form a cycle (A reads y into x, B reads x into y), and `DAG.resolve` throws on a cycle. Likewise a count, pool, filter or `from` can name a node that doesn't exist. Since step 4 PR 2, the error says what failed, so build() can drop it: `code: 'cycle'` with `path` (the nodes, first and last the same, starting from the smallest name whichever node the resolve began at) and `sources` (for each node, the effect that reads the next: `{ source, target, effect, from }` or `{ source, target, effect, module }`); `code: 'missing_node'` with `node` and `by: { source, target, effect, node }`; `code: 'unknown_node'` for a name resolved directly. `effect` is the effect's index in its record's `effects`, so one application's two like effects are told apart; `source` names the application, and an effect added outside a record has no `effect`. On a rank node, an effect that isn't a rank op is only listed, never evaluated, so it can't fail a resolve. build() resolves nodes in name order, so the same build drops the same effects. In the end check:

- **A cycle:** the effects on the cycle are dropped, and the graph resolves again. Each round drops at least one effect, so this ends. Since fc82.19 each application that lost any is marked `cycle` once, `{ app, effects, path }`: the indices of every effect it lost, and the first path found as an example.
- **A cycle with a user effect in it** (fc82.19, 521-Architect) drops user effects only: every user effect with a `from` whose target and `from` are both nodes on the cycle's path, at once. Published effects stay, so a homemade "Dexterity from AC" never takes the real Dexterity out of AC. The path comes from the resolve, so it runs through what a compute module reads as well as through `from`: a cycle through a published module (user "Strength from attack", where the attack's module reads Strength) is found the same way and drops in the same round. Every user effect named in the cycle is among those dropped, so the round always makes progress. Published records have no cycles among themselves; one that does drops the effects the cycle names, as before.
- **A user effect reading a node that doesn't exist** is marked `bad_reference` and dropped before any resolve, all at once, not one failure a scan.
- **A missing node read by an effect:** that effect is dropped and its application is marked `bad_reference`.
- **A missing node read by a count, pool or filter:** that choice is marked `bad_reference` and its count, pool or filter isn't checked.

**Built in step 4 PR 3** (`src/build.js`): `build(root, steps, loadRecord, { registry, lists })` and `refsOf(root, steps, loadRecord)`, as above, with these choices where this section left one open:

- **Options.** `registry` holds the compute modules; `lists` the lists a filter may name (`{ skills: [...] }`). An entry is an id, or `{ id, name }` where the id alone can't give the printed name (fc82.1: title case gets 2 of the 132 published languages wrong, `mi_go` for Mi-Go and D'ziriak). A pick from a list carries its entry's `name` in `picks`, and the character document uses it, else the id in title case. A list the build wasn't given holds nothing, so a pick from it is `off_list`.
- **More marks.** `no_such_record` (a grant whose record is `null`), `grant_loop` (the skipped deeper grant, step 2), `too_many_applications` (the cap), and `bad_record` (an application whose record the DAG refuses to load; the rest of the build goes on).
- **give** (fc82.19 c, labs.md §5): `{ kind: 'give', id, params: { level?, why?, record } }` puts a record on the character without a slot. `record` is a published or shipped ref, a user copy `{ json, lab }`, or `{ json }` written in the step, which isn't fetched: it goes through `checkUserRecord`, and its record id is `user:give:<step id>`. One that fails waits with the errors. The application path is the step id, its `how` is `given`, and `level` (default 1) is the character's level when it was given; one above the character's level waits. A weapon, armor or shield waits with "use equip", so carried things stay gear. Typing over a number is a give of a user record with one untyped add of the difference, not a `set`; the exception is a Speed the character doesn't have, which is typed (`{ target: 'speed.fly', value: 30, bonus_type: 'speed' }` for "fly 30", the same with no type for "+10 to fly"). The host builds those; the engine sees a give.
- **note** (fc82.19, labs.md §3): `{ kind: 'note', id, params: { on, text } }`, where `on` is exactly one of `{ app }`, `{ node }` (a number) or `{ list, entry }`: what it's about, by name, never by a place on the sheet. A note changes no number. Its subject is checked once the build is done; a note whose subject is gone waits ("no application …", "no number …", "no entry … in …"), and a malformed one waits too. The host edits a note in place. A note about something a pick or a give brought belongs in that step's `why` instead. The result's `notes` and the document's `character.notes` list the applied ones by step id: `{ step, on, text }`.
- **cross** (fc82.20, labs.md §5): `{ kind: 'cross', id, params: { on, why? } }` crosses out something the rules gave. `on` is `{ app }`, an application that was granted, picked or given, or `{ app, line }`, one line of its record: the effect as the record writes it, unfilled, matched by content whatever its key order (never an index, which a corrected record would silently move), so equal lines in one record go together. What's crossed out is settled after the passes, from the steps alone, so order doesn't matter, and turning the step off undoes it. The application stays: its choices, answers and grants still apply, and only its own effects (list adds too) stop counting, dropped before the user caps are counted. Crossed out whole, it keeps the lines on its own `{app}` nodes, so a crossed-out Fist doesn't print +0. A line left reading a number a crossed-out append would have made isn't `bad_reference`: the person did it on purpose. `root` and its expansions wait ("the rules' own arithmetic can't be crossed out"), as do an equipped item ("turn off its equip step"), a value pick ("a value pick: change the pick") and a subject that isn't there ("nothing to cross out"). Of two steps on one subject the smallest step id counts and the other is `superseded` (`{ step, on, by }`). Each that counts is marked `crossed_out` (`{ step, app, effects? }`, the matched indices) and is in the result's `crossed`, `{ step, app, line?, effects? }` by step id.
- **`paths[pointer].rule`** (fc82.19, labs.md §3): on a number the document writes, the parts that count in it from an application a rule mark names (its `app`, `step` or `apps`) or from one under it (what a homemade record grants), each `{ apps, value }`, `apps` being every application on the way up through `parent` that a rule mark names, nearest first (a pick off the list of a homemade record's slot names the pick and the record: the number stays red until all are approved, 521-Architect); a `set` is `{ apps, value, op: 'set' }`, its value the number set, not a bonus; a rank's parts are `{ apps }`; a damage formula's, its own component's: `{ apps }` for an appended one, and the lines on its count, die and flat. Direct parts only: a homemade +1 to Dexterity marks Dexterity, not each save that reads it. A bonus another beats isn't a part, and neither is a situational line. A Strike's second and third attacks take the first's, and their own but for the line that reads the first. A note may also name a damage (`strikes.….damage`), as the paths of its formulas do. A host colours the number red until every application in its `apps` is approved, then blue. Read from the memo resolve() shares (`DAG.parts`): the realistic character with 11 homemade records writes in 6.9 ms in Node, against 6.6 without it.
- **Marks have a `kind`** (521-Architect, Devon's red and blue): `rule` (off_list, over_count, over_pool, over_max, not_distinct, repeated, given, homemade, crossed_out): a departure from the book, red until a GM approves it; `ask` (off_list "needs access, ask your GM"); `info` (superseded, already_has, nothing_new: nothing broken); `fault` (everything else: bad_reference, node_conflict, cycle, no_such_record, grant_loop, bad_record and the caps). A host shows the words by `code`. A give of a published or shipped record is marked `given`; a user-written record, however it came (given, picked or equipped), is marked `homemade`, once for its application; what either grants has no mark of its own, and a host walks `parent`. Each rule mark is identified by its code and its step (off_list, over_count, over_pool, not_distinct) or application path (repeated, given, homemade, each of over_max's `apps`, the applications whose effects reach the node), the same whatever the stored order, so the Labs service can match a GM's approval to it after the next replay. A mark about a step, or about a step's application, carries the step's `why`.
- **The result** also has `level` and `picks` (the value and number picks applied: `{ step, slot, value, name?, level, choice }`, with `grant`, the grant's path, instead of `step` for a grant's answer), for the character document (PR 4). Since PR 4 each of `applications` is `{ path, record, level, ref, slot, via }`: the record itself, the ref that brought it, the slot or grant path, and the choice or grant (`via`), so the document looks nothing up twice. Since fc82.19 it also has `how` (`root`, `picked`, `granted` or `equipped`; `given` comes with the give step), `parent` (the application whose choice or grant it answers; none for the root or an equipped item) and `why` (the step's `params.why`, on what the step itself brought; a grant has none, and a host walks `parent`). A field with no value is left out, not undefined.
- **`feat_kind`** on a choice or a grant is the kind of feat its slot holds (`ancestry`, `class`, `skill`, `general`, `archetype` or `bonus`), so an archetype feat in a class slot is a class feat. build() ignores it; the character document reads it, and lists a feat whose slot has none as `bonus`.
- **A value pick's application** is its step id, so its effects' source is `<the choice's record id>@<step id>`, and a dropped effect names the step. An expansion's is `root/new:<expansion>:<name>`.
- **An equip step** adds its item as an application at level 1, named by the step id. Its `worn`, `replaces` and slots, and the other Monster Lab step kinds, aren't built: such a step waits with the reason "<kind> steps are not supported yet" (step 5).
- **A filter value `{ node: name }`** reads that node's `data.value`, a string: a Human declares `ancestry.trait` with `data: { value: 'human' }`. A node the build doesn't have marks the choice `bad_reference`, and that filter isn't checked.
- **`refsOf`** walks the grants of every record `loadRecord` already returns; with an overlay bundle (§6) that is every published record, except a grant from print (a shield's Shield Bash), which needs the record itself: call it again until nothing new.
- **Waits, not failures.** A step with no slot string or no pick object waits as "malformed step". A pick of the wrong shape waits ("this slot takes a record pick", a value pick or a number pick): a choice with `number` takes a number; one with `options`, `effects` or a `from.list` takes a value; any other takes a record. An equip step with `replaces` or `worn` waits as not supported yet, so a swap never leaves both items on. A number pick outside its choice's `min`..`max`, or on a choice that isn't a number choice, waits too, as a value that isn't a name does; so a level of 99 doesn't count. A pick past the application cap waits as "too many applications".
- **Stored order never decides a mark or a label.** Equal level answers: the smallest step id counts. `repeated` marks every copy, by record id, after the first in load order (level, then path); two versions of one entry are one record here, and an equipped item is never marked: owning two daggers isn't a rules problem. An expansion's `data.label` is the name of its pick with the smallest step id.
- **A filter value that can't be read** (`{ node }` missing) marks its choice `bad_reference` once, and only that part of the filter is skipped. A `level` bound may be `{ node }` too, read as a number.
- **A record that fails to load** claims none of its global nodes, so the next record to declare one creates it.
- **`refsOf` keys a ref by entry and `version`**, so it fetches each version a build names. `distinct` and `repeated` go by the entry, whatever its version.
- **Inherited names are plain names:** an expansion or a list called `constructor` is looked up as the record's own key only.
- **A missing pool node** is marked `bad_reference` with `slots`, every choice that names the pool.
- **Many failures in one resolve.** build() builds the graph once. It scans the nodes in name order and collects every failure whose effects no earlier failure in that scan named; those effects are marked dropped in the graph (`DAG.removeEffect`), and the scan goes on from the first failed node. Dropping an effect never makes a new failure, so the nodes already passed stay good. Independent cycles drop together; a node whose many effects each read itself drops one per scan (§9), unless they are user effects, which go in one round (fc82.19). `DAG.removeEffects(pairs)` drops many in one pass over the modifiers: one pass each was itself n², about 400 ms for 2,000 in goja.
- **`new` on a record's own effect** (fc82.38) runs when the record is applied: a background's fixed Legal Lore. A target that matches none of the expansion's nodes is marked `bad_record`.
- **Not built yet:** an error from a compute module that isn't a cycle or a missing node, which still fails the build: a reviewed module that throws is a bug to fix, not an answer to drop.

**The browser and goja agree** only when both run the same engine bundle and get the same records. A ref pins a schema version, and an entry can change under it, so `loadRecord` is the place to pin harder if that matters (content-ref.md, entry ids). A step's `engine_version` is what explain() shows when two runs disagree.

**Changing an early answer** replays from scratch (doc 10: recompute, don't patch). Answers under a removed application find no slot and wait. Going back restores them, because their steps were never deleted.

## 6. Records that carry rules (`.js` overlays)

labs.md §6 decided the shape: `.js` is what we write, JSON plus reviewed modules is what runs, and overlays live in this repo. The engine side:

**Layout.** `pf2e/records/<type>/<name>.js`, one record per file. One that overlays a pfsrd2 record names it by `entry_id` (and `game_id`); a rule of the engine's own, such as the character root, has only its `id`.

- Planned, with the build tool: a file may contain only `import` lines from `pf2e/helpers/` and one `export default { … }`, and the build refuses anything else at the top level. A function inside the record may use only its arguments and the imported helpers, so nothing outside the hash can change what it does. Until then, see "Built so far".

**Built so far** (fc82.6, step 5):

- Each overlay is `pf2e/records/<type>/<name>.js` with one `export default { … }`, its imports only from `pf2e/*.js`, each on one line. It never writes a function inline. It names a `cmp:` id from `pf2e/modules.js`, which hashes each function's source (`test/pf2e-modules.test.js`), as the creature modules do. The character root is `pf2e/records/rules/character.js`, and its one proficiency module (`PROFICIENCY`, with the rank node in `args`) serves every ranked number.
- `pf2e/records/index.js` lists every overlay by hand, and `overlayFor(ref)` (`pf2e/records.js`) finds one by its `entry_id`, else its `id`, or gives `null`. Node and the browser import it as it is. goja's bundle turns each file the index imports into a const holding its default export, so nothing is evaluated from a string, and `test/no-eval.test.js` covers `pf2e/` too.
- **The build tool below waits** until naming modules by hand gets awkward, say when a third record needs a module of its own. Its design stays the plan.

**The build** (planned: a dev-time tool, `tools/build-records.mjs`, run in CI):

1. Import each record file in Node. This is at build time only, not runtime evaluation (doc 06).
2. Take out every function value: `compute`, `condition` and, later, `prerequisite`.
3. Hash it: sha256 over the function's source plus the source of every helper file it imports, transitively, sorted by path. The id is `cmp:<first 12 hex>`, the same form as today's `pf2e/modules.js`. A changed helper changes every id that uses it (labs.md §11 point 8).
4. Write the record as plain JSON naming those ids, and write each function into a generated module file keyed by its id.
5. Keep generated module files append-only: an id once built stays loadable, so a saved build never picks up new behaviour under an old id (doc 06).

**Loading.** The registry gets the JSON records and the module map.

- In the browser, the bundle imports the generated modules.
- Under goja, `goja/main.go bundle` already concatenates `src/` and `pf2e/`, and it adds the generated module files the same way.
- Neither ever compiles a string, and `test/no-eval.test.js` covers the new files too.

**Merging with pfsrd2.** The host's `loadRecord` merges the published record (name, text, traits, level, licence) with its overlay (`choices`, `grants`, `effects`), using `mergeOverlay(published, overlayFor(ref))` from the engine. The overlay never repeats published text. The merged record carries the published record as `json`, which is where the character document reads size, sources and a weapon's modes (PR 4).
- **Built in fc82.2** (`pf2e/records.js`): `mergeOverlay(published, overlay)` returns the overlay with `json` set and, after the overlay's own effects (so a mark's effect index into them stays right), the list effects the published record's structured fields give (`publishedEffects`): an ancestry's granted languages to `languages`, its traits (rarity left out) to `traits`, and its senses to `senses` and to `ancestry.senses`. A heritage's printed traits are only ever a rarity (35 Uncommon, 3 Rare), so they give nothing. An overlay that adds an entry its published record already gives that list throws. Overlays add only what print gives as text: a dhampir's trait, a Cavern Elf's darkvision.
- **Entry ids** come from the printed name (`entryId`): lower case, apostrophes dropped, any other run of punctuation or spaces one `_` ("D'ziriak" is `dziriak`, Mi-Go `mi_go`). No two of the 132 published languages or 582 traits share one. Not the aonid: 22 language names have two (Common is 1 and 155). Saved picks hold these ids, so the rule is fixed, and a host's lists use the same function.

- **What print gives as fields** (`printedRules`, #115) comes from the published record in `mergeOverlay` too, so an overlay never repeats a number and a data fix needs no engine change (fc82.6):
  - `hit_points` gives `hp_max`. `speed.movement` gives walk to `speed` and any other type to `speed.<type>` (the root declares climb, swim, fly and burrow).
  - Fixed `attribute_boosts.attributes` give +1 each, and `attribute_flaws` give -1 each.
  - `free: N` gives a choice `boosts`, count N, distinct. Its options are the six attributes minus the fixed boosts, since one source's boosts go to different attributes; a flawed attribute stays available.
  - Player Core's alternate ancestry boosts (p. 24: "replace your ancestry's listed attribute boosts and attribute flaws entirely and instead select two free attribute boosts") are offered for every ancestry from the same fields. They use three nodes: `printed` (base N), `flaw` (base -1) and `alternate` (base 0), plus a node at base 1 for the fixed boosts when N isn't 1. An optional pick `alternate` zeroes the printed ones and sets `alternate` to 2. `boosts` and `alternate_boosts` are two choices whose `count` reads those nodes. A choice with `optional: true` is left out of `open` while unanswered.
  - Voluntary flaws (Player Core p. 24, optional: additional flaws, "no more than one flaw to any single attribute modifier") are an optional distinct choice, `voluntary_flaws`, of up to six attributes, each -1. A printed flaw's attribute is a conditional option (§4), `when: { node: 'ancestry.boosts.flaw', min: 0 }`, so it opens once the alternate boosts take the printed flaw away (fc82.6.1).
  - `languages.additional.base` gives a choice `languages`, count `{ node: attributes.int, plus: base, min: base }`. Its options are the record's printed `choices` plus Player Core's common languages, copied into the rules file with the page, since no published language says whether it is common. Any other language is applied and marked "needs access, ask your GM", not as a mistake.
  - `sizes` with more than one entry give a choice `size` at `SIZE_AT`. `hit_points_by_size` gives the nodes `ancestry.{app}.hp.<size>` (0 for each size it doesn't print) and the size choice's effect `{ target: 'hp_max', from: 'ancestry.{app}.hp.{pick}' }`.
  - A heritage's `sections` (Swimming Animal's Aquatic and Water-dwelling) are text only, so its overlay writes that choice.
- **`not_encoded: ["…"]`** on an overlay lists, in plain words, each printed rule it leaves out. build() returns them as `not_encoded: [{ app, record, rules }]`, one per application whose record has any, so a host can show them beside the character; they stay out of the saved document and the schema, since they can always be worked out again (fc82.7). No printed option goes missing silently. A prerequisite is shown as printed beside its choice, in the choice's `text`, and never enforced (Versatile Human, Ancient Elf).
- **A choice may carry** `text` (the printed sentence the Lab shows beside it) and `typical` (options print names as typical, listed first). The engine reads neither.
- **Records of our own** for what print gives only as text or a table (fc82.6: Awakened Animal's 10 animal attacks besides the Fist; Swimming Animal's Aquatic and Water-dwelling, `type: 'option'`) live in `pf2e/records` with an `id` rather than an `entry_id`. One that prints as a weapon carries its printed form as `json`, in the published shape, and `ownRecord(ref)` loads it through `mergeOverlay` as a published one would. A file may export an array of them. A character file picks one by a **shipped ref**, `{ id, name, book, page }` (id `pf2e:…`; the fifth pick form in format 0.1), so a reader without our records can still find what it stands for.
- **Strikes from print** (`pf2e/strikes.js`): an overlay that lists `strikes` and writes none of their nodes gets them from the weapon's printed melee mode: its dice and damage type, agile's -4 and -8 and finesse's better of Str and Dex to attack (damage stays Str; Player Core p. 282), and proficiency in the better of its category's and its group's ranks; an advanced weapon's group rank is `weapon_groups_advanced`, since a group's rank covers only its simple and martial weapons and unarmed attacks (Player Core p. 139). The root has both rank nodes for every weapon group a published weapon names. **Weapon specialization** (fc82.9; 20 classes print it, 12 the greater one) is a root node, `weapon_specialization`, a tier and not a proficiency (0, 1 or 2), which folds as a rank does so the higher feature wins. Each Strike adds a module, by the same ranks as its attack, to its first damage component: 2, 3 or 4 at expert, master or legendary, or 4, 6 or 8 at the greater tier, and nothing below expert. It's untyped, as printed.
- **Runes on a character's weapon** (fc82.23, 521-Architect's design on the bead). An `equip` may name a composed item, `{ base, modifications, json }` as content-ref.md has it: each modification an `item_effect` (`{ kind, id, params: { game_id, entry_id, version, grade, price_cp, price_mode }, v }`) or the older `{ effect_game_id, effect_entry_id?, effect_name?, grade, price_mode }` Encounter Builder writes. An empty list waits as a malformed step; any other kind, or an element with its own `json` or `lab`, waits "not supported yet", and refsOf leaves it out. Its key is the base's and, in order, each effect's entry, version, grade and price_mode, so two copies of one sword are one fetch. It's homemade only if its base is. `strikeRules` reads the runes from the composed record with `apply.js`'s `itemRunes` and `propertyRunes`, as Monster Lab's equip does: striking is already the mode's `dice_count`; potency is a line `{ target: <strike>.attack, value, bonus_type: 'item' }`; each property rune is a component declared in the Strike's own damage, from `CHARACTER_RUNE_DAMAGE` (`pf2e/rules.js`, by edition, each with its page), with `rune: <name>` and the Strike's `where` keys in its data (`rune` stays out of `attack_damage`). A rune that deals its damage only against some targets carries the switch on its component (legacy holy, unholy, anarchic and axiomatic; vitalizing and disrupting, 2d6 at greater), and remastered holy and unholy add a count line ("or an extra 2d4 against an unholy target"). A rune's edition isn't on the composed item, so the weapon's table is tried first, then the other. A property rune the table doesn't know is `not_encoded` and adds nothing; one it knows adds "only its extra damage is on the sheet" unless the damage is all it does (wounding). A material shows as the Strike's traits. Printed creatures keep `PROPERTY_RUNE_DAMAGE`, unconditional. Runed armor is fc82.27, below.
- **A grade on an equip** (fc82.34, 521-Architect's design on the bead): `params: { item, variant }`, `variant` the exact printed name from the item's `stat_block.variants` ("Alchemist's Fire (Moderate)"). The engine puts it on the ref it passes to `loadRecord` and `refsOf` (`{ ...item, variant }`), and it is part of the ref's key, so two grades are two fetches. The host fetches the entry once and merges each grade with `mergeOverlay(published, overlay, { variant })`. A grade the item doesn't print makes the record carry `waits`, and the step waits with it. The gear entry and the Strike take the grade's name. **Bombs** (`pf2e/bombs.js`): a Bomb-trait item's grade is read from its text into a ranged weapon mode (martial, bomb group, 20 feet, its item bonus and damage), which `strikeRules` builds like any weapon's: Dex to attack, `thrown` in the Strike's data but no Thrown trait printed, no Strength when it has splash (the Splash trait, GM Core p. 244). Every bomb has its Strike; a grade whose damage isn't all read has none and a `not_encoded` line quoting it. Several grades and none named: no Strike, and a line to choose. Bombs are repeatable.
- **Runes on a character's armor** (fc82.27, 521-Architect's design on the bead). `armorRules` reads the same `itemRunes`. Potency raises the armor's own item bonus: one AC line of `ac_bonus + potency`, written when that isn't 0 (Explorer's Clothing has 0 and takes the rune). Resilient is an item line on each save. The specialization resistance adds the potency, as every group prints it. Two suits are both item lines, so the higher counts, and `over_max` marks the build. Property runes are `not_encoded`, fortification with what it leaves off the check and Speed penalties, except the resistance runes (fc82.28, 521-Architect's design on the bead). Energy-resistant and energy-absorbing (`ARMOR_RESISTANCE_RUNES`, 5 or 10 at greater) give `resistances.<type>`, the type the crafter chose: the data API's item apply copies a modification's `params.choices` onto the rune's entry in `stat_block.runes`, and the composed ref's key includes them, sorted. With no single-word answer the rune adds nothing and says so. A type the book doesn't list is kept, and is a rule break; so is a type given twice by one kind of rune (the higher counts). A printed record lists its breaks as `breaks: [{ id, node, text }]`. build() makes each an `off_book` mark `{ app, id, node, text }`, kind rule, which reddens only that node's part from that application; its id carries the answer, so an approval lapses when the answer changes. A user record can't declare breaks. An unknown category still lists potency and resilient there. A shield's reinforcing rune needs nothing: the composed record's Hardness and HP already include it. The data API names a composed item as its base ("Full Plate"); its gear entry carries the runes.
- **Choice ids** are hand-written slugs that never change, since saved answers use them. The ones `mergeOverlay` makes are `boosts`, `alternate`, `alternate_boosts`, `voluntary_flaws`, `languages` and `size`.
- `mergeOverlay` fills the record's own fields from print: `id` (the published `entry-id`, the primary key, which survives a corrected book or page; `game-id` if there is none, though all 16,022 character-building records have one), `name`, `type`, and `level` and trait ids (`entryId` of each name, as filters read them) from the record's type key (`feat`, `ancestry`, `spell`) or an item's `stat_block`. The overlay's own fields win. `null` or no overlay is a record with no rules.
- A published record with no overlay loads with no effects. It shows its text (labs.md §6).
- **Feats and heritages** (fc82.39, 521-Architect's design on the bead). A published feat or heritage with no overlay gets the not_encoded line `<Name>: its rules aren't read yet`, so a sheet never looks complete when it isn't. The exception is one reviewed by hand as needing nothing, which is listed in `pf2e/records/review/no_rules.js`: its effect stays inside an action, or the sheet already shows its number. User records never get the line. Each feat falls into one of four counts: read in full (an overlay with no not_encoded line), read in part (an overlay with one), needs nothing, and not read. A number a feat raises for a while, whether in a stance, a parry or a situation, is a switch named for the feat, off by default. A rule that grows with level or rank is written to 20th level, or quoted. The general and skill feats up to 5th level are in `pf2e/records/feat/general_and_skill.js`. A number the sheet has no place for (dying 5, Bulk limits, formulas, money) is a not_encoded line. A situation has one label across all records, since switches are shared by label. `repeatable` comes from print for every published feat, 185 of 7,838. It is a number where print gives a limit ("a second time" or "twice" is 2, Major Lesson's "a third time" 3, "up to five times" 5) and true otherwise. build() marks only the copies past the limit as `repeated`. A level the later copies need ("a second time if you're 14th level or higher") isn't read, as prerequisites aren't. User records may give `repeatable` as true or a whole number of 2 or more. `tools/draft-feat-overlays.mjs` drafts overlays for review, quoting each sentence that changes a number, trains, or gives a feat, spell or choice. It refuses an out dir inside the repo, and nothing it writes is loaded.
- An overlay that changes ships in a new engine bundle, so a step's `engine_version` identifies the overlay it was answered against. A waiting answer can say "the Fighter record no longer offers fighter-feat-2 (engine 0.9 → 0.10)".

**Conditional effects** (labs.md §11 point 5). `condition` stays refused in `load()` until it's built. When it is, it's a reviewed module only, evaluated at resolve time, and explain() lists the effect as off with the condition's module named. It may not decide whether a slot or a grant exists (§5).

**Contexts** (PSRD-Engine's `apply.weapon` against `apply.wielder`). A feat that changes some Strikes targets them with `where` on the Strike nodes' `data` (doc 02), e.g. `{ target: 'strikes.*.*.attack', where: { group: 'sword' } }` (fc82.19 lists the data). No new mechanism is needed.

## 7. User-written records stay declarative

The engine exports one check, used by the browser and, under goja, by the server on every write and import (labs.md §8):

```
checkUserRecord(record) → { ok: true } | { ok: false, errors: [...] }
```

- **Only known top-level fields:** `id`, `name`, `type`, `text`, `traits`, `level`, `licence`, `nodes`, `effects`, `choices`, `grants` and `repeatable`. Anything else is refused. That includes `stacking`, which would change the system's stacking rules, and `requires`.
- **Effects** may have only `target`, `where`, `op`, `value`, `from`, `bonus_type`, `against`, `level`, `new`, `entry` and `instead` (fc82.2's list effects, under the same size caps). Any `compute`, `args` or `condition` key is refused, including one naming an existing `cmp:` id. The same goes for choice effects.
- **`expansions`** are refused: a user record can name an expansion with `new`, never declare one (§2).
- **Choices and grants** are allowed, and so are `distinct`, `new`, `count`, `pool`, `options`, `from` and `number`. A grant names a published ref or another user record carried as a copy (labs.md §8).
- **Ids:** a user record's id is `user:<lab id>`, set by the server, never taken from the copy. No account id travels in a shared or exported copy.
- **Size caps:** records, effects, choices, string length and depth, the same numbers the import check uses. Two of them have to be set before any host accepts user records, because a resolve that fails was dropped a cycle at a time (§5, §9; since fc82.19 a user record's go at once, timed in §9):
  - at most 100 effects in one user record, as a start;
  - a limit on user-record effects across the whole build, since several bad records add up.
- **`json`** isn't a known field yet, so a user-written ancestry can't give a size, senses or languages. A user pick's `ref.json` is the whole record, not this field. When user records are built, allow `json` as plain data under the same size and depth caps.

**Built in fc82.19 part b** (`src/user.js`, `checkUserRecord(record, { typed })` → `{ ok, errors, hints }`; 521-Architect's answers, 2026-12-27):

- **Fields:** the list above plus `json`, as plain data, and `not_encoded`. Effect keys: `target`, `where`, `op`, `value`, `from`, `bonus_type`, `against`, `level`, `new`, `entry`, `instead`. Choice keys: `id`, `name`, `text`, `level`, `count`, `pool`, `options`, `from`, `number`, `node`, `distinct`, `new`, `effects`, `optional`, `access`, `at`, `typical`. A grant is `{ id, level?, ref }`. A node is `{ base, data, list }`: no `pointer`, so a user record can't write into the document. No `damage` and no `expansions`. An appended damage component may carry only `count`, `die`, `flat`, `type`, `persistent`, `splash` and `notes`. `json` is plain data, but what the character document reads must be shaped: `sources` a list of `{ name, page? }`, and an ancestry's `sizes` printed size names. A getter anywhere is refused, so a record answers the check and the build the same way.
- **Caps** (`USER_CAPS`, starting values): 100 effects and 100 choice effects a record, 50 choices, 50 grants, 100 nodes, strings up to 20,000 characters, numbers within ±1,000,000 (two adds of 1e308 made AC Infinity), depth 16, 256 KiB in all. Numbers must be finite, and everything must be plain JSON.
- **Names:** a record with a `type` needs a non-empty `name`, since it is listed by name; an empty `name` is refused anywhere; a record of only text needs none. `refsOf` skips the grants of a user record that fails the check, and build() makes its step wait.
- **Shapes:** every field build() or the document reads has its type checked, on the record, its effects, choices and grants (`traits: { a: 1 }` threw in build(); `name: null` reached the document), so a record that passes never throws there. 4,000 random records that pass, given or equipped on the level 5 fighter, built and written without a throw.
- **A record with text and no effects passes:** a line on the sheet, as on paper.
- **Hints, not refusals:** an untyped add to a target starting with one of `typed` (pf2e's `TYPED_TARGETS`: a Speed or a resistance) gets a hint, since an untyped one stacks with everything.
- **In build():** a user record (any ref that carries `json`, with or without `lab`, or an id starting `user:`) that a pick or an equip brings is checked again. One that fails waits with its errors, and nothing of it loads; one a grant brings is marked `bad_record` and skipped. A user effect whose target names no number, list or damage node in the build is marked `bad_reference`, and the rest of its record applies. User records load after every published one, so a node both declare is the published record's (the user record is the one marked `node_conflict`).
- **Two appends from one record** (fc82.25): a user record whose appends can reach one damage (targets with as many segments, each pair equal or one `*`) must give them distinct `id`s, a missing id counting as one; otherwise `checkUserRecord` fails with "effects/<i>: two appends need distinct ids" and the step waits. A published record has no such check: two appends with one id on one damage are a load error its overlay's tests catch. The pair names the caps count include the `#id` segment.
- **The build-wide caps** (`USER_CAPS`; options `userCap`, `userReads`, `userPairs`, `userAppends`): 1,000 user effects; 50 of them with a `from` (chains and cycles cost the most); 2,500 user effect-node pairs once wildcards are matched (counted without building them: `skills.*` is one pair per skill); 100 appended damage components, one per damage node an append reaches (fc82.26: a wildcard append reaching six Strikes counts six; a real character needs a dozen or two). Published records aren't counted. Counted in application path order, so by step id whatever the stored order, and a user record's choice effects and expansions count too. The record that would pass any of them, and every user record after it, loads no effects and is marked `too_many_user_effects` with the `limit` it passed, so the newest go. The entries themselves stay applied. Timed below.

A user record can target any existing node with a declarative effect, as a GM override can (doc 09). There's no privileged node to protect. What the check protects against is code running, a changed stacking rule, and sheer size. The `{pick}` rules (§2) keep an answer from writing outside the targets its record wrote, and §5 keeps a bad combination from losing the build.

## 8. What the engine needs from format 0.1

Sent to 521-architect for labs.md §7, which owns the format:

- A step is `{ kind, id, on, v, params, group?, engine_version? }`. A `choice` step has `params: { slot, pick }`. `group` is Monster Lab's: steps that are one change share it, and replay ignores it.
- An `equip` step has `params: { item }`, a published ref or a user-record copy, as a pick is. 0.1 has no runed items.
- On a creature (Monster Lab's), an `equip` may take the place of an item the creature has: `params: { item, slot?, replaces?, replaced?, worn? }`. `replaces` is the old item's lab id, or a Strike's lab id for a weapon. `replaced` is the old item's ref and comes only with armor and shields (`slot` is `armor` or `shield`; a weapon has no slot). `worn` maps the lab ids of a creature's other suits of armor to their refs; an `unequip` may carry it too.
- A `template` step's params are flat: `{ name, entry_id, game_id, version, book, page, type, selections? }`, the template's ref fields as ContentRef, Monster Lab and encounter-builder-web read them, with `type` `monster_templates` or `monster_families`. A from-scratch creature has a null base, and its first step is `roadmap`. Monster Lab's other kinds (`bonus`, `add`, `set` and so on) keep their own params.
- Exports drop Monster Lab's `was` (a display label). Refs in other kinds (`add`'s `from`, `unequip`'s ref) carry `book` and `page` too, as every exported ref does.
- A missing `on` means on. Exports carry only applied steps (labs.md §7), so they may leave it out.
- `pick` is one of four things:
  - a published ref (`entry_id`, `game_id`, `version`, `name`, `book`, `page`);
  - `{ value, name? }`;
  - `{ number }`, only for a number choice;
  - a user-record copy `{ json, lab: { type, id } }`.
- A slot is `<application id>/<choice id>` (§1). Ids never contain `/`, `@`, `.`, `*`, `{` or `}`.
- An unknown step kind is kept and waits with the reason "unknown step kind".
- `v` is the step's own version. The engine makes a step with a `v` it doesn't know wait, with a reason, and never guesses.

## 9. Measuring speed before building

labs.md §11 point 9: a level-20 character may be a hundred records. Measured before any build work, in #88 (`bench/character.js`; `node tools/bench-character.mjs`, `cd goja && go run . bench ..`, `python3 tools/bench-browser.py`).

**Two generated builds,** neither using real class data:

- **Realistic,** which the budget is for: 120 applications, about 640 effects and 160 nodes. That's #86's level 5 fighter as counted (22 applications, 96 effects, 77 nodes, about 2.5 effects per application beyond the root's), doubled for what it leaves out: feats with no effects yet, and runes. Count the first real classes (step 5) the same way, to check the doubling.
- **Stress:** the same 120 applications with about 2,100 effects and 1,050 nodes. It has no pass mark. Report it in each PR; it's what sets the application cap (§5) and the size caps on user records (§7).

Both have wildcards, `where`, `from` chains, Strikes with damage, and a proficiency compute (2 × rank + level, read through `graph.resolve`) on every ranked number. Since PR 2, ranks fold (§3), one proficiency module serves every ranked number through its `args`, and each application loads with its path and level, six or so a level. "Replay" is load, one resolve of every node, then `applyTo`. build()'s passes and end check (PR 3) and the character document (PR 4) come on top, and are timed there against the same budget.

**What's timed:** a full replay; a changed answer, which is also a full replay; explain() of one node.

**The server** is Monster Lab's service, which becomes the Labs API (labs.md §10, §12). It runs on Lambda, arm64, with 1,769 MB, which is one full vCPU. Its JavaScript runs on one core.

**Budget** (confirmed by Devon 2026-12-27, via the PM), for one changed choice on the realistic build, including what PRs 3 and 4 add:

- a changed answer under 50 ms in the browser;
- under 250 ms in goja on the Labs service.

ares's goja times are scaled to the Labs service by ×2.8 for a typical container and ×3.7 for a slow one, both against an ares time at GOMAXPROCS=2 and GOGC=400. monster-lab measured them on staging (2026-12-27): full replay per bonus step was 22.4 ms on a typical container and 30.1 ms on a slow one (2 of 6 containers were slow), against 8.04 ms on ares. They are estimates: they were measured on creature bonus steps, not character builds.

The tables up to fc82.2 used earlier factors, ×3.75 at GOMAXPROCS=1 and ×5.05 at GOMAXPROCS=2, from one Ogre Warrior measurement. Those were too high: that run hit a slow container, and its ares time of 7.5 ms couldn't be reproduced (monster-lab measured 9.70). Read those scaled columns as high.

**First numbers** (#88, ares; medians of 15 runs, changed answer, in ms):

| | Realistic | Stress |
|---|---|---|
| Node 26 | 1.2 | 5.3 |
| Chromium 145 headless | 1.1 | 2.9 |
| Chromium, CPU 4× slower | 3.5 | 10.9 |
| goja on ares, GOMAXPROCS=1 / 2 | 27.7 / 23.6 | 91.6 / 70.9 |
| goja on the Labs service, scaled | about 104–118 | about 345–355 |

**After PR 2** (rank folds, args, application paths; same machine and runs):

| | Realistic | Stress |
|---|---|---|
| Node 26 | 1.5 | 4.7 |
| Chromium 145 headless | 1.3 | 3.9 |
| Chromium, CPU 4× slower | 4.9 | 14.0 |
| goja on ares, GOMAXPROCS=1 / 2 | 32.6 / 27.8 | 119.8 / 98.9 |
| goja on the Labs service, scaled | about 122–140 | about 450–500 |

The realistic build is under PR 3's 170 ms stop line. A first cut copied each module's `args` on every call and rebuilt each object's nodes for `{app}`, which tripled the Node time; `args` are now frozen once when added, and nodes are rebuilt only when a name has `{app}`.

PR 3 stops if the realistic build is over 170 ms in goja on the Labs service before its passes are added, so that the passes, the end check and the document still fit.

**After PR 3** (each replay is now `build()`: 121 steps, the passes, the loads, the end check, then `applyTo`; same machine):

| | Realistic | Stress |
|---|---|---|
| Node 26 | 2.6 | 6.1 |
| Chromium 145 headless | 1.4 | 4.2 |
| Chromium, CPU 4× slower | 6.5 | 18.2 |
| goja on ares, GOMAXPROCS=1 / 2 | 37.8 / 35.9 | 136.8 / 107.8 |
| goja on the Labs service, scaled | about 135–190 | about 405–685 |

After 521-Architect's review the realistic build measured 32–46 ms in goja on ares (GOMAXPROCS 2 / 1, with ares under load from other sessions): about 120–230 ms scaled. That's inside 250 ms, but the top of the range leaves PR 4's document little room, so PR 4 times it first.

**After PR 4** (each replay is `build()` and then the character document, with four equipped weapons for it to place; ares under load from other sessions):

| | Realistic, changed answer |
|---|---|
| Node 26 | 2.6 |
| Chromium 145 headless | 3.5 |
| Chromium, CPU 4× slower | 7.2 |
| goja on ares, GOMAXPROCS=1 / 2 | 44.6 / 31.6 |
| goja on the Labs service, scaled (P1 ×3.75 / P2 ×5.05) | about 167 / 160 |

The document adds little: before Strikes and gear, goja measured 41.8 / 36.7.

**After fc82.2** (list nodes, published list effects, `already_has`, `held`). Its first cut measured 53.2 ms at GOMAXPROCS=1 against main's 45.4. The goja profile, over the whole bench, showed two hotspots: `#explain` called `Object.entries` on every modifier's `where`, even an absent one (a third of that profile, mostly many_cycles; main had it too, and fc82.5 fixed it there, #106), and `addNode` scanned every modifier for one of the wrong kind (an eighth), now an index by exact target. `held`'s own `explain` of each list was under 1% and is left as it is. Two sets of five interleaved runs of main (cdad958) and the branch, ares under load from other sessions (load about 5 to 6), medians of the five medians, changed answer:

| | main | fc82.2 | scaled, main → fc82.2 |
|---|---|---|---|
| GOMAXPROCS=1, mine | 51.3 | 48.4 | 192 → 182 |
| GOMAXPROCS=1, 521-Architect's | 49.0 | 53.2 | 184 → 200 |
| GOMAXPROCS=2, mine | 41.0 | 48.3 | 207 → 244 |
| GOMAXPROCS=2, 521-Architect's | 40.5 | 48.2 | 205 → 243 |

Single runs ranged from 35 to 56 ms in both trees (one branch outlier at 104). At P1 the two sets disagree on which tree is faster, by about 4 ms each way. At P2 the branch is 7 to 8 ms slower in both, which scales to about 244 ms, just under the 250 ms budget, so the next list work should time P2 first. The list effects themselves don't explain it: the branch timed on main's bench file (no lists) and on its own measured the same at P1 (47.9 and 46.7) and, in six interleaved runs each, no slower at P2, and neither `#addEntry` nor `#explainList` shows in the profile. The gap is in the shared path at two threads, inside ares's noise for a single set of runs. The stress build has no pass mark; its replay measured 163 / 127 on main and 160 / 144 on the branch. Many cycles got faster with the `where` fix: 1,000 took 794 ms at P1 against main's 1,556.

**fc82.2 re-timed** (at fe2f960, against main at 4149dbb; GOGC=400, GOMEMLIMIT=1GiB, GOMAXPROCS=2; six interleaved runs each; realistic changed answer, median of the medians; ares under load from other sessions):

| | main | fc82.2 |
|---|---|---|
| goja on ares | 32.8 | 33.7 |
| Labs service, typical (×2.8) | about 92 | about 94 |
| Labs service, slow (×3.7) | about 121 | about 125 |

Single runs ranged from 29 to 36 ms on main and 29 to 39 ms on the branch, so the 1 ms gap is inside the noise. Both trees are about half the 250 ms budget, even on a slow container. An earlier partial run at GOGC=100 gave about 42 / 40 ms.

**The first real class** (fc82.7: the published Fighter with its overlay, the root as shipped, records from print). The format examples, counted as #86 was (applications; effects and nodes the applied records declare, choices' effects included):

| | Applications | Effects | Nodes |
|---|---|---|---|
| fighter-1 | 15 | 117 | 142 |
| fighter-5 | 23 | 121 | 142 |
| #86's fighter-5 | 22 | 96 | 77 |
| realistic build | 120 | 649 | 184 |

The nodes nearly all belong to the root, which now has both ranks for 17 weapon groups and a node for each resistance and Speed. They don't grow with level. The effects grew a quarter on #86's, and doubled they are still well under the realistic build's. A 20th-level Fighter adds about 30 applications (feats and the rest of its 16 features), so 120 still covers it. In Node, build() and the document for the real fighter-5 take 1.2 ms against the realistic build's 2.5 ms. goja ran the realistic build on ares at GOGC=400 and GOMAXPROCS=2, with load about 2 and three runs (median 29.1 ms, range 28.8 to 29.4). That is about 81 ms on a typical Labs container and 108 ms on a slow one, against the 250 ms budget, and the real build is about half of it. Stress: 89 ms, about 250–330 ms scaled.

**Many cycles** (one record whose n effects each read their own target, so every one is dropped; the bench's `many_cycles`, ms):

| n | Node 26 | goja on ares, GOMAXPROCS=1 / 2 | Labs service, scaled |
|---|---|---|---|
| 100 | 1.7 | 17.6 / 14.2 | about 55–90 |
| 400 | 7.1 | 188.8 / 145.6 | about 550–950 |
| 1,000 | 25.2 | 1,173 / 907 | about 3,400–5,900 |

**The user-record worst cases** (fc82.19, 521-Architect; the bench's `user_worst`, sized from `USER_CAPS`): user records at the 100-effect cap up to the build cap, `USER_CAPS.reads` of their effects reading, the rest plain adds. `self_cycles`: the reads all `x from x`. `module_cycles`: `str from atk`, where a published compute module makes `atk` from `str`. `missing`: each reads a node that doesn't exist. `chain`: a chain of reads ending in the module. `long_cycle`: one cycle through every read. `random`: random edges over 100 nodes. `wildcards`: as many reads of `w.*` over 100 nodes as the pairs cap lets in beside the plain adds. goja on ares, GOGC=400, GOMAXPROCS=2, 15 runs, median (max), load about 10; Labs scaled ×2.8 typical and ×3.7 slow (§9).

Architect's starting caps, 200 reads and 20,000 pairs, timed far over the budget: `random` 323 ms and `wildcards` 297 ms in goja, so about 900 ms on Labs. At 2,000 user effects, the plain adds alone (`missing`, whose reads drop at once) took 73 ms. The caps are now 1,000 user effects, 50 reads and 2,500 pairs (521-Architect, 2026-12-27). `realistic_long_cycle` is the long cycle on top of the realistic character, with the document written; the others start from three nodes:

| Case (build 1,000, reads 50, pairs 2,500) | goja (ms) | Labs, typical | Labs, slow |
|---|---|---|---|
| self_cycles | 35 (49) | 98 | 130 |
| module_cycles | 40 (48) | 112 | 148 |
| missing | 33 (38) | 92 | 122 |
| chain | 36 (47) | 101 | 133 |
| long_cycle | 49 (56) | 137 | 181 |
| random | 75 (77) | 210 | 278 |
| wildcards | 68 (70) | 190 | 252 |
| realistic_long_cycle | 83 (102) | 232 | 307 |

**Switches and appends** (fc82.21, fc82.26; on the realistic character, with the document written; goja on ares, 5 runs, median (max), load about 5): `count_switches`, 1,000 count lines each against its own label on one Strike's damage: 102 (105). `keyed_appends`, 100 keyed appends (the appends cap), each its own record: 89 (107). `keyed_both`, those with a count line each under another label: 100 (125). Before fc82.26 every append rebuilt every earlier one (`#syncAppends`): 1,000 appends took 11.5 s in Node and 34 s in goja, and 100 took 274 ms in goja. Now a new append touches only the damage nodes it reaches, and 1,000 with the cap lifted build in 147 ms in Node. Removing a source still rebuilds them all. `keyed_wild`, those 100 appends and as many lines on `<damage>.*.count` as the pairs cap lets in (23, half with a label of their own; the pairs count includes the numbers appends make): 373 (443), 30 in Node. Before, such lines weren't counted at all, and 900 of them ran Node out of memory. 521-Architect accepts it as a hostile-only case, under the half-second line above; a cap on keyed lines would drop a real character's homemade "+1 to all skills in forests".

Load about 10. The cycle scan skips the nodes of a cycle already found in its round, which come back in the next round (521-Architect): before that a 50-node loop was found 50 times, and realistic_long_cycle took 158 ms (long_cycle 77). random was 62 then, 64 and 75 in two runs now; a side-by-side in Node showed no difference, so it's load.

The 250 ms budget is for real characters. These caps are against a hostile one: a 50-node loop has to be written on purpose, and it slows only its own character. 521-Architect accepts going over the budget there and keeps 50 reads, since 25 saved little and could pinch a real homebrew class; no cleverer algorithm. The aim is to keep such a character under about half a second on Labs. A 200-long user chain on a 100-long published one fits the stack in node and goja (a test), so the reads cap is about time, not the stack. Before fc82.19, self_cycles took 1,996 ms in goja: cycles dropped one a scan, and each drop scanned every modifier. A published record with many cycles on one node (`many_cycles`) is still n², 1,000 taking about 700 ms, since published records are reviewed and have none.

Before the review a dropped cycle reloaded the whole graph: 1,000 took 1,486 ms in Node. Now the graph is built once and a dropped effect is marked in place. One scan drops every independent failure, but a node whose effects all read themselves gives one cycle per scan, and each scan reads that node's effects again, so the time grows with n². **User records need a cap** (§7): at most 100 effects a record keeps one bad record's worst case near 90 ms on the Labs service. Several bad records add up, which the import check (§7) should refuse before a build sees them. fc82.5 skips an absent `where` instead of calling `Object.entries` on an empty object for every modifier, which halves it in goja: 1,000 cycles went from 877 to about 460 ms on ares. The table's goja and Labs columns were measured before fc82.5. Realistic and stress don't change, and in the realistic build no hotspot stands out: the time is spread over the DAG's load and resolve. A source index for `removeEffect` and a cache of each node's modifiers were tried and left out: neither moved a number.

**Hotspots fixed in #88:**

- `#explain` tested every modifier against every node. Modifiers are now indexed by target, with wildcards bucketed by segment count and first segment.
- `resolve()`, `resolveAll()` and `applyTo()` share one memo until the graph changes.
- `load()` copied every map for each object. It now rolls back by name and length, unless the object has damage or appends.
- `#stack`, the per-line copies and `#owner` got cheaper.

Together these took the stress build, as it was first generated, from 369 ms to 4 ms in Node, and from 5,101 ms to 92 ms in goja. `#checkPointer` didn't show in the profile, so it's unchanged.

## 10. What PSRD-Engine and PCGen taught (for this doc)

| From | Idea | Here |
|---|---|---|
| PSRD-Engine `core.js` | each application gets its own guid | application paths (§1), stable instead of random |
| PSRD-Engine `conditions.js` | a failing condition throws and blocks the object | not kept: marks, never blocks (§5) |
| PSRD-Engine contexts | one object, with effects on the wielder and on the weapon | `where` on Strike data (§6) |
| PCGen `ConcretePersistentTransitionChoice.remove` | removing a choice drops every answer under it | not kept: those answers wait and come back (§5) |
| PCGen `CDOMChoiceManager` | a count is a formula; over-count picks are kept | count follows a node, checked at the end, marked (§5) |
| PCGen `AbilityCategory` pools | one budget spent by many choices | `pool` on a choice, a node any record can add to (§2) |
| PCGen `PCGVer2Parser` | load in a fixed type order, then reconcile | not needed: the applied set settles in any order, then loads in a fixed order (§5) |

## 11. Not decided here

- **Devon decided** (2026-12-26, via the PM): a pick that no longer fits stays applied and flagged (§5), and choices can spend from shared pools (§2).
- **The character document** is built in step 4 PR 4 (`pf2e/character.js`, `characterDocument(result, { name, license })`): the wrappers are fixed there, the facts come from the published records the applications carry, and the numbers from the graph. Every list has a fixed order, whatever order the steps were stored in: skills and languages by name (Common first), feats by level then kind then slot, boosts by level then slot then str to cha, class features by level then slot (then path, if a slot was answered twice), gear by step id, and Strikes by application path then the weapon's own order. Gear is every equipped item with a published record, a backpack too; Strikes come from every application whose overlay lists them, so a granted weapon (a heritage's claws) is a Strike but not gear. A Strike naming a mode its published weapon lacks is a mistake in the overlay, and the writer throws, naming the record, the Strike and the mode. A damage component keeps its other fields (persistent, notes).
- **`characterDocument` returns `{ json, paths }`** (fc82.19). `json` is the document. `paths` is its companion and never goes in the exported file: keyed by JSON pointer into `json`, each value is `{ app?, node? }`. A number has `node`, the graph node it is read from (a Strike's damage formula the Strike's damage node; `explain()` gives its parts), and a part that came from an application has `app`: a Strike, its numbers, gear, a feat, a class feature, the ancestry, heritage, background and class, and size. A trait, language or sense lists every application, or pick's step, that adds it, as an array when there are several. Boosts and the key attribute aren't listed yet. The writer reads pointers with `graph.pointer(name)` and situational lines with `graph.situational(name)`, both from what `resolve()` already computed, so `paths` and the lines cost little (a fresh `explain()` per save and skill doubled the realistic build's time).
- **`play(result, { on, off })` is the sheet for play** (fc82.21 b, `pf2e/character.js`; 521-Architect's design in labs.md §5, "Switches for play"). `on` lists switches, `{ against: label }` or `{ situation: label }`; `off` lists damage types. It returns `{ drawn, paths, switches }`, and the document and build stay as they were: switches never enter steps, `build()`, `json`, an export or marks. A toggle runs no replay: keep `build()`'s result and call `play()` again (realistic: 5.7 ms in goja against a 38 ms replay; 100 keyed appends with all 200 switches on: 81 ms).
  - `drawn` has the document's shape, written by the same writer from `graph.view(on)`, so texts made from numbers (Speed names, the raised-shield note) follow. Which Strikes, gear and feats there are comes from the default state. A Strike lists every component, keyed ones too, never as notes; one that's off has `paths[<its formula's pointer>].off`, `{ type }` for a damage type switched off (persistent ones too; nothing else changes) or `{ against | situation }` for its switch.
  - A number that differs from the default has `paths[pointer].play = { from, parts }`: its default value (a damage component's default formula), and the keyed lines that count in it directly, `{ source, value, against | situation }`, empty when the change came through another number. Compared by node. `paths.rule` comes from the view, so a homemade situational bonus is red only while it's on.
  - `switches = { situations: [{ against | situation, on, sources }], damage_types: [{ type, on }], unused }`, sorted. Situations are those whose lines reach a number or Strike on the sheet (or a Speed or resistance it could show), directly or through what it reads (`DAG.switches(names)`): "+2 vs. undead with hammers" offers none without a hammer; an outstacked one is still offered. Damage types are every type on the sheet's Strikes. What was passed but isn't on the sheet is in `unused` and changes nothing.
  - The DAG parts (views, `switches()`, keyed `parts()`) are in the core for a creature's `play()` later; the writer is the character's. `play.test.js` is Node-only, as the fixture replay is; `switches.test.js` covers the DAG parts in goja, and the bench runs `play()` in goja.
- **Printed situational bonuses are switches** (fc82.12, 521-Architect's design on the bead): a line with `situation`, printed under its number and offered by `play()`. Battlefield Surveyor: Perception +2 circumstance 'for initiative'. Every record that means initiative keeps that exact label, since switches are shared by label. Whisper Elf: Perception +2 circumstance 'to Seek hidden or undetected creatures within 30 feet', with its 'can't hear' limit as not_encoded. Seer Elf: +1 circumstance on Arcana, Nature, Occultism and Religion, the skills its own text names. Rules that aren't a number or a switch (Arctic Elf's environmental cold, Woodland Elf's Take Cover) stay not_encoded by design; conditions (Bravery) are their own bead.
- **Every skill is on the sheet** (fc82.30, 521-Architect): `stat_block.statistics.skills` lists all sixteen skills, trained or not, and each trained Lore, so a printed bonus on an untrained skill shows (Seer Elf's Arcana) and play() offers its switch. An untrained skill's value is its node's, armor check penalty included. `character.proficiencies.skills` stays trained-only; that's how a host tells them apart. A Lore's node exists only once it's trained, so a line on an untrained one is a bad_reference and there's nothing more to list. Before 1.0, this changed every character's export.
- **Innate spells** (fc82.10, 521-Architect's design on the bead): a list node `spells.innate`. Each entry is plain data, `{ id: '<tradition>:<spell>', name, tradition, cantrip, aonid, ref }`; Seer Elf adds detect magic. The character document writes one '<Tradition> Innate Spells' offensive action per tradition, as pfsrd2-data writes a creature's. Its cantrip list has `cantrips: true` and level = half the character's level rounded up, worked out when written; each spell has `count: 1` and a link. One spell twice in a tradition is listed once. Entries the writer can't use are left out and reported in `characterDocument().skipped` as `{ list, id, why }`: no name, no known tradition, no aonid, or not a cantrip (only cantrips so far). There's no spell DC or attack yet; the first innate spell with a save brings its rank node to the Architect.
- **Reactions** (fc82.13, 521-Architect): a list node `abilities.reactive` of plain-data entries `{ id, name, aonid, game_obj }`; the Fighter's Reactive Strike adds the Player Core action (Actions 2256). The character document writes each under `defense.reactive_abilities` as pfsrd2-data writes a creature's: its name, `ability_type: reactive`, the Reaction action type and its link, no text (the link is the rules). A person's record can add here, so only a link to a known kind of record (Actions, Feats, MonsterAbilities) is written; anything else is skipped and reported in `skipped`. One link from two entries is written once. Feat reactions (Shield Block) are read from print later, not added one by one.
- **Daily picks** (fc82.13, 521-Architect): a choice may carry `daily: true`, a pick meant to change at daily preparations. It's an ordinary pick that stays until it's changed. Combat Flexibility (9th) has a fighter feat slot, 8th level or lower; Improved Flexibility (15th) has one more, 14th or lower. A feat already held is the usual repeat mark; prerequisites aren't checked for any pick yet, and a not_encoded line says they must be met. While unanswered, a daily slot is in `open` and also in build()'s `daily`, which a host doesn't count as unfinished; the file's `open` entry may say `daily: true`. A feat from a daily pick carries `daily: true` in `character.feats`, and so does a value pick's entry in a feat's `picks` (Ancestral Longevity's skill, fc82.40). User records may use `daily`, a boolean.
- **Rules that change no number** (fc82.14, 521-Architect): go on the sheet where a printed creature has them; not_encoded is for a rule whose absence could make a number or option wrong. The `abilities.automatic` list takes `{ id, name }` with a link (`aonid`, `game_obj`), its `text`, or `printed: true`, which is the text and links of the printed ability of that name on the record that adds it. `on: 'hitpoints'` puts it on the Hit Points line. It's written under `defense.automatic_abilities` after chain and wood's, and a bad entry is skipped and reported. Dhampir's void healing is on the Hit Points line, linked to MonsterAbilities 83. Awakened Form and Awakened Mind come from the ancestry's print. Flying Animal's and Water-dwelling's rules take their giver's name, since print gives none. A trait entry with `aonid`, `game_id` and `entry_id` is written with them and its link, as the aquatic trait is: the trait is the rule.
- **Conditions on a character** (fc82.29, 521-Architect): for the moment, like switches, so they're never steps and never in build(), the file or an export. `play(result, { conditions: [{ name, value?, ...options }] })` loads conditions.js's objects into a copy of the graph (`DAG.copy()`), then takes the view. Off-guard `{ against }` is a switch like any other, and a condition's line in `parts` carries `condition: '<key>'` and is never red. conditions.js writes its targets by role, with a creature set and a character set of node names. The creature set is unchanged; a character's attack is `strikes.*.*.attack`, never map2 or map3. The attribute conditions (clumsy, enfeebled, stupefied, drained, encumbered; part 2) reach the nodes whose `data.attribute` is theirs: AC, Perception, the saves, the skills and Lores, a non-finesse attack, and a Strike's main damage component. Not map2 or map3, and not a rune's damage. The class DC is reached through `key_attribute.<a>` (set by the key-attribute choice). A finesse attack has its own lines (modules.js finesseClumsy and finesseEnfeebled) that read `condition_value.<key>` for clumsy, frightened and sickened, so the attack is the better of Str and Dex after every penalty. Drained lowers max HP by level times its value. Spell attack, spell DC and ranged Strikes, when built, need data.attribute too. `gaining(result, name, value)` is the moment a condition is gained: the value plus the `condition_gained.<key>` lines (Bravery's -1 to frightened), never below 0, with `changes`. play() applies values as passed.
- **Reactions from print** (fc82.31, 521-Architect): under `defense.reactive_abilities`, after the `abilities.reactive` list (Reactive Strike). A feat printed as a Reaction, or as a Free Action with a trigger (pfsrd2 lists those among a creature's reactions too), is linked as Reactive Strike is, with no trigger text: the link is the rules. A reaction printed inside a feat, heritage or background (`feat.abilities`: Draconic Salvation, Plummeting Roll) has no entry to link to, so it is copied whole with `ability_type: 'reactive'`. Ordered by level, name and application path; one reaction from two sources is written once (by link, or by its content), and each row's paths entry names its application, or the list of them. Not from a person's record (build()'s applications say `user`; a lab or `user:` record the host loads may carry a json that looks printed, and only this check keeps it out), and not from one crossed out whole. `class.features[].abilities` are left out: class feature records add to the list. A feat whose data has a trigger but no action type (27 of them) isn't listed; pfsrd2 is asked whether that's print.
- **Situational lines** (`against` or `situation`, doc 02) go in the document as pfsrd2 prints a creature's, never in the number: `"<signed> <type> vs. <label>"`, one per label, the difference it makes. The type is named only when that difference is the label's own lines in full: +2 status vs. emotion over an always-on +1 status adds 1, printed `"+1 vs. emotion"`, since `"+1 status"` would read as a second status bonus a reader knows doesn't stack. Untyped lines print no type. Saves, skills, AC and Perception put them in their own `modifiers` (AC's before the raised-shield note). A label that one source gives all three saves at one value is `saves.modifiers`, `"+2 status to all saves vs. emotion"`; otherwise each save has its own (`"+4 status vs. mental"`). A Strike's attack lines go in `attack_bonus.modifiers`, shaped as a save's: **our one addition to the creature shape**, since pfsrd2's `attack_bonus` has none. A damage component's lines go in its `notes` string, after any notes it had. A `situation` ("in forests") is printed as written, with no "vs.": `"+2 circumstance in forests"`. Situational lines are grouped by label and by whether they are a situation, so `"+2 circumstance in forests"` and `"+3 circumstance vs. in forests"` stay two lines.
- **`character.given`** (fc82.19 c): one entry per give, by level then step id: `{ level, name?, text?, why?, ref? }`, a user-written one with no ref. A given feat or class feature is in `feats` or `class_features` too, with no `slot` (now optional there in the 0.1 schema; it sorts before the slotted ones at its level). One written in the give step has no ref: it is named `{ name?, step }`, the step that holds it. A give's `level` is 1 or more. Gear is every application whose `how` is `equipped`.
- **`character.crossed`** (fc82.20): each cross step that counts, by step id: `{ step, app, why?, name?, line? }`, `name` the record's. Left out when there are none (optional in the 0.1 schema). A crossed-out sense or trait leaves its list, so an export doesn't claim it; the host draws the struck-through row from here. A feat, class feature, given entry or Strike crossed out whole stays in its list, and every `paths` entry whose `app` it is has `crossed: <step id>`. `crossed_out` isn't in what makes `paths.rule`: only the crossed-out thing is red, not the record's other numbers. `play()` offers no situation or damage type that only a crossed-out Strike has.
- **Strike data** (fc82.19, `pf2e/strikes.js`). A Strike from print has `data` `{ group, weapon, category, traits, kind }` on its `attack`, `map2` and `map3` nodes and on each damage component: the weapon group's id, the weapon's id (`fire_poi`), its category, its traits' ids (from the name alone, so `Thrown 20 ft.` is `thrown`; rarity left out) and `kind`, how the Strike is used (`melee` or `ranged`, as the character document places it), not the mode's subtype. An effect reaches some Strikes with `where` on it: `{ target: 'strikes.*.*.attack', where: { group: 'hammer' }, value: 2 }`. A `where` value matches a data array that includes it (`{ traits: 'agile' }`). A bonus on `attack` lands once and reaches `map2` and `map3` through it. **A damage bonus targets `strikes.*.*.damage.0.flat`**, the first component, the one a printed bonus adds to: `damage.*.flat` would add it to every component (Fire Poi prints two). The document leaves these keys out of `attack_damage`, whose pfsrd2 schema allows no others. Rank nodes outside the schema's places stay out of `proficiencies`. An ancestry's or heritage's rarity is about access to it, not a trait, so it stays out of the character's traits and rarity stays Common. How creature-document steps apply to a character is still labs.md §13 step 3.
- **Size is a choice where print gives several** (Devon, #98): Automaton and Fleshwarp print Medium or Small, and Awakened Animal Tiny to Large, with no default. Such an ancestry's overlay offers them as a choice at `/stat_block/creature_type/size` (`SIZE_AT`; options the lowercase sizes). Until it's answered the slot is open and the block shows the sizes as printed ("Medium or Small"); a pick of a size the ancestry doesn't print is marked `off_list` but stays applied, as any pick that no longer fits does (§5), so it shows if it's one of the six sizes; any other value keeps the printed sizes. An overlay that lacks the choice is a mistake, and the writer throws. An ancestry with one size gives it.
- **Hit Points by size** (fc82.3): Awakened Animal prints its ancestry Hit Points by size (`hit_points_by_size`: Tiny or Small 6, Medium 8, Large 10). That needs no engine code (521-architect): options stay plain strings. Its overlay declares a node per printed size, `ancestry.{app}.hp.<size>` with the printed Hit Points as its base, and gives the sizes it doesn't print (Huge, Gargantuan) a node with base 0, so such a pick stays applied, marked `off_list`, and adds no Hit Points. A value that isn't one of the six sizes has no node and still waits. The size choice's effect is `{ target: 'hp_max', from: 'ancestry.{app}.hp.{pick}' }`; the ancestry has no Hit Points effect of its own, so until the choice is answered it gives none. `test/character-format.test.js` builds it with a stand-in record; Awakened Animal is the only ancestry in pfsrd2-data with Hit Points by size, and its overlay comes with step 5.
- **Lists** (fc82.2): a character's languages, traits and senses are list nodes, `{ list: true }` on the root, beside number and damage nodes (`src/dag.js`). An effect `{ target, op: 'add', entry: { id, name?, ...data } }` adds an entry (a sense's data is `acuity`, such as `'imprecise'`, and `range` in feet; `sources` is refused, since `resolve` gives each entry its own); one id is one entry, with every source that adds it in load order (level, then application path, §5), and its name and data from the first source in that order that gives each field. So a bare pick of `common` shows the grant's "Common"; two sources giving a field differently mark `list_conflict`. `resolve(list)` gives the entries by id; `resolveAll()` and `names()` stay numbers only, so a `from`, `count` or `pool` naming a list is `bad_reference`. Kinds don't mix: an entry on a number, rank or damage node, a plain value on a list, or `where` on an entry is refused at load, and one that arrives by wildcard is listed `kept: false`.
  - `op: 'remove'` (fc82.40, 521-Architect): `{ target: 'traits', op: 'remove', entry: { id: 'plant' } }`, for Fungus Leshy's "You lose the plant trait" (Player Core p. 67). It takes the entry's id alone, on a list named exactly (no wildcard). It always wins, whoever adds the entry and at whatever level, so load order doesn't matter; print that gives back a lost trait isn't covered yet. Everything that reads the list sees it without the entry: an `instead`, a trait filter, `held` and the document. explain() lists the entry in `removed`, `{ ...entry, sources, by }`; a remove with nothing to remove is a modifier with `kept: false`. Crossing out the line brings the entry back. Not in user records yet. A Strike's traits are data on the Strike, not a list, so "your fist loses the nonlethal trait" isn't covered.
  - `instead: { has, in, entry }` adds `entry` in place of the effect's own when list `in` holds `has`: "or darkvision if your ancestry already has low-light vision" (14 heritage records, 11 names) reads `ancestry.senses`, not `senses`, since 16 feats give low-light vision and a feat's isn't the ancestry's. A list that an instead reads can't itself take an instead, so there are no cycles.
  - `already_has` (fc82.1's duplicate): a pick adding an entry that a grant, or a pick with a smaller step id, already gave is marked on the pick, never the grant, and stays applied (Devon's rule). It works across choices and records, whatever the stored order, and appears when a later change (a new ancestry) grants a language already picked. A second pick of one value in one distinct slot or group is left to its `not_distinct`.
  - `result.held` is every list's entries with their sources, so the Lab can hide what the character has.
  - The writer reads traits, languages and senses from `held`, each by its name, else its id in title case; a sense's `acuity` and `range` are written as a monster's in pfsrd2-data are (`modifiers: [{ name: 'imprecise', subtype: 'modifier' }]`, `range: { range: 30, text: '30 feet', unit: 'feet', subtype: 'range' }`). Of a vision family only the strongest shows (Darkvision hides Low-Light Vision, Greater Darkvision hides Darkvision); `held` keeps every entry.
- **The heritage choice** offers the heritages whose ancestry, matched by name rather than by link id (remastered Elf is aonid 60 and legacy Elf 2, and Desert Elf links only to 2), is the chosen ancestry's, plus every heritage that names no ancestry. All 24 such published heritages are versatile heritages. Where a heritage exists in both versions, the picker (the Lab) shows the remastered one; the engine accepts either.
- **Ancestry feats:** the ancestry-feat slots read a list node, `ancestry.feat_traits`, with the filter `any_trait: { list, empty }` (`empty` is what the mark says while the list is empty: "choose an ancestry first"). The ancestry adds its name, which is a trait on every one of its feats, and a versatile heritage adds its own (Aiuvarin adds elf as well, as printed: "you can choose from aiuvarin and elf feats in addition to those from your ancestry").
- **Resistances and Speeds:** the root has a number node per damage type, `resistances.<type>`, and per other Speed, `speed.<type>`, written as pfsrd2-data writes a creature's, with no walk entry when walking Speed is 0 and the character has another (an aquatic animal). A granted one is `bonus_type: resistance` or `speed`, stacking `highest`: two to one type don't add (Player Core p. 408 for resistances; #115 for Speeds), and an untyped increase adds on top. A test checks every shipped overlay types them; user records will get the same hint in the import check. Arctic Elf's resistance is a module: half the level, minimum 1.
- **The Player Core heritages** (fc82.40) are in `pf2e/records/heritage/player_core.js`, but for the Human's, the Elf's and Aiuvarin, which have files of their own. Razortooth Goblin's jaws and Cactus Leshy's spine are records of our own (`pf2e:heritage-attack:…`) that the heritage grants beside the Fist. "12 Hit Points from your ancestry instead of 10" is +2. `feats.multilingual` counts Multilingual feats for a Nomadic Halfling's languages. The Dwarf's Clan Dagger is its printed text; the player equips the free one.
- **The Fist and animal attacks:** the root grants every character the published Fist (Player Core p. 277), whose grant is `shown_while: 'unarmed.fist'` (base 1). Awakened Animal's table (11 attacks in the brawling group) is the published Fist plus 10 records of our own; each of the 10 sets `unarmed.fist` to 0, so the document leaves the root's Fist out and explain() names what replaced it. Each heritage's choice (`animalAttack`) offers any unarmed weapon, its typical ones first. A picked Fist is the same record as the root's, so the document shows it once; Fist and the 10 are `repeatable`, so that isn't marked.
- **A class's printed fields** (fc82.7, `printedRules`) give its rules, and nothing it can't read throws: a record with no overlay still builds (labs.md §6). What it can't read goes to `not_encoded`, and a test checks each class we ship leaves nothing there. Of the 23 remastered classes, 9 read whole; the rest print a rule chosen elsewhere (a deity's favored weapon, a racket's skills) for their overlays to give.
  - `hit_points` gives `hp_max`, (value + Con) × level. The node `class.trait` holds the class's id (Natural Ambition reads it).
  - `key_attribute`: one attribute gives `boosts.<attr>` +1 and `class_dc` from it (the Wizard), several a choice `key-attribute`. One printed with `or_other` (the Rogue, whose racket may change it) is left to the overlay.
  - `proficiencies` give rank effects, matched by their printed words: Perception, the three saves, the class DC, "all armor" and each armor, "unarmored defense", and the four weapon categories. An untrained one is the default and gives nothing.
  - Skills by their words: "your choice of X or Y" is a choice (`class-skill`), a plain skill name a fixed rank, and `additional_skills` N the choice `skills`, count Int + N. Anything else ("Society and Warfare Lore", "Religion and either Nature or Occultism") is `not_encoded` until an overlay says otherwise.
  - The advancement table gives the slots at every level from 1 to 20: "<class> feat", "skill feat", "general feat" (feats of that trait, up to that level) and "skill increase". Every other named feature needs a grant whose `feature` names it, or `mergeOverlay` lists it in `not_encoded` with its level, so a character past 5th loses nothing silently.
- **Class features** are records of our own, `pf2e:class-feature:<class>:<slug>`, one file per class (`pf2e/records/class_feature/`), each naming its class's record and the feature there. A rank increase is a rule; the rest is `not_encoded`. The Fighter grants all 16 of its features up to 20th; a feature printed as a published feat (Shield Block) is granted by its ref.
- **Unarmored AC** (Player Core p. 271): the root adds Dex (`bonus_type: 'ability'`) and unarmored proficiency to `ac` as two effects, each 0 while `armor.worn` is above 0, so explain() shows both parts. Each armor overlay adds 1 to `armor.worn` and gives its own Dex cap and proficiency, replacing them. Two suits are marked `over_max` (fc82.8).
- **Degrees of success** (fc82.11, `pf2e/degrees.js`): a rule that changes a save's degree is an entry on that save's list node, `degrees.saves.fortitude`, `.reflex` or `.will`: `{ id, from, to, traits?, against?, text }`. Bravery is `from: 'success', to: 'critical_success', traits: ['fear']` on Will; Battle Hardened and Tempered Reflexes the same on Fortitude and Reflex with no traits. `traits` means all of them, so "a disease or poison" is two entries; they are lowercase trait ids (`fear`, not pfsrd2's printed "Fear"), and a caller passing the printed name misses the entry with no warning. `text` is the printed sentence. The character document doesn't print these, so **a host must show each entry's `text` beside its save**, from `held`; that is why such a rule leaves `not_encoded`. `against` (fc82.39) is for what no trait names, in a switch's words ('effects that would control you'), and the entry counts only if the caller passes them. `degreeOf({ total, dc, die, adjustments, traits, against })` is the reference for what the entries mean, usable in a browser or under goja: total against DC (DC + 10 or more a critical success, DC - 10 or less a critical failure); a natural 20 or 1 (`die`) a step up or down first, never past either end, and none with no `die`; then the entries whose `from` is that degree and whose traits the check has all apply once, never chained, the best `to` winning. Not modelled: "one degree of success better or worse" (incapacitation, some spells), which is a step, not a from and to, and depends on the other creature's level; it stays with the caller. Chain and wood armor specialization act on the critical hit's damage: the sheet shows their numbers as abilities and the consumer applies them (fc82.18).
- **A Strike's rank and familiarity** (fc82.39, `pf2e/strikes.js`): each Strike from print has `strikes.{app}.<name>.rank` (STRIKE_RANK: the better of its category's and its group's rank), which its attack's proficiency, weapon specialization and critical specialization all read, and `strikes.{app}.<name>.familiar`, base 0. Above 0, the Strike also counts as the next simpler category (advanced as martial, martial as simple), so its rank is the best of both. A feat adds 1 to `strikes.*.*.familiar` with a `where` on the Strike's data; add `category` for a feat that prints only one half. `weapons.untrained_level` above 0 makes your level the proficiency bonus of a weapon's Strike you're untrained with (Martial Experience), never an unarmed attack's.
- **`uncommon_weapons`**, a host list (`build`'s `lists`) for Unconventional Weaponry: `{ id, name }` for each published weapon with the uncommon trait, `id` from `weaponId(name)` (pf2e/strikes.js), which is also a Strike's `data.weapon`.
- **Critical specialization** (fc82.17, `pf2e/strikes.js`): each Strike from print has a node `strikes.{app}.<name>.critical_specialization`, base 0, whose `data` is the Strike's data (so a `where` can match it) and `text`: the weapon group's id and its printed effect, read from the weapon's own mode (`weapon_group.text`; every published mode has it). A weapon with no printed text leaves `text` out and adds a `not_encoded` line naming the group. The node is above 0 while a grant covers the Strike; grants sum, so **a host tests above 0, not equal to 1**, and shows `data.text` beside the Strike, as with the degree entries. The effect itself (a condition, forced movement, bleed) happens at the critical hit and is the caller's. Grants are kept apart from the rank test: a grant at a proficiency threshold is a root node, `critical_specialization.master` (rank fold), which the Fighter's Weapon Mastery sets, and every Strike reads it through `CRITICAL_SPECIALIZATION` with its own `rank` and `min: 3`; a later grant at another rank is another node and `min`, the same module. A grant for a weapon group needs no module: an effect on `strikes.*.*.critical_specialization` with `where: { group }`. Not covered yet: grants by weapon name or trait (an ancestry's weapons), which need more fields in the node's data, added with the first one built; grants that depend on the moment (while raging, against an off-guard target or your hunted prey), which stay text; and grants that swap the DC ("use your spell DC in place of your class DC"): the group text says class DC, so such a record keeps that sentence as `not_encoded`.
- **Armor from print** (fc82.15, `pf2e/armor.js`): `printedRules` gives a published armor (`stat_block.subtype` armor) its rules with no overlay: 1 on `armor.worn`, its AC bonus (`bonus_type: item`), Dex up to its Dex cap (`ability`), proficiency in its category (Explorer's Clothing is category unarmored, so it uses unarmored defense and keeps its Dex cap), and its Speed penalty on every Speed. Meeting its Strength value (`strength.remastered_value`, a modifier) takes 5 feet off the penalty, so -10 becomes -5 (Player Core p. 271). Each Speed node has `data.min: 5`, so a penalty never takes it below 5 feet and a Speed of 0 stays 0 (p. 420). Its check penalty (p. 274, untyped) goes on each Strength- or Dexterity-based skill (Acrobatics, Athletics, Stealth, Thievery) through `ARMOR_CHECK`, which drops it when you meet the Strength value (fc82.16). Flexible leaves it off Acrobatics and Athletics; noisy keeps it on Stealth whatever the Strength (`always`). Two rules stay `not_encoded` lines, since a skill's number can't hold them: the attack-trait exception ("the Athletics number includes it", only when Athletics takes the penalty) and aquadynamic's "in water or similar liquids". Hindering is -5 on every Speed, beside the armor's own penalty, whatever the Strength. Every other trait with a rule (bulwark, ponderous, laminar, entrench, comfort, inscribed, adjusted, aquadynamic) is a `not_encoded` line, and a trait the code doesn't know is listed by name; rarity isn't listed. With no printed Strength value the penalty's Strength is never met.
- **Armor specialization** (fc82.9; Player Core p. 272, wood in Treasure Vault p. 9): the root has `armor_specialization.medium` and `.heavy` (rank nodes, 0 or 1), which a class feature sets (the Fighter's Armor Expertise sets both). A medium or heavy armor whose group gives a flat resistance adds it while its category's node is set: plate slashing, composite piercing and leather bludgeoning 1 or 2 (medium or heavy), skeletal precision 3 or 5, `bonus_type: resistance`. The armor's potency rune adds to it (fc82.27). Chain and wood (fc82.18) put their number for a critical hit, spec + potency, on `armor_specialization.critical_reduction` and `.critical_retaliation` (`bonus_type: armor_specialization`, the highest counts). The character document shows each above 0 as an automatic ability under `defense.automatic_abilities` with its printed text, `value` (whose path is the node) and wood's `damage: [{ formula, damage_type: 'piercing' }]` (pfsrd2's ability has no `damage_type`; its `damage` is a list of attack_damage). It's named "Armor Specialization (chain)" whenever a worn armor's line is above 0, whatever else adds or wins, and "Critical damage reduction" or "Critical retaliation" when no armor's line is. Applying either when you're hit is the consumer's (a Let's Roll bead): chain needs the hit's damage before doubling. Light armor has none.
- **Advanced weapons in a group** (fighter weapon mastery: "to expert with the advanced weapons in that group", Player Core p. 139): the root has `rank.weapon_groups_advanced.<group>` beside `rank.weapon_groups.<group>`, and an advanced weapon's Strike uses the better of its category's rank and this one. The document lists it as `proficiencies.weapon_groups_advanced`, an optional field present once a group has a rank.
- **Listing records of our own:** `shippedRecords()` gives each one's shipped ref (`{ id, name, book, page }`, which a pick saves as it is), name, type, traits, book and page, for a host to filter as it filters the data API's records. The rules root isn't one.
- **Known gaps in the document:** Spells keep a `rank`, not a `level`, so a choice's `level` filter can't read them; that matters once a choice offers spells.
- **`h1hn.10`** (class levels on a creature) reads the same class records and is the first real test.
