# 521-engine: lane document

For someone who starts on a 521-engine ticket with no history. Ids like `bd_521Studios-fc82.99` are tickets in the studio's private tracker; this file shortens them to `fc82.99`.

Checked on 2027-01-02 against these commits of `main`:

| Repo | Commit |
|---|---|
| 521-engine | `09a995518bfef758cefb75d20e764e74df1cf47f` |
| pfsrd2-data-api | `b375edd92c744409abf711b65a50611046156e46` |
| monster-lab | `89c77c6816774b7c1c710e0a15b2f9bc1f95ab75` |
| encounter-builder-web | `01b302e90e24ac52b7c2e45060c4f4006b45dbb4` |
| pfsrd2-display | `7510209e290d87fdc32e2f2477c6c153ede65b83` |
| PFSRD2-Data | `88f9ecb1c2` (the coverage figures: `8dd4865ea91207beabeba23dd71946b43c948699`) |

Pins and branch states go out of date first. Check them with the commands given here.

## 1. What this lane owns

| Here | What |
|---|---|
| `src/` | The core: graph of nodes and effects (`dag.js`), replay of records and choices (`build.js`), JSON diff, checks on records users write (`user.js`). Knows no game system. |
| `pf2e/` | Pathfinder 2e: steps on creatures (`apply.js`), templates and families (`templates.js`), levels, Strikes, runes, the character document (`character.js`). |
| `pf2e/records/` | Overlays: the rules of a published record, keyed by its `entry_id`. The text stays in PFSRD2-Data. |
| `schemas/` | Format 0.1 for a character or Lab creature in a file. |
| `goja/` | Runs the tests in goja (a JavaScript engine in Go) and builds the one-file bundle servers use. |
| `tools/` | Comparisons with our data and with the Go engine, coverage, drafting aids. |

Not owned here: the published data and its parser (PFSRD2-Data, PFSRD2-Parser), the Go template engine (pfsrd2-data-api), the apps and how they look, and the plan for the family of Labs (521-architect, `docs/architecture/labs.md`).

There is no environment, deploy, tag or release. A merge to `main` changes no app until that app takes a new copy. To undo a merged change, revert its PR; to undo it in an app, see section 2.

## 2. How a change reaches each app

| App | Its copy | Version on its `main` | How it takes a new one |
|---|---|---|---|
| pfsrd2-data-api | `service/internal/jsengine/engine.js` | `26d06111ded98c191de676aa8f412cb637bdc477` | `service/scripts/vendor-engine.sh [521-engine checkout]`, then a PR there. The checkout must be clean and at a commit on `origin/main`. |
| monster-lab | `service/internal/engine/engine.js` and `web/src/engine.js` | `26d06111ded98c191de676aa8f412cb637bdc477` | `scripts/bundle-engine.sh [521-engine checkout]`, after `npm ci` in `web/`, then a PR there. Takes `origin/main`, or the commit in `ENGINE_REF`. |
| encounter-builder-web | through its monster-lab pin | `eb5ee1f34abfef8871d8b5d597a0e1ddae4a8638` (monster-lab `63313f2d`) | Move the monster-lab pin in `package.json`, after monster-lab has merged. |
| pfsrd2-display, lets-roll, encounter-builder-api | none | | They run no engine code. |

Read a pin again, from a folder with the checkouts side by side:

```bash
git -C pfsrd2-data-api show origin/main:service/internal/jsengine/engine.js | head -1
git -C monster-lab show origin/main:service/internal/engine/engine.js | head -1
git -C encounter-builder-web show origin/main:package.json | grep monster-lab
```

- In each of the three apps a merge to `main` deploys staging, and production is a manual run of its deploy workflow that needs Devon's yes. Production of pfsrd2-data-api and monster-lab ran `26d06111` on 2027-01-02.
- Way back in an app: deploy its previous commit, or vendor the older engine commit again.
- **Move pfsrd2-data-api and monster-lab together.** A creature opened in both should get the same numbers.
- monster-lab's service keys its stored replays by the engine's hash, so a new copy recomputes them: a changed rule can change a saved creature.
- monster-lab's wrapper imports names from `pf2e/apply.js`, `level.js`, `rules.js`, `tables.js` and `src/index.js`. Renaming one breaks its bundle; the list is in `scripts/bundle-engine.sh`.
- pfsrd2-data-api's bundle holds all of `pf2e/`, characters too. Monster Lab's leaves out what it doesn't import.
- pfsrd2-data-api picks its template engine with `TEMPLATE_ENGINE` (`js` in both environments). Staging runs the Go engine as well and logs differences. Go still applies runes until `qn7m4` is finished, so **a new template rule may need both engines**.
- **Order when data needs a new rule:** both engines in production first, then the schema and its readers, then the data. Data that arrives first is read wrongly or ignored.

`main` is 38 commits ahead of `26d06111`, nearly all of it characters. On the 1,902 recorded template results the two give the same answer, so no app is waiting for an update.

## 3. How it works where the code doesn't say

- **Recompute, never patch.** An effect is never removed from a number; the whole result is built again from the base and the steps. `explain()` lists every part of a number with its source.
- **Published record plus overlay.** `mergeOverlay(published, overlayFor(ref))` joins them. Much is read from print with no overlay: every weapon, armor, background, deity, order and companion. Add an overlay only when print can't be read.
- **Nothing to encode is also a result.** A reviewed option with no effect on the sheet goes in `pf2e/records/review/no_rules.js` with its reason. An option in neither place is unread, and the sheet says so.
- **New record files** are imported by hand in `pf2e/records/index.js`.
- **Modules.** Functions that records need are in `pf2e/modules.js` under an id that hashes their source. After editing one, rename it, or the tests fail:

  ```js
  // node rehash.mjs <checkout>
  import { createHash } from 'node:crypto'; import { readFileSync, writeFileSync } from 'node:fs';
  const f = process.argv[2] + '/pf2e/modules.js'; const { MODULES } = await import(f); let s = readFileSync(f, 'utf8');
  for (const [id, fn] of Object.entries(MODULES)) {
    const h = `cmp:${createHash('sha256').update(fn.toString()).digest('hex').slice(0, 12)}`;
    if (h !== id) s = s.replaceAll(`'${id}'`, `'${h}'`);
  }
  writeFileSync(f, s);
  ```

- **What a host must do for a character** (no app does yet): load what `refsOf` asks for until it asks for nothing new, call `withPrerequisites(build(...))`, then `characterDocument`; `play` adds switches, conditions and active effects. Pass the lists of weapons, skills and languages (`fc82.55`), and limit the number of steps (`fc82.49`).
- **Time budget** (design 14, section 9): one changed choice on the realistic 20th-level build under 50 ms in a browser and under 250 ms on the Labs service. `node tools/bench-character.mjs` and `go run . bench` in `goja/` measure it.

## 4. Before a merge

```bash
npm test
cd goja && go run . .. && go run . bundle .. > /dev/null    # CI runs exactly these two jobs
```

Both must pass: servers run goja, and it lacks things Node has. Then, by kind of change:

| Change | Also run, and put the result in the PR |
|---|---|
| A rule on creatures, templates or families | `node tools/template-results.mjs diff` shows what changes on the recorded templates, families and options. Explain each difference, then `node tools/template-results.mjs record`. |
| The same, where the Go engine has the rule too | `node tools/template-parity.mjs check`, and `check --live --template <path> --creatures all` against every creature (about 35 s and 1.4 GB a template). |
| Newer data for those recordings | `node tools/template-results.mjs corpus`, in a PR of its own, never with a rule change. |
| More records read | `node tools/coverage.mjs <PFSRD2-Data> <commit> > docs/coverage.md` |
| A class | `node tools/unsaid.mjs <PFSRD2-Data> <class> [highest feat level]` lists printed sentences our texts lack. A person reads the list. |
| `pf2e/strikes.js` | `test/character-format.test.js` and `test/pf2e-general-feats.test.js`: they hold whole Strikes. |

A recorded hash says that a result changed, not that it is right. So:

- A new or changed rule needs at least one result worked by hand from the book, with its page, in a test.
- `test/printed-creatures.test.js` compares 25 templates with creatures Paizo published.
- Each new record is read against print by someone who didn't write it, and compared with Archives of Nethys. Fetch its pages one at a time, a few seconds apart. Where the two differ, see section 5.
- A PR that drops, merges or alters a printed option says so plainly.

`template-parity.mjs check` warns today that the Go engine changed after the recordings were made. That is known: 57 of 58 pairs match and one is a listed Go fault.

**Before an app's release** with a new engine: run `node tools/template-results.mjs diff <the app's current pin>` here and read what will change; run that repo's own tests; on its staging, apply Elite, Weak and one family to a creature and compare with the book.

## 5. Devon's standing decisions

Quotes are Devon's words. The others are summaries of an answer given through the project manager.

| Date | Decision |
|---|---|
| 2026-11-10 | No code is compiled at run time. What a GM writes is declarative and never carries JavaScript. Bonuses of an unknown type add up. |
| 2026-12-22 | When Archives of Nethys and the printed book differ, the book wins. |
| 2026-12-22 | Level is an output. Encounter budgets use the level the rules give; the calculated level is advice. |
| 2026-12-23 | "the engine should eventually be able to do character building, so just keep that in mind." No creature-only choices in the core. |
| 2026-12-23 | Legacy creatures follow the legacy building rules (Gamemastery Guide). |
| 2026-12-25 | Every kind of game object gets a Lab. Rules are written as `.js` records in this repo; the build turns them into JSON plus reviewed code. |
| 2026-12-26 | Picks beyond the allowed number, or that no longer fit, stay applied and are flagged. Choices may spend from a shared pool. |
| 2026-12-27 | "a user using this app should be able to go straight from a book and make the thing they want to make, not have to adapt to our weird data that did a thing to make stuff easier for code." |
| 2026-12-27 | People may break the rules, and the sheet says so: "red for rule violations. blue for rules changes that have been approved by the gm". An owner can't approve their own exceptions. |
| 2026-12-27 | Every value shows where it came from and takes a note. What the rules gave can be crossed out, with a reason, and restored. |
| 2026-12-27 | "yes, a character can mix rules" (legacy and remastered). Turning off a damage type covers every Strike until it's turned on again. |
| 2026-12-27 | Where print gives several sizes, size is a choice with no default. |
| 2026-12-31 | "I don't want infrastructure in js because it's a security dumpster fire." No Node on servers; this engine inside Go is fine. |
| 2026-12-31 | A legacy option with no remastered version may be used on a remastered class, with `legacy: true` in its record. Where a remastered version exists, a remastered character gets that one. |
| 2026-12-31 | Companions, snares and battle forms are needed before Character Lab is released. All three are built. |
| 2026-12-31 | The Go template engine is deleted last, and only on Devon's own yes (`qn7m4`). |
| 2027-01-01 | "thrown javelins and bombs DO work with Attack Stratagem". The engine does this; the rest of the newer wording is a ticket. |

**A difference from Archives of Nethys:** one that removes an option waits for Devon. One that adds something or corrects a number is fixed once the project manager has seen it. `rftx6` has the list so far.

### Readings Devon can still overrule

Made by this lane, the architect or the project manager where print is unclear:

| Reading | PR or ticket |
|---|---|
| Serene Mutagen's -1 is on every attack roll, weapons too. Other reading: only the attack rolls of offensive spells. The sheet says so. | #284 |
| Mystic Armor's AC isn't counted while armor is worn. | #283 |
| With property runes from two sources on one attack, the higher potency counts. | `fc82.104` |
| Animal Form at 4th rank gives 10-foot reach, but the frog's tongue keeps 15. | #285 |
| A Dog Kholo's +5 feet and Fleet add up, to 35 feet. | #277 |
| "Greater raging specialization" in Superstition means greater weapon specialization. | #266 |
| Flexible Spellcaster: the same spell picked twice for the collection is marked. | #238 |
| Wellspring Mage gives up the 10th-rank slot too. A GM can give it back. | #239 |
| A dart fired from a shield adds no Strength and isn't a thrown weapon. | #158 |
| Drakeheart Mutagen's drawback and polymorph's loss of Speeds come from Archives of Nethys; our data lacked them. | `bo47i`, `gnzvk` |
| The Oracle's repertoire uses the newer wording: three 1st-rank and three 2nd-rank spells. | #272 |

## 6. The character creator (`fc82`)

Nothing of this is in an app. The design is [14](design/14-choices-and-records.md) here and `labs.md` in 521-architect; [coverage.md](coverage.md) has the exact counts by book and level.

**Built, on `main`:** choices, grants, replay, prerequisites and the character document; the 16 classes of Player Core and Player Core 2, with their class features to 20th level and feats to 5th; both books' ancestries, heritages, backgrounds, general and skill feats to 5th level; feats of levels 6 to 10 for Fighter, Barbarian, Bard, Champion, Cleric and Druid; ten class archetypes; weapons, armor, shields, runes, bombs and items to 5th level; conditions, switches, active effects and battle forms; companions, familiars, pets and snares; crossing out and homemade entries.

Of all remastered books that is 16 of 23 classes, 675 of 1,512 feats of levels 1 to 5, 171 of 1,195 of levels 6 to 10 and 21 of 1,226 above that. No legacy class is read.

**Written, not merged:** feats of levels 6 to 10 for the other ten classes, and the ancestry, skill and general feats with them. Eleven branches, each on top of the one before, in this order: `engine/investigator-6-10` (PR #292), `monk`, `oracle`, `ranger`, `rogue`, `sorcerer`, `swashbuckler`, `witch`, `wizard`, `alchemist`, `ancestry`. They merge in that order, one PR each. PRs are squashed, so each remaining branch has to be moved onto the new `main` after every merge; `docs/coverage.md` conflicts each time and is simply generated again. Commits and review state are on `fc82.99`.

**Next, in the project manager's order:**

1. `fc82.99`: merge those branches, then the 49 permanent items above 5th level, which have their own ticket.
2. `fc82.120`: battle forms of the Druid's later shape feats, with the rest of `fc82.102` (potions, elixirs and mutagens).
3. `fc82.115`: archetype feats of both core books to 10th level. Ask Devon which archetypes come first.
4. `fc82.116`: levels 11 to 20.

`fc82.104` (runes on handwraps) waits for `4b67t` in pfsrd2-data-api. Character Lab's own screen isn't started and isn't this lane's.

## 7. Traps

- **goja runs a naive bundle.** A record imports only named exports from `pf2e/*.js`, one import a line, and never from another record. No runtime dependencies.
- **Tests in goja.** A test that reads fixtures goes in `fixtureTests` in `goja/main.go`. In `nodeOnlyTests` goja skips it. A test's top-level names mustn't equal exported names, and `notDeepEqual` doesn't exist there.
- **Bonus types.** A Speed or resistance effect needs its bonus type, or an entry in the list of plain increases (`test/printed-rules.test.js`). Every Dexterity cap has `bonus_type: 'dex_cap'`. Two alternatives that mustn't add up share a type of their own.
- **Rank nodes** take only `rank` and `increase`.
- **Ids.** `entry_id` is stable and is what overlays use. `aonid` belongs to one site and can point at the other edition.
- **Both editions.** Many records exist twice with the same name. Check `edition` before copying a number.
- **Numbers in text.** When a number changes, the sentence around it is rewritten. An equal distance or duration in that text can be changed too (`71mq5`).
- **Errata.** Our data can be older than the current print. Look in the record's `errata` and in `rftx6` before calling a difference a fault.
- **Coverage counts records read, not records right.**
- **Memory.** The full goja run and live parity runs are heavy. Run one at a time.
- **Wrong turns:** plain JSON patches for templates (they can't stack or explain); deciding stacking by the order of stored steps; a mark that depends on order; reading a class from its feats list (archetype feats carry class traits).

## 8. Documents that are out of date elsewhere

- monster-lab `README.md` and the comment in `scripts/bundle-engine.sh` call this repo private. It is public.
