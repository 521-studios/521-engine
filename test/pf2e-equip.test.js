import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyStep, gearEntry, moveItem, strikeTraits, tagItems, untagItems } from '../pf2e/apply.js';
import { RUNE_CHOICES } from '../pf2e/rules.js';

// Trimmed from pfsrd2-data (schema 1.4): Boggard Warrior and Scout, and catalog items. Inline so goja runs it.
const link = (name, aonid, obj) => ({ links: [{ alt: name, aonid, 'game-obj': obj, name, type: 'link' }], name, subtype: 'item', type: 'stat_block_section' });
const strike = (kind, weapon, bonuses, formula, type, traits) => ({
  attack: { action_type: { name: 'One Action' }, attack_type: kind, bonus: { bonuses }, damage: [{ damage_type: type, formula }], name: kind === 'melee' ? 'Melee' : 'Ranged', traits, weapon },
  name: kind === 'melee' ? 'Melee' : 'Ranged',
});
const warrior = () => tagItems({
  name: 'Boggard Warrior',
  stat_block: {
    creature_type: { level: 2 },
    statistics: { str: 4, dex: 0, con: 3 },
    defense: { ac: { value: 17 } },
    gear: [link('club', 2, 'Weapons'), link('javelin', 71, 'Weapons'), link('studded leather armor', 5, 'Armor')],
    offense: {
      offensive_actions: [
        strike('melee', 'club', [10, 5, 0], '1d6+6', 'bludgeoning'),
        strike('melee', 'tongue', [10, 5, 0], ' ', '', [{ name: 'Reach', value: '10 feet' }]),
        strike('ranged', 'javelin', [10, 5, 0], '1d6+4', 'piercing', [{ name: 'Thrown' }, { name: 'Range', value: 'increment 30 feet' }]),
      ],
    },
  },
}, 'base');
const scout = () => tagItems({
  name: 'Boggard Scout',
  stat_block: {
    statistics: { str: 3, dex: 2 },
    defense: { ac: { value: 16 } },
    gear: [link('leather armor', 4, 'Armor'), link('morningstar', 10, 'Weapons'), link('sling', 75, 'Weapons')],
    offense: {
      offensive_actions: [
        strike('melee', 'morningstar', [8, 3, -2], '1d6+3', 'bludgeoning'),
        strike('ranged', 'sling', [7, 2, -3], '1d6+1', 'bludgeoning', [{ name: 'Propulsive' }, { name: 'Range', value: 'increment 50 feet' }]),
      ],
    },
  },
}, 'base');

const weapon = (name, aonid, kind, formula, type, traits = [], range) => ({
  name, aonid, 'game-obj': 'Weapons',
  stat_block: {
    traits: traits.map((t) => ({ name: t, type: 'trait' })),
    offense: { weapon_modes: [{ subtype: kind, damage: [{ formula, damage_type: type }], ...(range ? { range: { range, unit: 'feet' } } : {}) }] },
  },
});
const armor = (name, aonid, bonus, cap) => ({
  name, aonid, 'game-obj': 'Armor',
  stat_block: { defense: { ac_bonus: { bonus_value: bonus }, dex_cap: { bonus_cap: cap } } },
});
// The creature with its armor's gear entry gone, numbers left as printed: a second armor waits while one is worn.
const unarmored = (doc) => ({ ...doc, stat_block: { ...doc.stat_block, gear: doc.stat_block.gear.filter((g) => !g.links.some((l) => l['game-obj'] === 'Armor')) } });
const LONGSWORD = weapon('Longsword', 31, 'melee', '1d8', 'slashing', ['Versatile']);
const DAGGER = weapon('Dagger', 3, 'melee', '1d4', 'piercing', ['Agile', 'Finesse']);
const SHORTBOW = weapon('Shortbow', 77, 'ranged', '1d6', 'piercing', ['Deadly'], 60);
const LEATHER = armor('Leather Armor', 4, 1, 4);
const STUDDED = armor('Studded Leather Armor', 5, 2, 3);
const CHAIN = armor('Chain Mail', 6, 4, 1);

const step = (kind, params) => ({ kind, id: '01EQ', on: true, v: 1, params });
const apply = (doc, s) => {
  const r = applyStep(doc, s);
  assert.equal(r.status, 'applied', r.reason);
  return r.doc;
};
const gearOf = (doc) => doc.stat_block.gear.map((g) => g.name);
const strikes = (doc) => doc.stat_block.offense.offensive_actions.map(({ attack: a }) =>
  [a.weapon, a.bonus.bonuses, a.damage.map((d) => `${d.formula} ${d.damage_type}`.trim()).join(', ')]);
const gearId = (doc, name) => `/stat_block/gear/@${doc.stat_block.gear.find((g) => g.name === name).lab_id}`;

test('equip a melee weapon: a new Strike based on the best printed weapon Strike, and a gear entry', () => {
  const out = apply(warrior(), step('equip', { item: LONGSWORD }));
  assert.deepEqual(strikes(out)[2], ['longsword', [10, 5, 0], '1d8+6 slashing'], 'after the last melee Strike; dice count and flat from the club');
  const s = out.stat_block.offense.offensive_actions[2];
  assert.deepEqual(s.attack.traits.map((t) => t.name), ['Versatile']);
  assert.equal(s.name, 'Melee');
  assert.deepEqual(s.attack.action_type, { name: 'One Action' });
  assert.deepEqual(out.stat_block.gear.at(-1), link('longsword', 31, 'Weapons'));
});

test('a template\'s damage entries on the base Strike carry to the new one, after its rune damage; printed riders do not', () => {
  const elite = warrior();
  const club = elite.stat_block.offense.offensive_actions[0].attack;
  club.bonus.bonuses = [12, 7, 2];
  club.damage.push({ formula: '+2', notes: 'Elite', subtype: 'attack_damage', type: 'stat_block_section' }, { effect: 'Grab' }, { formula: '1d6', damage_type: 'fire' });
  const flaming = { ...LONGSWORD, stat_block: { ...LONGSWORD.stat_block, runes: [{ name: 'Flaming', form: 'property' }] } };
  const sword = apply(elite, step('equip', { item: flaming })).stat_block.offense.offensive_actions.at(-2).attack;
  assert.deepEqual([sword.weapon, sword.bonus.bonuses], ['longsword', [12, 7, 2]]);
  assert.deepEqual(sword.damage.map(({ formula, damage_type, notes }) => [formula, damage_type, notes]),
    [['1d8+6', 'slashing', undefined], ['1d6', 'fire', undefined], ['+2', undefined, 'Elite']]);
  const weak = warrior();
  weak.stat_block.offense.offensive_actions[0].attack.damage.push({ formula: '-2', notes: 'Weak' }, { formula: '+1', notes: 'Vampire' },
    { formula: '−1', notes: 'minus sign' }, { formula: '–1', notes: 'en dash' });
  const formulas = apply(weak, step('equip', { item: LONGSWORD })).stat_block.offense.offensive_actions[2].attack.damage.map((d) => d.formula);
  assert.deepEqual(formulas, ['1d8+6', '-2', '+1', '−1', '–1'], 'Weak, any other template, and a typeset minus');
  // A combination weapon: each mode inherits from the Strike of its own kind.
  const both = warrior();
  both.stat_block.offense.offensive_actions.forEach(({ attack: a }) => a.damage.push({ formula: '+2', notes: 'Elite' }));
  const musket = apply(both, step('equip', { item: AXE_MUSKET })).stat_block.offense.offensive_actions.filter((a) => a.attack.weapon === 'axe musket');
  assert.deepEqual(musket.map((a) => a.attack.damage.map((d) => d.formula)), [['1d8+6', '+2'], ['1d6', '+2']]);
});

test('the reference is the best printed Strike: a gear weapon\'s first, then bonus, dice and flat, whatever the order', () => {
  const doc = warrior();
  const acts = doc.stat_block.offense.offensive_actions;
  acts.unshift(strike('melee', 'claw', [14, 9, 4], '2d6+6', 'slashing'));
  doc.stat_block.gear.push(link('greatclub', 9, 'Weapons'));
  acts.splice(2, 0, strike('melee', 'greatclub', [10, 5, 0], '2d6+6', 'bludgeoning'));
  const pick = (d) => strikes(apply(d, step('equip', { item: LONGSWORD }))).find((s) => s[0] === 'longsword');
  assert.deepEqual(pick(doc), ['longsword', [10, 5, 0], '2d8+6 slashing'], 'the claw is not a gear weapon; the greatclub beats the club on dice');
  const flipped = JSON.parse(JSON.stringify(doc));
  flipped.stat_block.offense.offensive_actions.reverse();
  assert.deepEqual(pick(flipped), ['longsword', [10, 5, 0], '2d8+6 slashing'], 'and the order of the Strikes does not matter');
});

test('a negative Strength stays on the damage, with its sign', () => {
  const doc = scout();
  doc.stat_block.statistics.str = -2;
  doc.stat_block.offense.offensive_actions[0].attack.damage[0].formula = '1d6-2';
  doc.stat_block.offense.offensive_actions[1].attack.damage[0].formula = '1d6-2';
  assert.deepEqual(strikes(apply(doc, step('equip', { item: LONGSWORD }))).find((s) => s[0] === 'longsword')[2], '1d8-2 slashing');
  assert.deepEqual(strikes(apply(doc, step('equip', { item: SHORTBOW }))).at(-1)[2], '1d6 piercing', 'propulsive adds a negative Str in full');
});

test('equip and unequip do not change their inputs', () => {
  const doc = warrior();
  const before = JSON.stringify(doc);
  const item = JSON.parse(JSON.stringify(SHORTBOW));
  apply(doc, step('equip', { item }));
  apply(doc, step('equip', { item: CHAIN, replaces: gearId(doc, 'studded leather armor').split('@')[1], replaced: STUDDED }));
  apply(doc, step('unequip', { target: gearId(doc, 'club'), item: LONGSWORD }));
  apply(doc, step('unequip', { target: gearId(doc, 'studded leather armor'), item: STUDDED }));
  assert.equal(JSON.stringify(doc), before);
  assert.deepEqual(item, SHORTBOW);
});

test('an agile weapon takes the agile multiple attack penalty', () => {
  assert.deepEqual(strikes(apply(warrior(), step('equip', { item: DAGGER })))[2], ['dagger', [10, 6, 2], '1d4+6 piercing']);
});

test('a ranged weapon adds no Strength; it is based on a printed ranged Strike and gets its range', () => {
  const out = apply(warrior(), step('equip', { item: SHORTBOW }));
  assert.deepEqual(strikes(out).at(-1), ['shortbow', [10, 5, 0], '1d6 piercing'], 'the thrown javelin added Str 4; a bow does not');
  assert.deepEqual(out.stat_block.offense.offensive_actions.at(-1).attack.traits.map((t) => [t.name, t.value]),
    [['Deadly', undefined], ['Range', 'increment 60 feet']]);
  const scoutBow = apply(scout(), step('equip', { item: SHORTBOW }));
  assert.deepEqual(strikes(scoutBow).at(-1), ['shortbow', [7, 2, -3], '1d6 piercing'], 'the propulsive sling added half Str (1)');
});

test('unequip a weapon removes its gear entry and its Strikes, and nothing else', () => {
  const doc = warrior();
  const out = apply(doc, step('unequip', { target: gearId(doc, 'club'), item: weapon('Club', 2, 'melee', '1d6', 'bludgeoning') }));
  assert.deepEqual(gearOf(out), ['javelin', 'studded leather armor']);
  assert.deepEqual(strikes(out).map((s) => s[0]), ['tongue', 'javelin']);
});

test('a loadout swap is equip then unequip: the new weapon is based on the printed Strikes, including the old one', () => {
  const doc = warrior();
  const club = gearId(doc, 'club');
  const out = apply(apply(doc, step('equip', { item: LONGSWORD })), step('unequip', { target: club, item: weapon('Club', 2, 'melee', '1d6', 'bludgeoning') }));
  assert.deepEqual(strikes(out), [
    ['tongue', [10, 5, 0], ''],
    ['longsword', [10, 5, 0], '1d8+6 slashing'],
    ['javelin', [10, 5, 0], '1d6+4 piercing'],
  ]);
});

test('armor: unequip takes off its item bonus and gives back the Dex it capped; equip adds its bonus and caps Dex', () => {
  const w = warrior();
  const bare = apply(w, step('unequip', { target: gearId(w, 'studded leather armor'), item: STUDDED }));
  assert.equal(bare.stat_block.defense.ac.value, 15);
  assert.deepEqual(gearOf(bare), ['club', 'javelin']);
  assert.equal(apply(bare, step('equip', { item: CHAIN })).stat_block.defense.ac.value, 19);

  const s = scout();
  const chain = apply(unarmored(s), step('equip', { item: CHAIN }));
  assert.equal(chain.stat_block.defense.ac.value, 19, 'printed 16 + chain mail 4 - 1 Dex over its cap');
  assert.equal(apply(unarmored(s), step('equip', { item: armor('Padded Armor', 1, 1) })).stat_block.defense.ac.value, 17, 'no cap, no Dex lost');
  assert.equal(apply(s, step('unequip', { target: gearId(s, 'leather armor'), item: LEATHER })).stat_block.defense.ac.value, 15,
    'leather armor gave 1; its cap of 4 hid none of Dex 2');
});

test('a later bonus on AC still adds on top of the armor', () => {
  const w = warrior();
  const out = apply(apply(unarmored(w), step('equip', { item: CHAIN })), { ...step('bonus', { target: '/stat_block/defense/ac/value', amount: 1, on: 'value' }), id: '01B' });
  assert.equal(out.stat_block.defense.ac.value, 22);
});

test('equip and unequip that cannot apply fail or wait with a reason', () => {
  const w = warrior();
  const cases = [
    [step('equip', {}), 'failed', /equip needs the item's catalog entry/],
    [step('equip', { item: { name: 'Rope', stat_block: {} } }), 'failed', /Rope is not a weapon, armor or a shield/],
    [step('equip', { item: LONGSWORD }), 'failed', /no printed melee Strike to base Longsword on/, { ...w, stat_block: { ...w.stat_block, offense: { offensive_actions: [] } } }],
    [step('unequip', { target: '/stat_block/gear/@base.rope.0', item: LONGSWORD }), 'waiting', /Rope: no longer on the creature/],
    [step('unequip', { target: '/stat_block/defense/ac', item: STUDDED }), 'failed', /unequip targets a gear entry/],
    [step('unequip', { target: gearId(w, 'club') }), 'failed', /unequip needs the item's catalog entry/],
    [step('equip', { item: { name: 'Buckler', stat_block: { defense: { hardness: 3 } } } }), 'failed', /Buckler is not a weapon, armor or a shield/],
    [step('equip', { item: weapon('Net', 9, 'melee', '—', '') }), 'failed', /Net has no damage dice/],
    [step('equip', { item: CHAIN }), 'failed', /the creature has no AC to change/, { ...w, stat_block: { ...unarmored(w).stat_block, defense: {} } }],
    [step('equip', { item: CHAIN }), 'waiting', /the creature already has studded leather armor; take it off first, or swap it with replaces/],
    [step('equip', { item: CHAIN }), 'failed', /the creature has no stat block/, { name: 'Nothing' }],
  ];
  for (const [s, status, re, doc = w] of cases) {
    const r = applyStep(doc, s);
    assert.equal(r.status, status, `${JSON.stringify(s.params)}: ${r.reason}`);
    assert.match(r.reason, re);
  }
});

const axiomite = () => tagItems({
  name: 'Axiomite',
  stat_block: {
    statistics: { str: 5, dex: 2 },
    defense: { ac: { value: 26 }, saves: { fort: { value: 13 }, ref: { value: 16 }, will: { value: 18 } } },
    gear: [link('+1 striking warhammer', 64, 'Weapons'), link('+2 resilient breastplate', 8, 'Armor')],
    offense: {
      offensive_actions: [
        strike('melee', 'holy warhammer', [20, 15, 10], '2d8+11', 'bludgeoning'),
        strike('melee', 'fist', [22, 17, 12], '2d8+5', 'bludgeoning'),
      ],
    },
  },
}, 'base');
const runed = (base, { potency = 0, dice, resilient = 0 }) => {
  const item = JSON.parse(JSON.stringify(base));
  const sb = item.stat_block;
  if (sb.offense) {
    for (const m of sb.offense.weapon_modes) {
      if (potency) m.modifiers = [{ bonus_type: 'item', bonus_value: potency, subtype: 'attack', type: 'bonus' }];
      if (dice) for (const d of m.damage) d.dice_count = dice;
    }
  } else {
    sb.defense.modifiers = [
      ...(potency ? [{ bonus_type: 'item', bonus_value: potency, subtype: 'ac', type: 'bonus' }] : []),
      ...(resilient ? [{ bonus_type: 'item', bonus_value: resilient, subtype: 'save', type: 'bonus' }] : []),
    ];
  }
  return item;
};
const BREASTPLATE = armor('Breastplate', 8, 4, 1);
const saves = (doc) => ['fort', 'ref', 'will'].map((k) => doc.stat_block.defense.saves[k].value);

test('a printed runed weapon is a gear weapon: unequip removes its Strike, and equip bases on it over a natural attack', () => {
  const doc = axiomite();
  doc.stat_block.gear[0].links.unshift({ alt: 'striking', aonid: 2829, 'game-obj': 'Equipment', name: 'striking', type: 'link' });
  const off = apply(doc, step('unequip', { target: gearId(doc, '+1 striking warhammer'), item: weapon('Warhammer', 64, 'melee', '1d8', 'bludgeoning') }));
  assert.deepEqual(strikes(off).map((s) => s[0]), ['fist']);
  for (const [gear, weapon] of [['+1 daggers', 'dagger'], ['+1 composite shortbow', 'shortbow'], ['+1 striking longbow with 50 arrows', 'longbow']]) {
    const raw = scout();
    raw.stat_block.gear.push(link(gear, 1, 'Weapons'));
    raw.stat_block.offense.offensive_actions.push(strike('melee', weapon, [8, 3, -2], '1d4+3', 'piercing'));
    const d = tagItems(raw, 't');
    const left = apply(d, step('unequip', { target: gearId(d, gear), item: DAGGER }));
    assert.deepEqual(strikes(left).map((s) => s[0]), ['morningstar', 'sling'], `${gear} wields ${weapon}`);
  }
  const on = apply(doc, step('equip', { item: LONGSWORD }));
  assert.deepEqual(strikes(on).find((s) => s[0] === 'longsword'), ['longsword', [19, 14, 9], '1d8+11 slashing'],
    'the warhammer, not the higher fist; its +1 and its striking die come off');
});

test('a composed weapon brings its potency and striking', () => {
  const sword = runed(LONGSWORD, { potency: 2, dice: 3 });
  sword.stat_block.offense.weapon_modes[0].damage[0].formula = '1d8';
  const out = apply(axiomite(), step('equip', { item: sword }));
  assert.deepEqual(strikes(out).find((s) => s[0] === 'longsword'), ['longsword', [21, 16, 11], '3d8+11 slashing'], 'dice_count wins over a stale formula');
  assert.equal(out.stat_block.gear.at(-1).name, '+2 greater striking longsword');
  const plain = apply(warrior(), step('equip', { item: runed(DAGGER, { potency: 1, dice: 2 }) }));
  assert.deepEqual(strikes(plain).find((s) => s[0] === 'dagger'), ['dagger', [11, 7, 3], '2d4+6 piercing'], 'a reference with no runes adds them on top');
  assert.equal(plain.stat_block.gear.at(-1).name, '+1 striking dagger');
});

test('armor runes: potency on AC and resilient on every save, taken off a printed name and added from a composed item', () => {
  const doc = axiomite();
  const bare = apply(doc, step('unequip', { target: gearId(doc, '+2 resilient breastplate'), item: BREASTPLATE }));
  assert.equal(bare.stat_block.defense.ac.value, 21, 'printed 26 - breastplate 4 - potency 2 + 1 Dex its cap hid');
  assert.deepEqual(saves(bare), [12, 15, 17], 'resilient +1 off each save');
  const back = apply(bare, step('equip', { item: runed(CHAIN, { potency: 1, resilient: 2 }) }));
  assert.equal(back.stat_block.defense.ac.value, 25, '21 + chain mail 4 + potency 1 - 1 Dex over its cap');
  assert.deepEqual(saves(back), [14, 17, 19]);
  assert.equal(back.stat_block.gear.at(-1).name, '+1 greater resilient chain mail');
});

// Print puts property runes before resilient and striking too (ipu6q): Ivarsa, Phomandala and Rage Rider, trimmed.
test('resilient and striking are read after a property rune in a printed name', () => {
  const HIDE = armor('Hide', 7, 3, 2);
  const wearing = (dex, ac, [fort, ref, will], gear, actions = []) => tagItems({ name: 'Worn', stat_block: { statistics: { str: 5, dex },
    defense: { ac: { value: ac }, saves: { fort: { value: fort }, ref: { value: ref }, will: { value: will } } }, gear, offense: { offensive_actions: actions } } }, 'base');
  const ivarsa = wearing(2, 33, [24, 22, 19], [link('+2 fire resistant resilient hide', 7, 'Armor')]);
  const hide = gearId(ivarsa, '+2 fire resistant resilient hide');
  const bare = apply(ivarsa, step('unequip', { target: hide, item: HIDE }));
  assert.deepEqual([bare.stat_block.defense.ac.value, saves(bare)], [28, [23, 21, 18]]);
  // The same armor with another rune moves nothing; a greater resilient moves the saves by the difference.
  const swap = (resilient) => applyStep(ivarsa, step('equip', { item: runed(HIDE, { potency: 2, resilient }), replaces: hide.split('@')[1], replaced: HIDE }));
  for (const [resilient, want] of [[1, [24, 22, 19]], [2, [25, 23, 20]]]) {
    const r = swap(resilient);
    assert.equal(r.status, 'applied', r.reason);
    assert.deepEqual([r.doc.stat_block.defense.ac.value, saves(r.doc)], [33, want]);
  }
  const phomandala = wearing(8, 45, [33, 35, 32], [link('+2 glamered fortification greater resilient leather armor', 4, 'Armor')]);
  assert.deepEqual(saves(apply(phomandala, step('unequip', { target: '/stat_block/gear/@' + phomandala.stat_block.gear[0].lab_id, item: LEATHER }))), [31, 33, 30]);
  const rider = wearing(3, 29, [20, 17, 19], [link('+1 returning striking spear', 365, 'Weapons')], [strike('melee', 'spear', [22, 17, 12], '2d6+11', 'piercing')]);
  assert.deepEqual(strikes(apply(rider, step('equip', { item: LONGSWORD }))).find((x) => x[0] === 'longsword'), ['longsword', [21, 16, 11], '1d8+11 slashing'], 'its +1 and its striking die come off');
});

test('major runes, die_size over a stale formula, and the dice count never below one', () => {
  const doc = axiomite();
  doc.stat_block.gear[0] = { ...link('+3 major striking warhammer', 64, 'Weapons'), lab_id: 'base.w.0' };
  doc.stat_block.gear[1] = { ...link('+2 major resilient breastplate', 8, 'Armor'), lab_id: 'base.b.0' };
  doc.stat_block.offense.offensive_actions[0].attack.damage[0].formula = '4d8+11';
  assert.deepEqual(strikes(apply(doc, step('equip', { item: LONGSWORD }))).find((s) => s[0] === 'longsword'), ['longsword', [17, 12, 7], '1d8+11 slashing']);
  assert.deepEqual(saves(apply(doc, step('unequip', { target: '/stat_block/gear/@base.b.0', item: BREASTPLATE }))), [10, 13, 15]);
  const plate = apply(unarmored(axiomite()), step('equip', { item: runed(CHAIN, { resilient: 3 }) }));
  assert.equal(plate.stat_block.gear.at(-1).name, 'major resilient chain mail');
  const sword = runed(LONGSWORD, { dice: 4 });
  sword.stat_block.offense.weapon_modes[0].damage[0].die_size = 10;
  const big = apply(axiomite(), step('equip', { item: sword }));
  assert.deepEqual(strikes(big).find((s) => s[0] === 'longsword'), ['longsword', [19, 14, 9], '4d10+11 slashing'], 'die_size 10 wins over the formula');
  assert.equal(big.stat_block.gear.at(-1).name, 'major striking longsword');
  const odd = scout();
  odd.stat_block.gear[1].name = '+1 greater striking morningstar';
  assert.deepEqual(strikes(apply(odd, step('equip', { item: LONGSWORD }))).find((s) => s[0] === 'longsword')[2], '1d8+3 slashing',
    'a printed 1d6 under a greater striking name still gives one die');
});

test('only weapon gear counts, the most-runed match wins whatever the order, and odd names match nothing', () => {
  const doc = scout();
  doc.stat_block.gear.push(link('hunting horn', 1, 'Equipment'));
  doc.stat_block.offense.offensive_actions.unshift(strike('melee', 'horns', [12, 7, 2], '1d10+3', 'piercing'));
  assert.deepEqual(strikes(apply(doc, step('equip', { item: LONGSWORD }))).find((s) => s[0] === 'longsword')[1], [8, 3, -2],
    'the horns Strike is not the hunting horn, so the morningstar is the reference');
  const pick = (names) => {
    const d = scout();
    d.stat_block.gear = names.map((n) => link(n, 3, 'Weapons'));
    d.stat_block.offense.offensive_actions = [strike('melee', ' Dagger ', [10, 5, 0], '1d4+3', 'piercing')];
    return strikes(apply(d, step('equip', { item: LONGSWORD }))).find((s) => s[0] === 'longsword')[1];
  };
  assert.deepEqual(pick(['+1 dagger', 'dagger']), [9, 4, -1]);
  assert.deepEqual(pick(['dagger', '+1 dagger']), [9, 4, -1]);
  const dice = (names) => {
    const d = scout();
    d.stat_block.gear = names.map((n) => link(n, 3, 'Weapons'));
    d.stat_block.offense.offensive_actions = [strike('melee', 'dagger', [10, 5, 0], '2d4+3', 'piercing')];
    return strikes(apply(d, step('equip', { item: LONGSWORD }))).find((s) => s[0] === 'longsword')[2];
  };
  assert.equal(dice(['+1 dagger', '+1 striking dagger']), '1d8+3 slashing', 'equal potency: the striking one is the gear, so its die comes off');
  assert.equal(dice(['+1 striking dagger', '+1 dagger']), '1d8+3 slashing');
  const twin = scout();
  const one = strike('melee', 'morningstar', [8, 3, -2], '1d6+3', 'bludgeoning');
  const two = { ...strike('melee', 'morningstar', [8, 3, -2], '1d6+3', 'bludgeoning') };
  two.attack.action_type = { name: 'Two Actions' };
  const twinPick = (acts) => {
    twin.stat_block.offense.offensive_actions = acts;
    return apply(twin, step('equip', { item: LONGSWORD })).stat_block.offense.offensive_actions.find((a) => a.attack.weapon === 'longsword').attack.action_type;
  };
  assert.deepEqual(twinPick([one, two]), twinPick([two, one]), 'identical Strikes but for their actions: the order still does not decide');
  const blank = scout();
  blank.stat_block.gear = [link('', 1, 'Weapons')];
  blank.stat_block.offense.offensive_actions = [strike('melee', '', [6, 1, -4], '1d4+3', 'piercing'), strike('melee', 'dagger', [10, 5, 0], '1d4+3', 'piercing')];
  assert.deepEqual(strikes(apply(blank, step('equip', { item: LONGSWORD }))).find((s) => s[0] === 'longsword')[1], [10, 5, 0], 'an empty name wields nothing');
  const odd = runed(CHAIN, { potency: 1 });
  odd.stat_block.offense = { weapon_modes: [] };
  assert.equal(apply(unarmored(scout()), step('equip', { item: odd })).stat_block.defense.ac.value, 20, 'armor with an empty weapon_modes is still armor');
  const noSaves = unarmored(scout());
  assert.equal(apply(noSaves, step('equip', { item: runed(CHAIN, { resilient: 1 }) })).stat_block.defense.ac.value, 19, 'resilient with no saves to raise');
  const sword = runed(LONGSWORD, {});
  sword.stat_block.offense.weapon_modes[0].modifiers = [{ bonus_type: 'status', bonus_value: 3, subtype: 'attack' }, { bonus_type: 'item', bonus_value: 'x', subtype: 'attack' }];
  assert.deepEqual(strikes(apply(scout(), step('equip', { item: sword }))).find((s) => s[0] === 'longsword')[1], [8, 3, -2], 'only a numeric item bonus is potency');
});

const PLATE = {
  name: 'Full Plate', aonid: 9, 'game-obj': 'Armor',
  stat_block: {
    defense: { ac_bonus: { bonus_value: 6 }, dex_cap: { bonus_cap: 0 }, check_penalty: { bonus_value: -3 }, speed_penalty: { bonus_value: -10 } },
    statistics: { strength_requirement: { remastered_value: 4 } },
  },
};
const moving = (doc) => {
  doc.stat_block.statistics.skills = [{ name: 'Athletics', value: 8 }, { name: 'Stealth', value: 6 }, { name: 'Diplomacy', value: 3 }];
  doc.stat_block.offense.speed = { movement: [{ movement_type: 'walk', name: '25 feet', subtype: 'speed', value: 25 }, { movement_type: 'swim', name: 'swim 20 feet', subtype: 'speed', value: 20 }] };
  return tagItems(unarmored(doc), 'base');
};
const skills = (doc) => doc.stat_block.statistics.skills.map((s) => s.value);
const speeds = (doc) => doc.stat_block.offense.speed.movement.map((m) => [m.value, m.name]);

test('armor check and Speed penalties: on Str and Dex skills and every Speed; meeting its Strength drops the check and 5 feet', () => {
  const weak = apply(moving(scout()), step('equip', { item: PLATE })); // Str 3 under 4
  assert.deepEqual(skills(weak), [5, 3, 3], 'Athletics and Stealth take -3; Diplomacy does not');
  assert.deepEqual(speeds(weak), [[15, '15 feet'], [10, 'swim 10 feet']], 'every Speed takes -10, and its name follows');
  const strong = apply(moving(warrior()), step('equip', { item: PLATE })); // Str 4
  assert.deepEqual(skills(strong), [8, 6, 3]);
  assert.deepEqual(speeds(strong), [[20, '20 feet'], [15, 'swim 15 feet']]);
  const worn = tagItems(weak, '01EQ');
  const off = apply(worn, step('unequip', { target: gearId(worn, 'full plate'), item: PLATE }));
  assert.deepEqual([skills(off), speeds(off)], [[8, 6, 3], [[25, '25 feet'], [20, 'swim 20 feet']]], 'unequip gives them back');
  const slow = moving(scout());
  slow.stat_block.offense.speed.movement.forEach((m, i) => { m.value = [10, 3][i]; m.name = ['10 feet', 'swim 3 feet'][i]; });
  assert.deepEqual(speeds(apply(slow, step('equip', { item: PLATE }))), [[5, '5 feet'], [3, 'swim 3 feet']], 'a penalty stops at 5 feet, and never raises a slower Speed');
  const none = { ...PLATE, stat_block: { ...PLATE.stat_block, defense: { ...PLATE.stat_block.defense, speed_penalty: { bonus_value: 0 } } } };
  assert.deepEqual(speeds(apply(moving(warrior()), step('equip', { item: none }))), [[25, '25 feet'], [20, 'swim 20 feet']], 'no penalty and Strength met: still no bonus');
  const blank = moving(scout());
  blank.stat_block.statistics.skills[1] = { name: 'Stealth', lab_id: 'base.stealth.0' };
  assert.deepEqual(apply(blank, step('equip', { item: PLATE })).stat_block.statistics.skills[1], { name: 'Stealth', lab_id: 'base.stealth.0' }, 'a skill with no value is left');
  const light = { ...PLATE, stat_block: { ...PLATE.stat_block, defense: { ...PLATE.stat_block.defense, speed_penalty: { bonus_value: -5 } } } };
  assert.deepEqual(speeds(apply(moving(warrior()), step('equip', { item: light }))), [[25, '25 feet'], [20, 'swim 20 feet']], 'never a Speed bonus');
});

test('finesse: a new Strike attacks with Dex when Dex is higher, damage keeps Strength; ranged is Dex either way', () => {
  const nimble = scout();
  nimble.stat_block.statistics.dex = 5; // morningstar 8 with Str 3
  assert.deepEqual(strikes(apply(nimble, step('equip', { item: DAGGER })))[1], ['dagger', [10, 6, 2], '1d4+3 piercing'], '8 - Str 3 + Dex 5');
  assert.deepEqual(strikes(apply(scout(), step('equip', { item: DAGGER })))[1], ['dagger', [8, 4, 0], '1d4+3 piercing'], 'Dex 2 under Str 3: Str');
  const fenced = apply(nimble, step('equip', { item: DAGGER }));
  fenced.stat_block.offense.offensive_actions = fenced.stat_block.offense.offensive_actions.filter(({ attack: a }) => a.weapon !== 'morningstar');
  assert.deepEqual(strikes(apply(fenced, step('equip', { item: LONGSWORD })))[1], ['longsword', [8, 3, -2], '1d8+3 slashing'],
    'based on a finesse Strike: its Dex comes off and Str goes on');
  assert.deepEqual(strikes(apply(nimble, step('equip', { item: SHORTBOW })))[2], ['shortbow', [7, 2, -3], '1d6 piercing'], 'ranged on ranged: Dex both ways');
  const slinger = { ...SHORTBOW, stat_block: { ...SHORTBOW.stat_block, traits: [...SHORTBOW.stat_block.traits, { name: 'Finesse', type: 'trait' }] } };
  assert.deepEqual(strikes(apply(nimble, step('equip', { item: slinger })))[2][1], [7, 2, -3], 'a ranged weapon is Dex already: finesse moves nothing');
});

test('a missing Str or Dex counts as 0', () => {
  const blank = moving(scout());
  delete blank.stat_block.statistics.str;
  delete blank.stat_block.statistics.dex;
  const plated = apply(blank, step('equip', { item: PLATE }));
  assert.equal(plated.stat_block.defense.ac.value, 22, 'Dex 0 under a cap of 0: all 6 of plate');
  assert.deepEqual(skills(plated), [5, 3, 3], 'Str 0 under 4: the check penalty applies');
  const weak = scout();
  weak.stat_block.statistics.str = -1;
  delete weak.stat_block.statistics.dex;
  assert.deepEqual(strikes(apply(weak, step('equip', { item: DAGGER })))[1][1], [9, 5, 1], 'finesse: Dex 0 beats Str -1');
});

const ids = (doc) => doc.stat_block.offense.offensive_actions.map((a) => a.lab_id);
const reason = (doc, s) => { const r = applyStep(doc, s); return [r.status, r.reason]; };

test('equip with replaces: the new Strike is based on the named Strike, takes its place, and its gear goes', () => {
  const w = warrior();
  assert.deepEqual(ids(w), ['base.melee.0', 'base.melee.1', 'base.ranged.0']);
  const out = apply(w, step('equip', { item: LONGSWORD, replaces: 'base.melee.0' }));
  assert.deepEqual(strikes(out).map((s) => s[0]), ['longsword', 'tongue', 'javelin'], 'in the club\'s place');
  assert.deepEqual(strikes(out)[0], ['longsword', [10, 5, 0], '1d8+6 slashing']);
  assert.deepEqual(gearOf(out), ['longsword', 'javelin', 'studded leather armor'], 'the club leaves the gear; the longsword takes its line (h1hn.64)');

  const clawed = warrior();
  clawed.stat_block.offense.offensive_actions.splice(1, 0, { ...strike('melee', 'claw', [12, 7, 2], '1d8+6', 'slashing'), lab_id: 'base.claw.0' });
  const swapped = apply(clawed, step('equip', { item: DAGGER, replaces: 'base.claw.0' }));
  assert.deepEqual(strikes(swapped)[1], ['dagger', [12, 8, 4], '1d4+6 piercing'], 'based on the claw, not the club the creature would pick');
  assert.deepEqual(gearOf(swapped), ['club', 'javelin', 'studded leather armor', 'dagger'], 'a natural attack has no gear to drop');

  const both = warrior();
  both.stat_block.gear.push({ ...link('dagger', 3, 'Weapons'), lab_id: 'base.dagger.0' });
  both.stat_block.offense.offensive_actions.push(
    { ...strike('melee', 'dagger', [10, 6, 2], '1d4+6', 'piercing', [{ name: 'Agile' }]), lab_id: 'base.d.0' },
    { ...strike('ranged', 'dagger', [10, 6, 2], '1d4+6', 'piercing', [{ name: 'Thrown' }]), lab_id: 'base.d.1' });
  assert.ok(gearOf(apply(both, step('equip', { item: LONGSWORD, replaces: 'base.d.0' }))).includes('dagger'), 'gear stays while another Strike wields it');

  const pair = warrior();
  pair.stat_block.gear = [{ ...link('longsword', 31, 'Weapons'), lab_id: 'base.l.0' }, { ...link('silver longsword', 31, 'Weapons'), lab_id: 'base.l.1' }];
  pair.stat_block.offense.offensive_actions = [
    { ...strike('melee', 'longsword', [10, 5, 0], '1d8+6', 'slashing'), lab_id: 'base.s.0' },
    { ...strike('melee', 'silver longsword', [10, 5, 0], '1d8+6', 'slashing'), lab_id: 'base.s.1' }];
  assert.deepEqual(gearOf(apply(pair, step('equip', { item: DAGGER, replaces: 'base.s.0' }))), ['dagger', 'silver longsword'], 'the exact name goes, not the longer one');
  assert.deepEqual(gearOf(apply(pair, step('equip', { item: LONGSWORD, replaces: 'base.s.0' }))), ['longsword', 'silver longsword'], 'the same weapon again: no duplicate');
  pair.stat_block.gear[0] = { ...link('+1 striking longsword', 31, 'Weapons'), lab_id: 'base.l.0' };
  assert.deepEqual(gearOf(apply(pair, step('equip', { item: DAGGER, replaces: 'base.s.0' }))), ['dagger', 'silver longsword'], 'a runed entry goes by its base');
  const only = warrior();
  only.stat_block.gear = [{ ...link('silver longsword', 31, 'Weapons'), lab_id: 'base.l.1' }];
  only.stat_block.offense.offensive_actions = [{ ...strike('melee', 'longsword', [10, 5, 0], '1d8+6', 'slashing'), lab_id: 'base.s.0' }];
  assert.deepEqual(gearOf(apply(only, step('equip', { item: DAGGER, replaces: 'base.s.0' }))), ['dagger'], 'no exact name: the entry the Strike wields goes');
  const plural = warrior();
  plural.stat_block.gear = [{ ...link('parrying dagger', 3, 'Weapons'), lab_id: 'base.g.0' }, { ...link('daggers', 3, 'Weapons'), lab_id: 'base.g.1' }];
  plural.stat_block.offense.offensive_actions = [{ ...strike('melee', 'dagger', [10, 6, 2], '1d4+6', 'piercing'), lab_id: 'base.s.0' }];
  assert.deepEqual(gearOf(apply(plural, step('equip', { item: LONGSWORD, replaces: 'base.s.0' }))), ['parrying dagger', 'longsword'], 'daggers is the exact name');
  const charm = only;
  charm.stat_block.gear = [{ ...link('longsword', 900, 'Equipment'), lab_id: 'base.c.0' }, { ...link('longsword', 31, 'Weapons'), lab_id: 'base.l.0' }];
  const kept = apply(charm, step('equip', { item: DAGGER, replaces: 'base.s.0' })).stat_block.gear;
  assert.deepEqual(kept.map((g) => g.links[0]['game-obj']), ['Equipment', 'Weapons'], 'gear that is not a weapon stays; the weapon goes');
  const caster = warrior();
  caster.stat_block.gear = [{ name: 'club', subtype: 'item', lab_id: 'base.c.1' }, ...caster.stat_block.gear.slice(1)];
  caster.stat_block.offense.offensive_actions.push({ name: 'Innate Spells', spells: { saving_throw: { dc: 17 } }, lab_id: 'base.sp.0' });
  assert.deepEqual(gearOf(apply(caster, step('equip', { item: LONGSWORD, replaces: 'base.melee.0' }))), ['longsword', 'javelin', 'studded leather armor'],
    'a spell entry among the actions is no Strike, and gear with no links counts as a weapon');
  const bare = warrior();
  delete bare.stat_block.gear;
  assert.deepEqual(gearOf(apply(bare, step('equip', { item: LONGSWORD, replaces: 'base.melee.0' }))), ['longsword'], 'a creature with no gear');
});

test('equip with replaces that cannot apply', () => {
  const w = warrior();
  assert.deepEqual(reason(w, step('equip', { item: LONGSWORD, replaces: 'base.bite.0' })), ['waiting', 'Bite: no longer on the creature']);
  assert.deepEqual(reason(w, step('equip', { item: LONGSWORD, replaces: 'base.melee.1' })), ['failed', 'tongue is not a melee Strike with a bonus and damage dice to base Longsword on'], 'the tongue has no dice');
  assert.deepEqual(reason(w, step('equip', { item: LONGSWORD, replaces: 'base.ranged.0' }))[0], 'failed', 'a melee weapon cannot replace a ranged Strike');
  for (const [s, why] of [
    [step('equip', { item: LONGSWORD, replaces: '' }), 'empty'],
    [step('equip', { item: LONGSWORD, replaces: 3 }), 'not a string'],
    [step('unequip', { target: gearId(w, 'club'), item: LONGSWORD, replaces: 'base.melee.0' }), 'unequip'],
  ]) assert.deepEqual(reason(w, s), ['failed', 'replaces names the lab id of what an equip takes the place of'], why);
});

const STEEL = {
  name: 'Steel Shield', aonid: 3, 'game-obj': 'Shields',
  stat_block: { subtype: 'shield', defense: { ac_bonus: { bonus_type: 'shield', bonus_value: 2 }, hitpoints: { hardness: 5, hp: 20, break_threshold: 10 } } },
};
const ac = (doc) => doc.stat_block.defense.ac;

test('a shield: AC only while raised, as an AC note; its Hardness, HP and BT on its gear entry; unequip takes them off', () => {
  const out = apply(warrior(), step('equip', { item: STEEL }));
  assert.deepEqual(ac(out), { value: 17, modifiers: [{ name: '19 with shield raised', subtype: 'modifier', type: 'stat_block_section' }] });
  assert.deepEqual(out.stat_block.gear.at(-1).modifiers.map((m) => m.name), ['Hardness 5', 'HP 20', 'BT 10']);
  const held = tagItems(out, '01EQ');
  assert.deepEqual(ac(apply(held, step('unequip', { target: gearId(held, 'steel shield'), item: STEEL }))), { value: 17 });

  const TOWER = { ...STEEL, name: 'Tower Shield', stat_block: { ...STEEL.stat_block, defense: { ac_bonus: { bonus_type: 'shield', bonus_value: 4 } } } };
  assert.match(applyStep(held, step('equip', { item: TOWER })).reason, /already has steel shield/, 'a second shield waits');
  const tower = apply(held, { ...step('equip', { item: TOWER, replaces: gearId(held, 'steel shield').split('@')[1], replaced: STEEL }), id: '01T' });
  assert.deepEqual(ac(tower).modifiers.map((m) => m.name), ['21 with shield raised'], 'one note: the new shield\'s');
  assert.equal(tower.stat_block.gear.at(-1).modifiers, undefined, 'a shield with no stats gets none');
  const two = tagItems({ ...held, stat_block: { ...held.stat_block, gear: [...held.stat_block.gear, link('wooden shield', 4, 'Shields')] } }, 'base');
  assert.deepEqual(ac(apply(two, step('unequip', { target: gearId(two, 'steel shield'), item: STEEL }))).modifiers.map((m) => m.name), ['19 with shield raised'],
    'a printed second shield is still held: the note stays');
});

test('the raised-shield note follows AC: a bonus, armor and a level move', () => {
  const printed = warrior();
  printed.stat_block.defense.ac.modifiers = [{ name: 'vs. ranged', subtype: 'modifier' }, { name: '19 with shield raised', subtype: 'modifier' }];
  const names = (d) => ac(d).modifiers.map((m) => m.name);
  assert.deepEqual(names(apply(printed, step('bonus', { target: '/stat_block/defense/ac/value', amount: 2, on: 'value' }))), ['vs. ranged', '21 with shield raised']);
  assert.deepEqual(names(apply(unarmored(printed), step('equip', { item: CHAIN }))), ['vs. ranged', '23 with shield raised'], 'chain mail adds 4 to AC, and to the note');
  printed.stat_block.creature_type.level = 2;
  const moved = apply(printed, step('level', { by: 1, mode: 'move' }));
  assert.deepEqual(names(moved)[1], `${ac(moved).value + 2} with shield raised`);
  assert.notEqual(ac(moved).value, 17, 'the level move did move AC');
  const noAc = warrior();
  delete noAc.stat_block.defense.ac;
  assert.match(applyStep(noAc, step('equip', { item: STEEL })).reason, /no AC/);
});

test('shields: either marker classes one; unequip keeps other AC notes and needs none; a set AC moves the note; no bonus fails', () => {
  const names = (d) => ac(d).modifiers?.map((m) => m.name);
  const byType = { ...STEEL, stat_block: { defense: STEEL.stat_block.defense } };
  const bySubtype = { ...STEEL, stat_block: { ...STEEL.stat_block, defense: { ...STEEL.stat_block.defense, ac_bonus: { bonus_value: 2 } } } };
  for (const item of [byType, bySubtype]) assert.deepEqual(ac(apply(warrior(), step('equip', { item }))).value, 17, 'a shield, not armor');

  const printed = warrior();
  printed.stat_block.gear.push({ ...link('steel shield', 3, 'Shields'), lab_id: 'base.sh.0' });
  assert.deepEqual(ac(apply(printed, step('unequip', { target: '/stat_block/gear/@base.sh.0', item: STEEL }))), { value: 17 }, 'no note to drop');
  printed.stat_block.defense.ac.modifiers = [{ name: 'vs. ranged' }, { name: '19 with shield raised' }];
  const off = apply(printed, step('unequip', { target: '/stat_block/gear/@base.sh.0', item: STEEL }));
  assert.deepEqual(names(off), ['vs. ranged'], 'only the shield note goes');
  assert.deepEqual(names(apply(printed, step('set', { target: '/stat_block/defense/ac/value', value: 20 }))), ['vs. ranged', '22 with shield raised']);
  assert.deepEqual(names(apply(printed, step('set', { target: '/stat_block/defense/ac/value', value: 15 }))), ['vs. ranged', '17 with shield raised'], 'down as well as up');
  printed.stat_block.defense.ac.modifiers.push({ subtype: 'modifier' });
  assert.deepEqual(ac(apply(printed, step('set', { target: '/stat_block/defense/ac/value', value: 20 }))).modifiers.at(-1), { subtype: 'modifier' }, 'a nameless note is left alone');
  const noted = warrior();
  noted.stat_block.defense.ac.modifiers = [{ name: 'vs. ranged' }];
  assert.deepEqual(names(apply(noted, step('equip', { item: STEEL }))), ['vs. ranged', '19 with shield raised'], 'equip keeps other AC notes');

  const flat = { ...STEEL, stat_block: { ...STEEL.stat_block, defense: { ac_bonus: { bonus_type: 'shield' } } } };
  assert.deepEqual([applyStep(warrior(), step('equip', { item: flat })).status, applyStep(warrior(), step('equip', { item: flat })).reason], ['failed', 'Steel Shield has no shield bonus']);
});

test('a shield brings Shield Block, once; the last shield off takes it away', () => {
  const blocks = (d) => (d.stat_block.defense.reactive_abilities ?? []).filter((a) => a.name === 'Shield Block').length;
  const one = tagItems(apply(warrior(), step('equip', { item: STEEL })), '01EQ');
  const reaction = one.stat_block.defense.reactive_abilities[0];
  assert.deepEqual([reaction.name, reaction.ability_type, reaction.action_type.name, reaction.links[0].aonid], ['Shield Block', 'reactive', 'Reaction', 32]);
  assert.equal(blocks(apply(one, { ...step('equip', { item: STEEL, replaces: gearId(one, 'steel shield').split('@')[1], replaced: STEEL }), id: '01B' })), 1, 'a new shield adds no second Shield Block');

  const printed = warrior();
  printed.stat_block.defense.reactive_abilities = [{ name: 'Attack of Opportunity' }, { name: 'Shield Block', lab_id: 'base.sb.0' }];
  assert.deepEqual(apply(printed, step('equip', { item: STEEL })).stat_block.defense.reactive_abilities.map((a) => a.name), ['Attack of Opportunity', 'Shield Block'], 'a printed one is kept, not doubled');
  printed.stat_block.gear.push({ ...link('steel shield', 3, 'Shields'), lab_id: 'base.sh.0' }, { ...link('wooden shield', 4, 'Shields'), lab_id: 'base.sh.1' });
  const unequip = (d, id) => apply(d, step('unequip', { target: `/stat_block/gear/@${id}`, item: STEEL }));
  const left = unequip(printed, 'base.sh.0');
  assert.equal(blocks(left), 1, 'another shield is still held');
  assert.deepEqual(unequip(left, 'base.sh.1').stat_block.defense.reactive_abilities.map((a) => a.name), ['Attack of Opportunity']);
  assert.equal(unequip(tagItems(one, '01EQ'), one.stat_block.gear.at(-1).lab_id).stat_block.defense.reactive_abilities, undefined, 'none left: the list goes');
  apply(warrior(), step('equip', { item: STEEL })).stat_block.defense.reactive_abilities[0].universal_monster_ability.trigger = 'changed';
  assert.notEqual(apply(warrior(), step('equip', { item: STEEL })).stat_block.defense.reactive_abilities[0].universal_monster_ability.trigger, 'changed', 'each creature gets its own copy');
  const bare = warrior();
  delete bare.stat_block.defense;
  bare.stat_block.gear.push({ ...link('steel shield', 3, 'Shields'), lab_id: 'base.sh.0' });
  assert.equal(unequip(bare, 'base.sh.0').stat_block.defense, undefined, 'a creature with no defense block');
});

test('a legacy creature takes legacy rune damage: holy good, unholy evil, anarchic and axiomatic; the rest as remastered', () => {
  const etched = (...names) => ({ ...LONGSWORD, stat_block: { ...LONGSWORD.stat_block, runes: names.map((name) => ({ name, form: 'property' })) } });
  const legacy = () => ({ ...warrior(), edition: 'legacy' });
  const extra = (doc, ...names) => strikes(apply(doc, step('equip', { item: etched(...names) })))[2][2];
  assert.equal(extra(legacy(), 'Holy', 'Anarchic'), '1d8+6 slashing, 1d6 good, 1d6 chaotic');
  assert.equal(extra(legacy(), 'Unholy', 'Axiomatic', 'Flaming'), '1d8+6 slashing, 1d6 evil, 1d6 lawful, 1d6 fire');
  assert.equal(extra(warrior(), 'Holy', 'Anarchic'), '1d8+6 slashing, 1d4 spirit', 'remastered: spirit, and no anarchic rune');
  assert.equal(extra({ ...warrior(), edition: 'remastered' }, 'Unholy'), '1d8+6 slashing, 1d4 spirit');
});

test('property runes: each adds its printed extra damage to the Strike and its name to the gear entry', () => {
  const etched = (...runes) => ({ ...LONGSWORD, stat_block: { ...LONGSWORD.stat_block, runes } });
  const flaming = { name: 'Flaming', form: 'property', level: 8 };
  const out = apply(warrior(), step('equip', { item: etched(flaming, { name: 'Greater Frost', form: 'property' }, { name: 'Ghost Touch', form: 'property' }) }));
  assert.deepEqual(strikes(out)[2], ['longsword', [10, 5, 0], '1d8+6 slashing, 1d6 fire, 1d6 cold'], 'greater deals the same; ghost touch adds no damage');
  assert.equal(out.stat_block.gear.at(-1).name, 'flaming greater frost ghost touch longsword');
  const wounding = apply(warrior(), step('equip', { item: etched({ name: 'Wounding', form: 'property' }) })).stat_block.offense.offensive_actions[2].attack.damage[1];
  assert.deepEqual(wounding, { formula: '1d6', damage_type: 'bleed', persistent: true, subtype: 'attack_damage', type: 'stat_block_section' });
  assert.deepEqual(strikes(apply(warrior(), step('equip', { item: etched({ name: 'Flaming', form: 'fundamental' }, 'flaming', null) })))[2][2], '1d8+6 slashing', 'only property records count');
  assert.deepEqual(strikes(apply(warrior(), step('equip', { item: etched({ name: 'constructor', form: 'property' }, { name: 'toString', form: 'property' }) })))[2][2], '1d8+6 slashing', 'no inherited keys');
  assert.deepEqual(strikes(apply(warrior(), step('equip', { item: etched(flaming, { name: 'Greater Flaming', form: 'property' }) })))[2][2], '1d8+6 slashing, 1d6 fire', 'a rune and its greater form count once');
  const api = apply(warrior(), step('equip', { item: etched({ name: 'Flaming (Greater)', form: 'property' }, { name: 'Shock (Major)', form: 'property' }) }));
  assert.deepEqual(strikes(api)[2][2], '1d8+6 slashing, 1d6 fire, 1d6 electricity', "the catalog's 'Flaming (Greater)' form");
  assert.equal(api.stat_block.gear.at(-1).name, 'greater flaming major shock longsword', 'named the way printed gear is');
  const minor = apply(warrior(), step('equip', { item: etched({ name: ' Corrosive (Lesser) ', form: 'property' }, { name: 'Ghost Touch (Moderate)', form: 'property' }) }));
  assert.equal(minor.stat_block.gear.at(-1).name, 'lesser corrosive moderate ghost touch longsword', 'padding trimmed; lesser and moderate grades too');
  assert.equal(strikes(minor)[2][2], '1d8+6 slashing, 1d6 acid');
  const mail = runed(CHAIN, { potency: 1, resilient: 1 });
  mail.stat_block.runes = [{ name: 'Slick', form: 'property' }];
  assert.equal(apply(unarmored(warrior()), step('equip', { item: mail })).stat_block.gear.at(-1).name, '+1 resilient slick chain mail', 'armor names its property runes too');
  const strong = runed(DAGGER, { potency: 1, dice: 2 });
  strong.stat_block.runes = [{ name: 'Thundering', form: 'property' }];
  assert.equal(apply(warrior(), step('equip', { item: strong })).stat_block.gear.at(-1).name, '+1 striking thundering dagger', 'fundamental runes first');
  for (const [rune, dmg] of [['Corrosive', '1d6 acid'], ['Holy', '1d4 spirit'], ['Unholy', '1d4 spirit'], ['True Thundering', '1d6 sonic']]) {
    assert.equal(strikes(apply(warrior(), step('equip', { item: etched({ name: rune, form: 'property' }) })))[2][2], `1d8+6 slashing, ${dmg}`, rune);
  }
  for (const runes of [{}, 'Flaming', [{ form: 'property' }]]) {
    const odd = { ...LONGSWORD, stat_block: { ...LONGSWORD.stat_block, runes } };
    assert.equal(strikes(apply(warrior(), step('equip', { item: odd })))[2][2], '1d8+6 slashing', JSON.stringify(runes));
  }
});

// Trimmed from pfsrd2-data weapons/guns__gears/axe_musket.json.
const AXE_MUSKET = {
  name: 'Axe Musket', aonid: 211, 'game-obj': 'Weapons',
  stat_block: {
    traits: [{ name: 'Uncommon', type: 'trait' }, { name: 'Combination', type: 'trait' }],
    offense: {
      weapon_modes: [
        { subtype: 'melee', damage: [{ dice_count: 1, die_size: 8, formula: '1d8', damage_type: 'slashing' }], traits: [{ name: 'Critical Fusion' }, { name: 'Forceful' }, { name: 'Sweep' }] },
        { subtype: 'ranged', damage: [{ dice_count: 1, die_size: 6, formula: '1d6', damage_type: 'piercing' }], traits: [{ name: 'Concussive' }, { name: 'Fatal', value: 'd10' }], range: { range: 50, unit: 'feet' } },
      ],
    },
  },
};

test('a combination weapon adds a Strike per mode, each with its own traits; a mode with nothing to base it on is left out', () => {
  const out = apply(warrior(), step('equip', { item: AXE_MUSKET }));
  assert.deepEqual(strikes(out).filter((s) => s[0] === 'axe musket'), [['axe musket', [10, 5, 0], '1d8+6 slashing'], ['axe musket', [10, 5, 0], '1d6 piercing']]);
  const [melee, ranged] = out.stat_block.offense.offensive_actions.filter((a) => a.attack.weapon === 'axe musket').map((a) => a.attack);
  assert.deepEqual([melee.attack_type, ranged.attack_type], ['melee', 'ranged']);
  assert.deepEqual(melee.traits.map((t) => t.name), ['Combination', 'Critical Fusion', 'Forceful', 'Sweep']);
  assert.deepEqual(ranged.traits.map((t) => t.value ? `${t.name} ${t.value}` : t.name), ['Combination', 'Concussive', 'Fatal d10', 'Range increment 50 feet']);
  assert.equal(out.stat_block.offense.offensive_actions.at(-1).attack.weapon, 'axe musket', 'the ranged Strike after the javelin');
  assert.equal(gearOf(out).filter((g) => g === 'axe musket').length, 1, 'one gear entry');
  assert.deepEqual(strikes(apply(tagItems(out, '01EQ'), step('unequip', { target: gearId(tagItems(out, '01EQ'), 'axe musket'), item: AXE_MUSKET }))).map((s) => s[0]), ['club', 'tongue', 'javelin'], 'unequip takes both');

  const brawler = warrior();
  brawler.stat_block.offense.offensive_actions.pop();
  assert.deepEqual(strikes(apply(brawler, step('equip', { item: AXE_MUSKET }))).map((s) => [s[0], s[2]]).at(-1), ['axe musket', '1d8+6 slashing'], 'no ranged Strike: only the melee mode');
  const neither = warrior();
  neither.stat_block.offense.offensive_actions = [];
  assert.match(applyStep(neither, step('equip', { item: AXE_MUSKET })).reason, /no printed melee Strike to base Axe Musket on/);
});

test('replaces with a combination weapon swaps the mode of the replaced Strike\'s kind and adds the other', () => {
  const doc = warrior();
  const javelin = doc.stat_block.offense.offensive_actions[2].lab_id;
  const out = apply(doc, step('equip', { item: AXE_MUSKET, replaces: javelin }));
  assert.deepEqual(strikes(out).map((s) => [s[0], s[2]]), [['club', '1d6+6 bludgeoning'], ['tongue', ''], ['axe musket', '1d8+6 slashing'], ['axe musket', '1d6 piercing']]);
  assert.deepEqual(gearOf(out), ['club', 'axe musket', 'studded leather armor'], 'the javelin goes; the musket takes its line');
  const tongue = doc.stat_block.offense.offensive_actions[1].lab_id;
  assert.match(applyStep(doc, step('equip', { item: AXE_MUSKET, replaces: tongue })).reason, /tongue is not a melee or ranged Strike/);
  const byClub = apply(doc, step('equip', { item: AXE_MUSKET, replaces: doc.stat_block.offense.offensive_actions[0].lab_id }));
  assert.deepEqual(strikes(byClub).map((s) => [s[0], s[2]]), [['axe musket', '1d8+6 slashing'], ['tongue', ''], ['javelin', '1d6+4 piercing'], ['axe musket', '1d6 piercing']], 'a melee Strike swapped; the ranged one added after the javelin');
  assert.deepEqual(gearOf(byClub), ['axe musket', 'javelin', 'studded leather armor'], 'the club goes; the musket takes its line');
  const brawler = warrior();
  brawler.stat_block.offense.offensive_actions.pop();
  const lone = apply(brawler, step('equip', { item: AXE_MUSKET, replaces: brawler.stat_block.offense.offensive_actions[0].lab_id }));
  assert.deepEqual(strikes(lone).map((s) => s[0]), ['axe musket', 'tongue'], 'no ranged Strike to base the other mode on: only the swap');
  const dull = JSON.parse(JSON.stringify(AXE_MUSKET));
  dull.stat_block.offense.weapon_modes[0].damage = [{ formula: '', damage_type: 'slashing' }];
  const club = doc.stat_block.offense.offensive_actions[0].lab_id;
  for (const replaces of [club, javelin, undefined]) {
    assert.deepEqual(applyStep(doc, step('equip', { item: dull, replaces })), { status: 'failed', reason: 'Axe Musket has no damage dice' }, `a mode with no dice fails the weapon (replaces ${replaces})`);
  }
  const magic = runed(AXE_MUSKET, { potency: 1, dice: 2 });
  magic.stat_block.offense.weapon_modes[1].modifiers = [];
  magic.stat_block.offense.weapon_modes[1].damage[0].dice_count = 1;
  magic.stat_block.runes = [{ name: 'Flaming', form: 'property' }];
  const both = apply(warrior(), step('equip', { item: magic }));
  assert.deepEqual(strikes(both).filter((s) => s[0] === 'axe musket'), [['axe musket', [11, 6, 1], '2d8+6 slashing, 1d6 fire'], ['axe musket', [11, 6, 1], '2d6 piercing, 1d6 fire']],
    'runes are the item\'s: both modes take the first mode\'s potency and striking, and every property rune');
  assert.equal(gearOf(both).at(-1), '+1 striking flaming axe musket');
  const holed = JSON.parse(JSON.stringify(AXE_MUSKET));
  holed.stat_block.offense.weapon_modes.splice(1, 0, null, 'ranged');
  assert.equal(strikes(apply(warrior(), step('equip', { item: holed }))).filter((s) => s[0] === 'axe musket').length, 2, 'a mode that is not an object is skipped');
  holed.stat_block.offense.weapon_modes = [null];
  assert.deepEqual(applyStep(warrior(), step('equip', { item: holed })), { status: 'failed', reason: 'Axe Musket has no weapon modes' });
  const twin = JSON.parse(JSON.stringify(AXE_MUSKET));
  twin.stat_block.traits.push({ name: 'Fatal', value: 'd12' }, { name: 'Sweep' });
  twin.stat_block.offense.weapon_modes[0].traits.push({ name: 'Sweeping Strike' });
  const melee = apply(warrior(), step('equip', { item: twin })).stat_block.offense.offensive_actions[2].attack;
  assert.deepEqual(melee.traits.map((t) => t.name), ['Combination', 'Fatal', 'Sweep', 'Critical Fusion', 'Forceful', 'Sweeping Strike'], 'a trait both carry once; a longer name is its own trait');
});

// No gear weapons unless given, so every usable Strike is in the pool.
const pickBase = (acts, gear = []) => {
  const doc = warrior();
  doc.stat_block.gear = gear;
  doc.stat_block.offense.offensive_actions = acts;
  return strikes(apply(doc, step('equip', { item: LONGSWORD }))).find((s) => s[0] === 'longsword');
};

test('with no gear weapon, the base is the higher bonus, then the higher flat', () => {
  assert.deepEqual(pickBase([strike('melee', 'bite', [12, 7, 2], '1d6+6', 'piercing'), strike('melee', 'claw', [14, 9, 4], '1d6+6', 'slashing')]),
    ['longsword', [14, 9, 4], '1d8+6 slashing'], 'the higher bonus wins');
  assert.deepEqual(pickBase([strike('melee', 'claw', [12, 7, 2], '1d6+8', 'slashing'), strike('melee', 'bite', [12, 7, 2], '1d6+4', 'piercing')]),
    ['longsword', [12, 7, 2], '1d8+8 slashing'], 'same bonus and dice: the higher flat wins');
});

test('gear names: "with spikes" is part of a name, not ammunition; a linkless +1 dagger is a gear weapon', () => {
  const claw = strike('melee', 'claw', [14, 9, 4], '1d6+6', 'slashing');
  assert.deepEqual(pickBase([claw, strike('melee', 'shield with spikes', [8, 3, -2], '1d6+4', 'piercing')], [link('shield with spikes', 1, 'Weapons')])[1],
    [8, 3, -2], 'the shield is a gear weapon, so it is the base over the claw');
  assert.deepEqual(pickBase([claw, strike('melee', 'dagger', [11, 6, 1], '1d4+4', 'piercing')], [{ name: '+1 dagger', subtype: 'item', type: 'stat_block_section' }])[1],
    [10, 5, 0], 'linkless +1 dagger: the base, its +1 taken off');
});

test('unequipping armor gives back the Dex its cap hid', () => {
  const chain = tagItems(apply(unarmored(scout()), step('equip', { item: CHAIN })), '01EQ');
  assert.equal(chain.stat_block.defense.ac.value, 19);
  assert.equal(apply(chain, step('unequip', { target: gearId(chain, 'chain mail'), item: CHAIN })).stat_block.defense.ac.value, 16,
    'chain mail off: its 4 goes, and the 1 Dex its cap hid comes back');
});

test('a ranged weapon with no range gets no Range trait', () => {
  const bow = JSON.parse(JSON.stringify(SHORTBOW));
  delete bow.stat_block.offense.weapon_modes[0].range;
  assert.deepEqual(apply(warrior(), step('equip', { item: bow })).stat_block.offense.offensive_actions.at(-1).attack.traits.map((t) => t.name), ['Deadly']);
});

test('an equipped weapon\'s rarity stays off its Strike, as on every printed Strike', () => {
  const rare = weapon('Gun Sword', 2000, 'melee', '1d8', 'slashing', ['Uncommon', 'Combination', 'Versatile P']);
  const sword = apply(warrior(), step('equip', { item: rare })).stat_block.offense.offensive_actions.find((a) => a.attack.weapon === 'gun sword').attack;
  assert.deepEqual(sword.traits.map((t) => t.name), ['Combination', 'Versatile P']);
  for (const r of ['Rare', 'unique']) {
    const t = apply(warrior(), step('equip', { item: weapon('Odd', 2001, 'melee', '1d6', 'slashing', [r, 'Agile']) })).stat_block.offense.offensive_actions.find((a) => a.attack.weapon === 'odd').attack.traits;
    assert.deepEqual(t.map((x) => x.name), ['Agile'], r);
  }
});

const names = (doc) => doc.stat_block.gear.map((g) => g.name);
const HEAVY = armor('Full Plate', 9, 6, 0);
HEAVY.stat_block.defense.speed_penalty = { bonus_value: -10 };
const BUCKLER = {
  name: 'Buckler', aonid: 1, 'game-obj': 'Shields',
  stat_block: { subtype: 'shield', defense: { ac_bonus: { bonus_type: 'shield', bonus_value: 1 }, hitpoints: { hardness: 3, hp: 6, break_threshold: 3 } } },
};

test('armor swaps in one step, as unequip then equip would, in the old one\'s place', () => {
  const doc = axiomite();
  doc.stat_block.gear.push({ ...link('rope', 1, 'Equipment'), lab_id: 'rope' });
  const before = JSON.stringify(doc);
  const old = gearId(doc, '+2 resilient breastplate').split('@')[1];
  const out = apply(doc, step('equip', { item: CHAIN, replaces: old, replaced: BREASTPLATE }));
  const two = apply(apply(doc, step('unequip', { target: gearId(doc, '+2 resilient breastplate'), item: BREASTPLATE })), step('equip', { item: CHAIN }));
  assert.deepEqual(out.stat_block.defense, two.stat_block.defense);
  assert.equal(out.stat_block.defense.ac.value, 24); // the +2 rune went with it
  assert.deepEqual(['fort', 'ref', 'will'].map((k) => out.stat_block.defense.saves[k].value), [12, 15, 17]);
  assert.deepEqual(names(out), ['+1 striking warhammer', 'chain mail', 'rope']);
  assert.equal(JSON.stringify(doc), before);
});

test('a shield swaps in one step: its AC note is replaced and Shield Block stays as it was', () => {
  const doc = tagItems(apply(warrior(), step('equip', { item: STEEL })), '01EQ');
  doc.stat_block.defense.reactive_abilities[0].text = 'as printed';
  const old = gearId(doc, 'steel shield').split('@')[1];
  const out = apply(doc, step('equip', { item: BUCKLER, replaces: old, replaced: STEEL }));
  assert.deepEqual(out.stat_block.defense.ac.modifiers.map((m) => m.name), ['18 with shield raised']);
  assert.deepEqual(out.stat_block.defense.reactive_abilities.map((a) => [a.name, a.text]), [['Shield Block', 'as printed']]);
  assert.deepEqual(names(out), ['club', 'javelin', 'studded leather armor', 'buckler']);
  assert.deepEqual(out.stat_block.gear.at(-1).modifiers.map((m) => m.name), ['Hardness 3', 'HP 6', 'BT 3']);
});

test('a swap that cannot apply fails or waits with a reason', () => {
  const w = warrior();
  const old = gearId(w, 'studded leather armor').split('@')[1];
  for (const [params, status, re] of [
    [{ item: CHAIN, replaces: 'base.gone.0', replaced: STUDDED }, 'waiting', /no longer on the creature/],
    [{ item: CHAIN, replaces: old }, 'failed', /needs its catalog entry/],
    [{ item: STEEL, replaces: old, replaced: STUDDED }, 'failed', /Steel Shield can't take the place of Studded Leather Armor/],
    [{ item: CHAIN, replaces: '', replaced: STUDDED }, 'failed', /replaces names the lab id/],
  ]) {
    const r = applyStep(w, step('equip', params));
    assert.equal(r.status, status, r.reason);
    assert.match(r.reason, re);
  }
});

test('unequip gives back the whole Speed penalty, even when equip stopped at 5 feet', () => {
  const doc = unarmored(scout());
  doc.stat_block.offense.speed = { movement: [{ name: '10 feet', value: 10 }] };
  const speed = (d) => d.stat_block.offense.speed.movement[0].value;
  const on = tagItems(apply(doc, step('equip', { item: HEAVY })), '01EQ');
  assert.equal(speed(on), 5);
  assert.equal(speed(apply(on, step('unequip', { target: gearId(on, 'full plate'), item: HEAVY }))), 15);
});

test('an equipped weapon\'s trait distances read as printed Strikes do: 20 feet, not 20 ft.', () => {
  const bow = weapon('Odd Bow', 2002, 'ranged', '1d8', 'piercing', [], 100);
  bow.stat_block.traits = [{ name: 'Volley', value: '30 ft.' }, { name: 'Deadly', value: 'd10' }, { name: 'Odd', value: '5 ft. and 10 ft.' }, { name: 'Craft', value: 'aft. sweep' }];
  bow.stat_block.offense.weapon_modes[0].traits = [{ name: 'Thrown', value: '20 ft.' }, { name: 'Reach', value: '10 feet' }];
  const strike = apply(warrior(), step('equip', { item: bow })).stat_block.offense.offensive_actions.find((a) => a.attack.weapon === 'odd bow').attack;
  assert.deepEqual(strike.traits.map((t) => `${t.name} ${t.value}`),
    ['Volley 30 feet', 'Deadly d10', 'Odd 5 feet and 10 feet', 'Craft aft. sweep', 'Thrown 20 feet', 'Reach 10 feet', 'Range increment 100 feet']);
  assert.equal(bow.stat_block.traits[0].value, '30 ft.', 'the catalog entry is left alone');
});

test('one armor at a time: a second waits while one is worn, clothing included; a removal undone puts back only the first', () => {
  const w = warrior();
  const studded = gearId(w, 'studded leather armor');
  // Monster Lab: remove studded leather, add chain mail with no replaces, then untick the removal.
  const off = apply(w, step('unequip', { target: studded, item: STUDDED }));
  const chain = apply(off, step('equip', { item: CHAIN }));
  assert.equal(chain.stat_block.defense.ac.value, 19);
  const undone = applyStep(w, step('equip', { item: CHAIN }));
  assert.deepEqual([undone.status, undone.reason], ['waiting', 'the creature already has studded leather armor; take it off first, or swap it with replaces'],
    'with the removal unticked, the chain mail waits instead of counting twice');
  const clothed = tagItems({ ...unarmored(w), stat_block: { ...unarmored(w).stat_block, gear: [...unarmored(w).stat_block.gear, link("explorer's clothing", 1, 'Armor')] } }, 'base');
  assert.equal(applyStep(clothed, step('equip', { item: CHAIN })).status, 'waiting', "explorer's clothing is armor: swap it out");
  assert.equal(applyStep(unarmored(w), step('equip', { item: STEEL })).status, 'applied', 'a shield is not armor');
  assert.equal(applyStep(w, step('equip', { item: LONGSWORD })).status, 'applied', 'nor is a weapon');
  const unlinked = tagItems({ ...unarmored(w), stat_block: { ...unarmored(w).stat_block, gear: [...unarmored(w).stat_block.gear, { name: 'hide armor', type: 'stat_block_section' }] } }, 'base');
  assert.equal(applyStep(unlinked, step('equip', { item: CHAIN })).status, 'applied', 'a gear entry with no link to Armor is not known as armor');
  const withGear = (g) => tagItems({ ...unarmored(w), stat_block: { ...unarmored(w).stat_block, gear: [...unarmored(w).stat_block.gear, g] } }, 'base');
  assert.equal(applyStep(withGear(link('religious symbol', 22, 'Armor')), step('equip', { item: CHAIN })).status, 'applied',
    'bead 2cez: a religious symbol mislinked to Armor 22 (Gi) is not armor');
  assert.equal(applyStep(withGear(link('gi', 22, 'Armor')), step('equip', { item: CHAIN })).status, 'waiting', 'a real gi still is');
});

// Commander Arsiella Dei, trimmed: Dex 5, AC 28, +1 leather armor (1 + 1 potency, 1 lost over its cap of 4) and a
// breastplate (4, 4 lost over its cap of 1). The AC counts the suit adding the most: the leather, 1 to the breastplate's 0.
const arsiella = (gear = [link('+1 leather armor', 4, 'Armor'), link('breastplate', 8, 'Armor')]) =>
  tagItems({ name: 'Arsiella', stat_block: { statistics: { str: 2, dex: 5 }, defense: { ac: { value: 28 } }, gear } }, 'base');
const labId = (doc, name) => gearId(doc, name).split('@')[1];

test('two printed suits: the AC counts the one adding the most; taking off another changes nothing (19rs)', () => {
  const two = arsiella();
  assert.equal(applyStep(two, step('equip', { item: CHAIN })).status, 'waiting', 'a third suit waits');
  const bp = apply(two, step('unequip', { target: gearId(two, 'breastplate'), item: BREASTPLATE, worn: { [labId(two, '+1 leather armor')]: LEATHER } }));
  assert.equal(bp.stat_block.defense.ac.value, 28, 'the breastplate wasn\'t counted');
  assert.deepEqual(gearOf(bp), ['+1 leather armor']);
  const lt = apply(two, step('unequip', { target: gearId(two, '+1 leather armor'), item: LEATHER, worn: { [labId(two, 'breastplate')]: BREASTPLATE } }));
  assert.equal(lt.stat_block.defense.ac.value, 27, 'the counted leather off (1), the breastplate on (0)');
  const off = applyStep(two, step('unequip', { target: gearId(two, 'breastplate'), item: BREASTPLATE }));
  assert.equal(off.status, 'failed');
  assert.match(off.reason, /also wears \+1 leather armor.*in worn under base\./);
});

test('two printed suits: a swap counts the best of the suits it leaves (19rs)', () => {
  const two = arsiella();
  const swap = (name, old, item, worn) => apply(two, step('equip', { item, replaces: labId(two, name), replaced: old, worn: { [labId(two, worn)]: worn === 'breastplate' ? BREASTPLATE : LEATHER } }));
  const chain = swap('breastplate', BREASTPLATE, CHAIN, '+1 leather armor');
  assert.equal(chain.stat_block.defense.ac.value, 28, 'chain mail adds 0 here, so the leather still counts');
  assert.deepEqual(gearOf(chain), ['+1 leather armor', 'chain mail'], 'in the breastplate\'s place');
  assert.equal(swap('+1 leather armor', LEATHER, STUDDED, 'breastplate').stat_block.defense.ac.value, 27,
    'the leather (1) for studded leather (0), tied with the breastplate: the new suit counts');
  assert.equal(swap('+1 leather armor', LEATHER, CHAIN, 'breastplate').stat_block.defense.ac.value, 27);
});

test('two printed suits adding the same AC: the first in the gear counts, whichever comes off or is swapped (19rs)', () => {
  const suit = (name, aonid, check) => ({ ...armor(name, aonid, 2, 5), stat_block: { defense: { ac_bonus: { bonus_value: 2 }, dex_cap: { bonus_cap: 5 }, check_penalty: { bonus_value: check } } } });
  const [A, B, C] = [suit('A', 1, -1), suit('B', 2, -3), suit('C', 3, -2)];
  const doc = tagItems({ name: 'Tie', stat_block: { statistics: { str: 0, dex: 0, skills: [{ name: 'Athletics', value: 10 }] }, defense: { ac: { value: 20 } },
    gear: [link('a', 1, 'Armor'), link('b', 2, 'Armor')] } }, 'base');
  const athletics = (d) => [d.stat_block.statistics.skills[0].value, d.stat_block.defense.ac.value];
  const off = (name, item, other, otherItem) => apply(doc, step('unequip', { target: gearId(doc, name), item, worn: { [labId(doc, other)]: otherItem } }));
  const swap = (name, old, other, otherItem) => apply(doc, step('equip', { item: C, replaces: labId(doc, name), replaced: old, worn: { [labId(doc, other)]: otherItem } }));
  assert.deepEqual(athletics(off('b', B, 'a', A)), [10, 20], 'b was not counted');
  assert.deepEqual(athletics(off('a', A, 'b', B)), [8, 20], 'a off (-1), b on (-3)');
  assert.deepEqual(athletics(swap('b', B, 'a', A)), [10, 20], 'a still counts');
  assert.deepEqual(athletics(swap('a', A, 'b', B)), [9, 20], 'c takes a\'s place, first in the gear');
});

test('clothing counts only when no armor is worn, whatever its runes (19rs)', () => {
  const CLOTHES = { ...armor("Explorer's Clothing", 2, 0, 5), stat_block: { defense: { ac_bonus: { bonus_value: 0 }, dex_cap: { bonus_cap: 5 } }, statistics: { category: 'Unarmored' } } };
  const doc = arsiella([link("+2 explorer's clothing", 2, 'Armor'), link('breastplate', 8, 'Armor')]);
  const clothes = apply(doc, step('unequip', { target: gearId(doc, "+2 explorer's clothing"), item: CLOTHES, worn: { [labId(doc, 'breastplate')]: BREASTPLATE } }));
  assert.equal(clothes.stat_block.defense.ac.value, 28, 'the breastplate counted, though the clothing would add 2');
  const bp = apply(doc, step('unequip', { target: gearId(doc, 'breastplate'), item: BREASTPLATE, worn: { [labId(doc, "+2 explorer's clothing")]: CLOTHES } }));
  assert.equal(bp.stat_block.defense.ac.value, 30, 'with no armor left, the clothing\'s +2 counts');
});

// Trimmed from pfsrd2-data: a gear entry that names more than its weapon links each weapon (xymg).
test('unequip takes off the Strike of every weapon its gear entry links to, whatever the item (xymg)', () => {
  const entry = (name, ...links) => ({ links: links.map(([obj, n]) => ({ 'game-obj': obj, name: n, type: 'link' })), name, subtype: 'item', type: 'stat_block_section' });
  const doc = (gear, weapons) => tagItems({
    name: 'X', stat_block: { statistics: { str: 2, dex: 2 }, defense: { ac: { value: 20 } }, gear: [gear, link('dagger', 3, 'Weapons')],
      offense: { offensive_actions: [...weapons, 'dagger'].map((w) => strike('melee', w, [9, 4, -1], '1d6+2', 'piercing')) } },
  }, 'base');
  const left = (gear, weapons, item) => {
    const d = doc(gear, weapons);
    return strikes(apply(d, step('unequip', { target: `/stat_block/gear/@${d.stat_block.gear[0].lab_id}`, item }))).map((s) => s[0]);
  };
  const MUSKET = weapon('Double-Barreled Musket', 200, 'ranged', '1d6', 'piercing');
  const STAFF = weapon('Staff', 9, 'melee', '1d4', 'bludgeoning');
  const BOW = weapon('Composite Shortbow', 77, 'ranged', '1d6', 'piercing');
  assert.deepEqual(left(entry('+1 striking double-barreled musket with bayonet', ['Equipment', 'striking'], ['Weapons', 'double-barreled musket'], ['Weapons', 'bayonet']),
    ['bayonet', 'double-barreled musket'], MUSKET), ['dagger'], 'Clockwork Rifler: musket and bayonet');
  assert.deepEqual(left(entry('steel shield with shield boss', ['Shields', 'steel shield'], ['Weapons', 'shield boss']), ['shield boss'], STEEL), ['dagger'],
    'Doorwarden: the shield takes its boss with it');
  assert.deepEqual(left(entry('+1 staff with an owlbear claw talisman affixed', ['Weapons', 'staff'], ['Equipment', 'owlbear claw']), ['staff'], STAFF), ['dagger'],
    'Elga Verniex');
  assert.deepEqual(left(entry('+1 strikingcomposite shortbow', ['Equipment', '+1 striking'], ['Weapons', 'composite shortbow']), ['composite shortbow'], BOW), ['dagger'],
    'Ziondriel, as misprinted');
  assert.deepEqual(left(entry('wooden shield with shield boss', ['Shields', 'wooden shield'], ['Weapons', 'shield boss']), ['shield boss', 'spear'], STEEL), ['spear', 'dagger'],
    'other Strikes stay');
  // Jahsi: two daggers, each linking 'dagger'. Taking one off leaves the other's Strike.
  const jahsi = tagItems({ name: 'Jahsi', stat_block: { statistics: { str: 0, dex: 4 }, defense: { ac: { value: 20 } },
    gear: [entry('+1 striking silver dagger', ['Weapons', 'dagger']), entry('+1 disrupting cold iron dagger', ['Weapons', 'dagger'])],
    offense: { offensive_actions: ['silver dagger', 'disrupting cold iron dagger'].map((w) => strike('melee', w, [9, 4, -1], '1d4+2', 'piercing')) } } }, 'base');
  const one = apply(jahsi, step('unequip', { target: `/stat_block/gear/@${jahsi.stat_block.gear[0].lab_id}`, item: DAGGER }));
  assert.deepEqual(strikes(one).map((s) => s[0]), ['disrupting cold iron dagger'], 'the other dagger stays');

  // A swap takes the old entry out the same way (k4c8): Doorwarden's boss goes with its shield; a weapon held by another
  // entry stays.
  const swapped = (gear, weapons, item, replaced) => {
    const d = doc(gear, weapons);
    return strikes(apply(d, step('equip', { item, replaces: d.stat_block.gear[0].lab_id, replaced }))).map((s) => s[0]);
  };
  const boss = entry('steel shield with shield boss', ['Shields', 'steel shield'], ['Weapons', 'shield boss']);
  assert.deepEqual(swapped(boss, ['shield boss'], STEEL, STEEL), ['dagger'], 'Doorwarden: a plain steel shield takes the boss\'s place');
  assert.deepEqual(swapped(entry('studded leather armor with dagger', ['Armor', 'studded leather armor'], ['Weapons', 'dagger']), [], CHAIN, STUDDED), ['dagger'],
    'the dagger another entry holds stays');
});

// Reload (yf4yg, 521-Architect): after Range, with its unit; a creature's from 0, as most printed bows have it.
test('reload on a creature: a shortbow Reload 0, a crossbow Reload 1, a Backpack Ballista Reload 1 minute, a javelin none; after Range', () => {
  const pub = (p) => JSON.parse(readFileSync(new URL(`./fixtures/character/published/weapons/${p}.json`, import.meta.url), 'utf8'));
  const tail = (item) => apply(warrior(), step('equip', { item })).stat_block.offense.offensive_actions.at(-1).attack.traits.filter((t) => ['Range', 'Reload'].includes(t.name)).map((t) => [t.name, t.value]);
  assert.deepEqual(tail(pub('player_core/shortbow')), [['Range', 'increment 60 feet'], ['Reload', '0']]);
  assert.deepEqual(tail(pub('player_core/crossbow')), [['Range', 'increment 120 feet'], ['Reload', '1']]);
  assert.deepEqual(tail(pub('guns__gears/backpack_ballista')), [['Range', 'increment 180 feet'], ['Reload', '1 minute']]);
  assert.deepEqual(tail(pub('player_core/javelin')), [['Range', 'increment 30 feet']], 'a thrown weapon with no reload value');
});

// A shield with no AC bonus isn't a shield to equip: the step fails, never throws (review of #158).
test('a shield-subtype item with no AC bonus fails the equip cleanly', () => {
  assert.deepEqual(reason(warrior(), step('equip', { item: { name: 'Odd', aonid: 1, 'game-obj': 'Shields', stat_block: { subtype: 'shield' } } }))[0], 'failed');
});

// Runes on an equipped weapon (h1hn.64, 521-Architect): Magical, the gear line's place, links by the line's words.
const COMPOSED = JSON.parse(readFileSync(new URL('./fixtures/character/published/composed/longsword_potency_striking_flaming.json', import.meta.url), 'utf8'));
// As the staging data API's apply route returns them since bd he5ov (pfsrd2-data-api e7a8c1ee): each rune's ids and
// stat_block.material. COMPOSED was composed before it, so it has neither.
const MARKED = JSON.parse(readFileSync(new URL('./fixtures/character/published/composed/longsword_potency_striking_flaming_marked.json', import.meta.url), 'utf8'));
test("a damage entry the item apply marked with its rune (fc82.81) isn't counted beside the creature table's; one the table lacks is", () => {
  const made = (f = () => {}) => { const x = JSON.parse(JSON.stringify(MARKED)); f(x.stat_block.runes, x.stat_block.offense.weapon_modes[0]); return apply(warrior(), step('equip', { item: x })).stat_block.offense.offensive_actions.find((a) => a.attack?.weapon === 'longsword').attack; };
  const was = apply(warrior(), step('equip', { item: COMPOSED })).stat_block.offense.offensive_actions.find((a) => a.attack?.weapon === 'longsword').attack;
  const bare = ({ damage, bonus }) => [bonus.bonuses, damage.map(({ lab_id: _, ...d }) => d)];
  assert.deepEqual(bare(made()), bare(was));
  assert.deepEqual(was.damage.map((d) => d.damage_type), ['slashing', 'fire']);
  assert.deepEqual(bare(made((_, m) => m.damage.reverse())), bare(was), "the weapon's own dice are the main damage");
  const decaying = made((runes, m) => { runes[2].name = 'Decaying'; m.damage[1] = { ...m.damage[1], damage_type: 'void', formula: '1d4', die_size: 4, rune: 'decaying' }; });
  assert.deepEqual(bare(decaying)[1][1], { damage_type: 'void', formula: '1d4', subtype: 'attack_damage', type: 'stat_block_section' });
  assert.equal(decaying.damage.length, 2);
});
const SILVER = JSON.parse(readFileSync(new URL('./fixtures/character/published/composed/longsword_potency_striking_flaming_silver.json', import.meta.url), 'utf8'));
const IRON = JSON.parse(readFileSync(new URL('./fixtures/character/published/composed/longsword_cold_iron.json', import.meta.url), 'utf8'));
const traitsOf = (doc, weapon) => doc.stat_block.offense.offensive_actions.find((a) => a.attack?.weapon === weapon).attack.traits.map((t) => [t.name, t.value].filter(Boolean).join(' '));
const linksOf = (doc, name) => doc.stat_block.gear.find((g) => g.name === name).links.map((l) => [l.name, l.aonid, l['game-obj']]);

test('runes: a composed longsword swapped in is Magical, takes the club\'s gear line, and links its runes when they carry ids', () => {
  const out = apply(warrior(), step('equip', { item: COMPOSED, replaces: 'base.melee.0' }));
  assert.deepEqual(traitsOf(out, 'longsword'), ['Magical', 'Versatile P']);
  assert.deepEqual(gearOf(out), ['+1 striking flaming longsword', 'javelin', 'studded leather armor']);
  // No ids yet: only the item, by its base name.
  assert.deepEqual(linksOf(out, '+1 striking flaming longsword'), [['longsword', 386, 'Weapons']]);
  const ids = apply(warrior(), step('equip', { item: SILVER, replaces: 'base.melee.0' }));
  assert.deepEqual(linksOf(ids, '+1 striking flaming silver longsword'),
    [['striking', 2829, 'Equipment'], ['flaming', 2838, 'Equipment'], ['silver', 2860, 'Equipment'], ['longsword', 386, 'Weapons']], 'potency unlinked; silver without its grade');
  // Not twice; none without runes; a material alone isn't Magical.
  const printed = { ...COMPOSED, stat_block: { ...COMPOSED.stat_block, traits: [{ name: 'Magical' }, ...COMPOSED.stat_block.traits] } };
  assert.deepEqual(traitsOf(apply(warrior(), step('equip', { item: printed })), 'longsword'), ['Magical', 'Versatile P']);
  assert.deepEqual(traitsOf(apply(warrior(), step('equip', { item: LONGSWORD })), 'longsword'), ['Versatile']);
  assert.ok(!traitsOf(apply(warrior(), step('equip', { item: IRON })), 'longsword').includes('Magical'));
});

test('runes: a swap whose old line stays (another Strike wields it) appends; unequip takes a runed Strike unless another line holds it', () => {
  const both = warrior();
  both.stat_block.offense.offensive_actions.push({ ...strike('ranged', 'club', [8, 3, -2], '1d6+4', 'bludgeoning', [{ name: 'Thrown' }]), lab_id: 'base.club.1' });
  assert.deepEqual(gearOf(apply(both, step('equip', { item: COMPOSED, replaces: 'base.melee.0' }))), ['club', 'javelin', 'studded leather armor', '+1 striking flaming longsword']);
  // A host tags what a step adds (lab ids), as replay does.
  const runed = tagItems(apply(warrior(), step('equip', { item: COMPOSED })), '01EQ');
  const off = apply(runed, step('unequip', { target: gearId(runed, '+1 striking flaming longsword'), item: COMPOSED }));
  assert.ok(!strikes(off).some(([w]) => w === 'longsword'), 'the base-name link finds its Strike');
  const two = tagItems(apply(tagItems(apply(warrior(), step('equip', { item: LONGSWORD })), '01EQ'), step('equip', { item: COMPOSED })), '01ER');
  const kept = apply(two, step('unequip', { target: gearId(two, '+1 striking flaming longsword'), item: COMPOSED }));
  assert.ok(strikes(kept).some(([w]) => w === 'longsword'), 'a second longsword still holds it');
  // Taking 'silver longsword' off leaves 'longsword': the silver Strike goes, the plain one stays (review of #160).
  const pair = warrior();
  pair.stat_block.gear = [{ ...link('longsword', 31, 'Weapons'), lab_id: 'base.l.0' }, { ...link('silver longsword', 31, 'Weapons'), lab_id: 'base.l.1' }];
  pair.stat_block.offense.offensive_actions = [strike('melee', 'longsword', [10, 5, 0], '1d8+6', 'slashing'), strike('melee', 'silver longsword', [10, 5, 0], '1d8+6', 'slashing')];
  assert.deepEqual(strikes(apply(pair, step('unequip', { target: '/stat_block/gear/@base.l.1', item: LONGSWORD }))).map(([w]) => w), ['longsword']);
});

test('material: cold iron is named before the weapon, once, linked by its own id; swapped away and unequipped by the line', () => {
  const out = tagItems(apply(warrior(), step('equip', { item: IRON })), '01EQ');
  assert.deepEqual(linksOf(out, 'cold iron longsword'), [['cold iron', 375, 'Equipment'], ['longsword', 31, 'Weapons']]);
  const named = { ...IRON, name: 'Cold Iron Longsword' };
  assert.deepEqual(gearOf(apply(warrior(), step('equip', { item: named }))).at(-1), 'cold iron longsword', 'not twice');
  const strikeId = out.stat_block.offense.offensive_actions.find((a) => a.attack?.weapon === 'longsword').lab_id;
  const swapped = apply(out, step('equip', { item: DAGGER, replaces: strikeId }));
  assert.deepEqual(gearOf(swapped).filter((n) => /longsword|dagger/.test(n)), ['dagger']);
  const off = apply(out, step('unequip', { target: gearId(out, 'cold iron longsword'), item: IRON }));
  assert.ok(!strikes(off).some(([w]) => w === 'longsword'));
});

// pxjpz: the line's data, so Encounter Builder can seed a loadout from it.
test('an equipped item\'s gear line carries its ids, runes and material, or pending when one has no ids', () => {
  const data = (item) => { const { links, name, subtype, type, ...rest } = apply(warrior(), step('equip', { item })).stat_block.gear.at(-1); return rest; };
  const sword = { game_id: SILVER['game-id'], entry_id: SILVER['entry-id'], entry_type: 'weapons', qty: 1 };
  const [potency, striking, flaming] = SILVER.stat_block.runes.map((r) => ({ game_id: r['game-id'], entry_id: r['entry-id'], entry_type: 'equipment', grade: r.level }));
  const silver = { game_id: SILVER.stat_block.material['game-id'], entry_id: SILVER.stat_block.material['entry-id'], entry_type: 'equipment', grade: 'low' };
  assert.deepEqual([potency.grade, striking.grade, flaming.grade], [2, 4, 8]);
  assert.deepEqual(data(SILVER), { ...sword, runes: [potency, striking, flaming], material: silver });
  assert.deepEqual([Object.keys(data(IRON).material), data(IRON).runes], [['game_id', 'entry_id', 'entry_type'], undefined], 'no grade stated, no runes');
  const without = (change) => { const item = JSON.parse(JSON.stringify(SILVER)); change(item); return data(item); };
  const { entry_id, ...noEntry } = sword;
  assert.deepEqual(without((i) => { delete i.stat_block.runes[2]['game-id']; }), { ...sword, pending: 'rune' }, 'a rune with no id');
  assert.deepEqual(without((i) => { delete i.stat_block.material['game-id']; }), { ...sword, pending: 'rune' }, 'a material with no id');
  assert.deepEqual(without((i) => { for (const x of [i.stat_block.runes[2], i.stat_block.material]) { delete x['game-obj']; delete x.aonid; } }), { ...sword, runes: [potency, striking, flaming], material: silver }, 'no aonid, so no game-obj');
  assert.equal(without((i) => { i.name = 'Longsword (Fine)'; i.stat_block.variants = [{ name: 'Longsword' }, { name: 'Longsword (Fine)' }]; }).variant, 'Longsword (Fine)');
  assert.deepEqual(without((i) => { delete i['entry-id']; delete i.stat_block.runes; delete i.stat_block.material; }), noEntry);
  assert.deepEqual(without((i) => { delete i['game-id']; }), {}, "a person's own item");
  // Fire and cold on two runes; an unanswered one has no key (4fnk6).
  const chosen = without((i) => { const f = i.stat_block.runes[2]; i.stat_block.runes = [{ ...f, choices: { damage_type: 'fire' } }, { ...f, choices: { damage_type: 'cold' } }, { ...f, choices: {} }]; });
  assert.deepEqual(chosen.runes, [{ ...flaming, choices: { damage_type: 'fire' } }, { ...flaming, choices: { damage_type: 'cold' } }, flaming]);
  // A later rename by a rune step replaces the same data.
  const out = tagItems(apply(warrior(), step('equip', { item: SILVER })), '01EQ');
  const target = `${gearId(out, '+1 striking flaming silver longsword')}/name`;
  const line = untagItems(apply(out, step('set', { target, value: '+1 striking silver longsword', gear: { runes: [potency, striking], material: silver } }))).stat_block.gear.at(-1);
  assert.deepEqual([line.name, line.runes, line.material, line.pending], ['+1 striking silver longsword', [potency, striking], silver, undefined]);
});

// Runes and a material together (the PM, after #161): swapped away and unequipped by the line's name.
test('runes and a material: the silver longsword is swapped away and unequipped by its line', () => {
  const out = tagItems(apply(warrior(), step('equip', { item: SILVER })), '01EQ');
  const line = '+1 striking flaming silver longsword';
  assert.ok(gearOf(out).includes(line));
  const strikeId = out.stat_block.offense.offensive_actions.find((a) => a.attack?.weapon === 'longsword').lab_id;
  assert.deepEqual(gearOf(apply(out, step('equip', { item: DAGGER, replaces: strikeId }))).filter((n) => /longsword|dagger/.test(n)), ['dagger']);
  const off = apply(out, step('unequip', { target: gearId(out, line), item: SILVER }));
  assert.deepEqual([gearOf(off).includes(line), strikes(off).some(([w]) => w === 'longsword')], [false, false]);
});

test("a shield's reinforcing rune is in its line's name and links (ipu6q)", () => {
  const shield = (name, ids = { aonid: 2811, 'game-obj': 'Equipment' }) => ({ name: 'Steel Shield', aonid: 3, 'game-obj': 'Shields', stat_block: { subtype: 'shield', defense: { ac_bonus: { bonus_type: 'shield', bonus_value: 2 }, hitpoints: { hardness: 13, hp: 104, break_threshold: 52 } }, runes: [{ form: 'fundamental', slot: 'reinforcing', name, ...ids }] } });
  const out = tagItems(apply(warrior(), step('equip', { item: shield('Reinforcing Rune (Supreme)') })), '01EQ');
  const line = out.stat_block.gear.at(-1);
  assert.deepEqual([line.name, line.links.map((l) => [l.name, l.aonid])], ['supreme reinforcing steel shield', [['supreme reinforcing', 2811], ['steel shield', 3]]]);
  assert.equal(gearEntry(shield('Reinforcing Rune', {})).name, 'reinforcing steel shield');
  assert.equal(gearEntry(shield('Reinforcing Rune', {})).links.length, 1, 'no aonid, no link');
  assert.deepEqual(apply(out, step('unequip', { target: gearId(out, line.name), item: shield('Reinforcing Rune (Supreme)') })).stat_block.gear.map((g) => g.name), gearOf(warrior()));
});

test('the runes that ask for a choice, by name without a grade', () => {
  assert.deepEqual(Object.entries(RUNE_CHOICES).map(([rune, c]) => [rune, c.key, c.options.length]), [['energy-resistant', 'damage_type', 4], ['energy-absorbing', 'damage_type', 4], ['bane', 'creature_trait', 13]]);
});

test('runes: characters share it; a shield\'s own Strikes never take a reinforcing rune\'s Magical', () => {
  assert.deepEqual(strikeTraits(COMPOSED, COMPOSED.stat_block.offense.weapon_modes[0], 'melee').map((t) => t.name), ['Magical', 'Versatile']);
  assert.equal(gearEntry(SILVER).links.length, 4);
  const reinforced = { name: 'Klar', stat_block: { traits: [], runes: [{ form: 'fundamental', slot: 'reinforcing', name: 'Reinforcing Rune (Minor)' }] } };
  assert.deepEqual(strikeTraits(reinforced, { own_traits: true, traits: [{ name: 'Versatile', value: 'P' }] }, 'melee').map((t) => t.name), ['Versatile']);
});

// Resistance runes on armor (xg2kh). resists: [[type, value, words?]].
const resistRow = ([name, value, words]) => ({ name, value, subtype: 'resistance', type: 'stat_block_section', ...(words ? { modifiers: [{ name: words, subtype: 'modifier', type: 'stat_block_section' }] } : {}) });
const resisting = (rows, line) => tagItems({ name: 'Resisting', stat_block: { creature_type: { level: 5 }, statistics: { str: 4, dex: 0 }, defense: { ac: { value: 20 }, hitpoints: [{ hp: 75, ...(rows.length ? { resistances: rows.map(resistRow) } : {}) }] }, gear: line ? [link(line, 4, 'Armor')] : [], offense: { offensive_actions: [] } } }, 'base');
const etched = (...runes) => ({ ...CHAIN, stat_block: { ...CHAIN.stat_block, runes: runes.map(([name, damage_type]) => ({ form: 'property', name, aonid: 1, 'game-obj': 'Equipment', ...(damage_type ? { choices: { damage_type } } : {}) })) } });
const FIRE = ['Energy-Resistant', 'fire'];
const rowsOf = (doc) => (doc.stat_block.defense.hitpoints[0].resistances ?? []).map((r) => [r.name, r.value]);
const putOn = (doc, ...runes) => tagItems(apply(doc, step('equip', { item: etched(...runes) })), '01EQ');
const offAgain = (doc, item = CHAIN) => apply(doc, step('unequip', { target: gearId(doc, gearOf(doc)[0]), item }));

test('a resistance rune gives the creature its resistance, and takes it away with the armor', () => {
  const cases = [
    [[], [FIRE], [['fire', 5]]],
    [[['cold', 5]], [['Energy-Resistant (Greater)', 'fire'], ['Energy-Absorbing', 'acid']], [['acid', 5], ['cold', 5], ['fire', 10]]],
    [[['fire', 3]], [FIRE], [['fire', 5]]],
    [[['fire', 5]], [FIRE], [['fire', 5]]],
    [[['fire', 8]], [FIRE], [['fire', 8]]],
    [[['fire', 3, 'except magical'], ['sonic', 5]], [FIRE], [['fire', 3], ['fire', 5], ['sonic', 5]]],
    [[['fire', 3]], [FIRE, ['Energy-Resistant (Greater)', 'fire']], [['fire', 10]]],
    [[], [['Energy-Resistant'], ['Slick', 'fire']], []],
    [[], [['Energy-Resistant', 'sonic']], [['sonic', 5]]],
  ];
  for (const [printed, runes, want] of cases) {
    const before = resisting(printed);
    const on = putOn(before, ...runes);
    assert.deepEqual(rowsOf(on), want, JSON.stringify(runes));
    assert.deepEqual(offAgain(on).stat_block.defense, before.stat_block.defense, 'off again, as it was');
  }
});

test('a printed suit takes its resistance with it only when that is what the rune gives', () => {
  const off = (line, ...rows) => rowsOf(offAgain(resisting(rows, line), LEATHER));
  assert.deepEqual(off('+1 cold-resistant leather armor', ['cold', 5], ['fire', 10]), [['fire', 10]]);
  assert.deepEqual(off('+2 greater fire resistant greater resilient leather armor', ['fire', 10], ['physical', 20]), [['physical', 20]]);
  assert.deepEqual(off('+1 lightning-resistant leather armor', ['electricity', 5]), []);
  assert.deepEqual(off('+2 fire resistant resilient hide', ['fire', 10]), [['fire', 10]]);
  assert.deepEqual(off('+1 leather armor', ['fire', 5]), [['fire', 5]]);
  const doc = resisting([['cold', 5]], '+1 cold-resistant leather armor');
  assert.deepEqual(applyStep(doc, step('unequip', { target: gearId(doc, gearOf(doc)[0]), item: LEATHER })).notes, ['cold resistance 5 came off with the armor']);
  assert.deepEqual(applyStep(doc, step('equip', { item: CHAIN, replaces: doc.stat_block.gear[0].lab_id, replaced: LEATHER })).notes, ['cold resistance 5 came off with the armor']);
  // A suit that gives as much back says nothing (vw1ud); one that gives less does.
  const swapped = (rune) => { const r = applyStep(doc, step('equip', { item: etched([rune, 'cold']), replaces: doc.stat_block.gear[0].lab_id, replaced: LEATHER })); return [rowsOf(r.doc), r.notes]; };
  assert.deepEqual(['Energy-Resistant', 'Energy-Resistant (Greater)'].map(swapped), [[[['cold', 5]], undefined], [[['cold', 10]], undefined]]);
  const ten = resisting([['cold', 10]], '+2 greater cold-resistant full plate');
  assert.deepEqual(Object.keys(applyStep(resisting([]), step('equip', { item: CHAIN }))), ['doc', 'status']);
  assert.deepEqual(applyStep(ten, step('equip', { item: etched(['Energy-Resistant', 'cold']), replaces: ten.stat_block.gear[0].lab_id, replaced: LEATHER })).notes, ['cold resistance 10 came off with the armor']);
  const up = (line, ...rows) => rowsOf(apply(resisting(rows, line), step('level', { by: 5, mode: 'move' })));
  assert.deepEqual([up('+1 cold-resistant leather armor', ['cold', 5]), up('+1 leather armor', ['cold', 5])].map((r) => r[0][1] > 5), [false, true], 'the armor\'s number keeps still when the level moves');
  assert.deepEqual(off("+2 greater resilient greater fire resistant raiment explorer's clothing"), []);
});

test('a swap takes the old suit\'s resistance off and puts the new one\'s on', () => {
  const swap = (doc, replaced, ...runes) => tagItems(apply(doc, step('equip', { item: etched(...runes), replaces: doc.stat_block.gear[0].lab_id, replaced })), '01SW');
  const on = putOn(resisting([['fire', 3]]), FIRE);
  assert.deepEqual(rowsOf(swap(on, CHAIN, ['Energy-Resistant', 'cold'])), [['cold', 5], ['fire', 3]]);
  assert.deepEqual(rowsOf(swap(on, CHAIN)), [['fire', 3]]);
  assert.deepEqual(rowsOf(swap(resisting([['cold', 5]], '+1 cold-resistant leather armor'), LEATHER, ['Energy-Resistant (Greater)', 'cold'])), [['cold', 10]]);
});

test('a rune\'s resistance doesn\'t follow the creature\'s level, and a changed one is the GM\'s', () => {
  const level = (doc, by) => apply(doc, step('level', { by, mode: 'move' }));
  const plain = resisting([['fire', 3], ['cold', 6]]);
  const on = putOn(plain, FIRE, ['Energy-Resistant (Greater)', 'acid']);
  const up = level(on, 5);
  const [[, fire], [, cold]] = rowsOf(level(plain, 5));
  assert.ok(fire > 3);
  assert.deepEqual(rowsOf(up), [['acid', 10], ['fire', Math.max(5, fire)], ['cold', cold]]);
  assert.deepEqual(rowsOf(offAgain(up)), [['fire', fire], ['cold', cold]]);
  assert.equal(up.stat_block.defense.hitpoints[0].resistances[0].lab_id, on.stat_block.defense.hitpoints[0].resistances[0].lab_id);
  const [pool] = on.stat_block.defense.hitpoints;
  const at = `/stat_block/defense/hitpoints/@${pool.lab_id}/resistances/@${pool.resistances[1].lab_id}/value`;
  assert.deepEqual(rowsOf(offAgain(apply(on, step('set', { target: at, value: 7 })))), [['fire', 7], ['cold', 6]]);
  // The mark: on every row the armor's type is on, whatever its number.
  assert.deepEqual(putOn(resisting([['fire', 8]]), FIRE).stat_block.defense.hitpoints[0].resistances[0].armor, { value: 5, was: 8 });
  assert.deepEqual(pool.resistances.map((r) => r.armor), [{ value: 10 }, { value: 5, was: 3 }, undefined]);
});

test('every tier of resilient and striking is named, and read back when the item comes off (tz2z9)', () => {
  const saves = (doc) => ['fort', 'ref', 'will'].map((k) => doc.stat_block.defense.saves[k].value);
  const before = resisting([]);
  before.stat_block.defense.saves = { fort: { value: 10 }, ref: { value: 11 }, will: { value: 12 } };
  for (const [tier, words] of [[1, 'resilient'], [2, 'greater resilient'], [3, 'major resilient'], [4, 'mythic resilient']]) {
    const mail = { ...CHAIN, stat_block: { ...CHAIN.stat_block, defense: { ...CHAIN.stat_block.defense, modifiers: [{ bonus_type: 'item', bonus_value: 1, subtype: 'ac' }, { bonus_type: 'item', bonus_value: tier, subtype: 'save' }] } } };
    const on = tagItems(apply(before, step('equip', { item: mail })), '01EQ');
    assert.deepEqual([gearOf(on), saves(on)], [[`+1 ${words} chain mail`], [10 + tier, 11 + tier, 12 + tier]]);
    assert.deepEqual(saves(offAgain(on)), [10, 11, 12]);
    const sword = { ...LONGSWORD, stat_block: { ...LONGSWORD.stat_block, offense: { weapon_modes: [{ subtype: 'melee', damage: [{ formula: `${tier + 1}d8`, dice_count: tier + 1, damage_type: 'slashing' }] }] } } };
    const armed = tagItems(apply(warrior(), step('equip', { item: sword })), '01EQ');
    const line = gearOf(armed).at(-1);
    assert.equal(line, `${words.replace('resilient', 'striking')} longsword`);
    assert.deepEqual(strikes(apply(armed, step('unequip', { target: gearId(armed, line), item: LONGSWORD }))), strikes(warrior()));
  }
});

test('resistance runes: a second suit, a line removed by hand, a borrowed row, a list that isn\'t one', () => {
  // The suit the engine wrote counts once the better one is off: its line's rune data has the type.
  const ids = { 'game-id': 'a'.repeat(32), 'game-obj': 'Equipment' };
  const mail = etched(FIRE);
  mail['game-id'] = 'b'.repeat(32);
  Object.assign(mail.stat_block.runes[0], ids);
  const on = tagItems(apply(resisting([]), step('equip', { item: mail })), '01EQ');
  on.stat_block.defense = resisting([]).stat_block.defense;
  on.stat_block.gear.push({ ...link('full plate', 9, 'Armor'), lab_id: 'plate' });
  const PLATE = armor('Full Plate', 9, 6, 0);
  const off = apply(on, step('unequip', { target: '/stat_block/gear/@plate', item: PLATE, worn: { [on.stat_block.gear[0].lab_id]: mail } }));
  assert.deepEqual(rowsOf(off), [['fire', 5]]);

  const left = putOn(resisting([['fire', 3]]), FIRE);
  left.stat_block.gear = [];
  assert.deepEqual(rowsOf(offAgain(putOn(left, FIRE))), [['fire', 3]]);

  const [row] = putOn(resisting([['fire', 3]]), FIRE).stat_block.defense.hitpoints[0].resistances;
  assert.equal('armor' in moveItem('/stat_block/defense/hitpoints/0/resistances', row, 5, 5).item, false);

  const odd = resisting([]);
  odd.stat_block.defense.hitpoints[0].resistances = 'fire 5';
  assert.equal(putOn(odd, FIRE).stat_block.defense.hitpoints[0].resistances, 'fire 5');
});
