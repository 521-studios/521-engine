# Damage

## Overview

Damage is not one number. "4d10+17 piercing plus 3d6 fire" is a list of components, and different effects change different parts of it: "+2 damage" changes a flat bonus, a striking rune changes how many dice are rolled, a condition can add another damage type. This doc settles [doc 11 #2](11-open-questions.md#2-damage-formula-resolution).

The design adds no new kind of arithmetic. A damage node is a list of components, and each component's count, die and flat are ordinary number nodes. Modifiers on those number nodes stack by `bonus_type` and appear in `explain()` exactly as they do for AC or a save.

**Built so far** (bd 3ws6.2): damage nodes, the `set` and `append` ops, Strike damage in the converter, and the selector for decision 1.

Re-levelling is out of scope. Level is calculated from the stat block, not an input to it (Devon, 2026-12-22); see [Level](#level) below.

## What the data looks like

pfsrd2 Strikes carry damage as a list (schema 1.4, `stat_block.offense.offensive_actions[].attack.damage`):

```json
"damage": [
  { "formula": "4d10+17", "damage_type": "piercing", "type": "stat_block_section", "subtype": "attack_damage" },
  { "formula": "3d6", "damage_type": "fire", "type": "stat_block_section", "subtype": "attack_damage" },
  { "effect": "Grab", "type": "stat_block_section", "subtype": "attack_damage" }
]
```

A survey of 3,000 creature files (9,200 entries) found these `formula` shapes: `NdN+N` 5,341, `NdN` 1,639, `N` 70, `NdN-N` 51. 2,099 entries have no formula; they are riders such as Grab or Pull 10 feet. Components may also carry `persistent: true`, `splash: true` or `notes`.

## The damage node

The converter turns each damage list into one damage node, named under its attack (`attacks.jaws.damage`, following [doc 08](08-creature-schema-migration.md#phase-2-attacks-as-sub-objects)). The node's `pointer` is the host list, e.g. `/stat_block/offense/offensive_actions/0/attack/damage`.

Components line up with host entries by index:

| Host entry | Component |
|---|---|
| has a `formula` | `{ count, die, flat, type, attribute?, persistent?, splash? }`, where count, die and flat are number nodes named `attacks.jaws.damage.0.count` and so on |
| has no `formula` (a rider) | `{ passthrough: true }`; the engine never touches it |

A formula parses as `count d die ± flat`. A bare number is `count 0, flat N`. All 8,694 formulas in pfsrd2-data's creature files parse, and render back to the same string (checked 2026-12-22). If a future formula doesn't, or an entry has no `damage_type`, the converter keeps the component as a passthrough, so the stat block still shows the printed text.

The flat is decomposed the same way as other stats (Devon's model: live ability mod plus a stored remainder):

- **Melee and thrown Strikes:** the main damage, the first entry with a formula, records `attribute: 'str'`. When the creature has a Str score, its flat has the stored remainder as its base and an effect `{ from: 'attributes.str', bonus_type: 'ability' }`: 4d10+17 for a Str +7 creature stores a remainder of 10. Without a score the flat is stored whole, and `attribute` is still recorded.
- **Other Strikes and abilities:** no `attribute`; the whole printed flat is the remainder.

Every stat works this way: AC, saves, skills and attack bonuses already read their attribute the same way (`pf2e/convert.js`). The converter decides which flats read which attribute; the engine only sees `from`. Added damage (the 3d6 fire) gets no ability modifier: damage bonuses go to the Strike's main damage, which the converter puts first.

## How effects change damage

There is no `dice` op (it is removed from [doc 02](02-game-objects.md#ops)). Each change uses an op that already exists:

| Change | Effect |
|---|---|
| +2 damage (Elite) | `add` 2 to `attacks.*.damage.0.flat`, untyped |
| −2 status penalty | `add` −2 to the flat, `bonus_type: status`; stacks like any status penalty |
| Striking (more dice) | `set` on `.count`; set replaces the base, adds stack on top |
| Bigger die | `set` on `.die` |
| +1d6 fire from an ability or condition | `append` a component to the damage node: `{ count: 1, die: 6, type: 'fire' }` |

An appended component's count, die and flat become number nodes too, named after the effect's source (`attacks.jaws.damage.fire-aura.flat`), so later effects can target them by name or with `where: { type: 'fire' }`, and a modifier aimed at one stays with it whatever else is appended or removed. So a source appends at most one component to a damage node unless each carries its own `id` (fc82.25: a plain name; the numbers are then `<damage>.<source>#<id>.count`, and without one they stay as they were). `appendSegment(source, id)` gives that segment, for a host naming an appended component's numbers; `explain()` lists the component with its `source` and `id`. A source has no dots, and the name must be free (a source called `0` would collide with the host's first component). `flat` defaults to 0. Appends go on in the order their effects were added, like the other list ops ([doc 02](02-game-objects.md#ops)), and a wildcard target such as `attacks.*.damage` reaches damage nodes added later. Removing the damage node drops the appends aimed at its exact name and the modifiers on its numbers, as `removeNode` does for modifiers; wildcard appends stay. An append takes only a `value`, and optionally `where`, `against` or `situation` (fc82.21): no `from`, `compute` or `bonus_type`. Its `where` (fc82.98.3) is read against the damage's first printed component, so a record can add damage to melee Strikes only; its value's `needs` is a node, and at 0 the component isn't there, as on a declared one. A user record's append takes neither. `explain()` names the source that appended it. A keyed append (vitalizing's `+1d6 persistent vitality` against undead) counts only while its switch is on in a view (doc 03): its numbers always exist, so other effects can target them, and `explain()` lists it with its key either way, marked `off: true` while off. Off, it's left out of the formula, `parts()` and `applyTo`. A line with a key on such a component counts only when both keys are on. A key on a count or die works as on any number: holy's 1d4 spirit plus `+1` against unholy targets on its count reads 2d4 in that situation. A declared component may carry `against` or `situation` too (fc82.23: a character's vitalizing rune is declared in the Strike's own damage, since one record can't append twice): it works as a keyed append does, and `switches()` names the source that declared the damage. Such a damage has no pointer, since the host's list can't show a component that's off. The character document is always the default state, every switch off: a keyed component is a note on the first printed component ("+1d6 persistent vitality vs. undead"), never in the damage list, and a keyed count or die line is its own component's formula in that situation ("2d4 vs. unholy targets").

Elite gives +4 instead of +2 to abilities with limited uses (spells, breath weapons). The converter will record `limited: true` on those damage nodes, so the template can target them separately; it converts only Strike damage so far.

## explain()

`explain('attacks.jaws.damage')` returns:

```js
{
  node: 'attacks.jaws.damage',
  pointer: '/stat_block/offense/offensive_actions/0/attack/damage',
  formula: '4d10+19 piercing plus 3d6 fire',
  components: [
    { type: 'piercing', formula: '4d10+19', count: <explain>, die: <explain>, flat: <explain> },
    { type: 'fire', formula: '3d6', count: <explain>, die: <explain>, flat: <explain>, source: 'fire-aura' },
    { passthrough: true },
  ],
}
```

Each `<explain>` is the ordinary number `explain()`. So the flat for 4d10+19 lists the remainder 10, `ability` +7 from `attributes.str`, and `elite` +2. That gives the "2d8 (base) + 9 (Str) + 2 (elite)" breakdown doc 11 asked for. The transparency property (resolved equals base plus kept modifiers) holds per number node with no new code.

## applyTo() and diff()

`applyTo(doc)` writes each component's rendered formula to `${pointer}/${i}/formula`. Rendering is `${count}d${die}` followed by the signed flat. A zero flat is omitted, and a count of 0 renders the flat alone. Appended components go on the end of the host list as `{ formula, damage_type }` plus the value's other fields (e.g. `persistent`); the value's `type` is written as `damage_type`. Passthrough entries are copied unchanged.

`diff()` then reports a changed formula as a `replace` on that one string, and an appended component as an `add` at the end of the list. Consumers already highlight both.

Rendering an unmodified, parsed formula gives back the published string. The implementation keeps that as a test over pfsrd2-data.

## Out of scope

These happen at roll or hit time, so they belong to the consumer, not the stat block:

- doubling on a critical hit (whether a roll is one is `pf2e/degrees.js`'s `degreeOf`, doc 14 §11);
- the minimum of 1 damage;
- weakness and resistance, which depend on the target.

## Level

`calculated_level` (`pf2e/level.js`, see doc 08 "As built") reads the best Strike's average damage, compared with the GM Core Strike damage table. Nothing in this doc reads level.

## Decisions

1. **Str-based damage (Devon, 2026-12-22).** Damage gets its bonus from an attribute, so the converter records it as the component's `attribute` and, when the creature has that score, backs it out of the flat. It is part of the damage's data, not a tag added for one condition. Enfeebled's status penalty targets the damage components whose `attribute` is `str`. The selector is general (bd 3ws6.2): a node can carry `data`, a damage component's count, die and flat carry the component's data, and an effect's `where` limits it to target nodes whose data matches. The converter records `attribute` on every stat built on one, so enfeebled is three effects with `where: { attribute: 'str' }`, on `attacks.*.bonus`, `attacks.*.damage.*.flat` and `skills.*`.
2. **Which components count toward `calculated_level`** (decided with the rating tables, bd 3ws6.1). A Strike's damage is the sum of its components' averages, persistent damage excluded, and the best Strike counts. The fitted weight of Strike damage is 0.017, second smallest of the seven inputs after Perception's 0.015, so this choice barely moves the result.
