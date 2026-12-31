import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diff } from '../src/index.js';
import { applyStep, damageWordsSpan, proseSpan, tagItems, untagItems } from '../pf2e/apply.js';

// A small Wolf-shaped creature (pfsrd2 schema 1.4), inline so the suite also runs under goja.
const wolf = () => ({
  name: 'Wolf',
  'game-id': 'wolf',
  stat_block: {
    name: 'Wolf',
    creature_type: { level: 1, size: 'Medium' },
    statistics: {
      str: 2, dex: 4, con: 1, int: -4, wis: 1, cha: -2,
      skills: [{ name: 'Athletics', value: 6 }, { name: 'Stealth', value: 10 }],
    },
    defense: {
      ac: { value: 15 },
      hitpoints: [{ hp: 24 }],
      saves: { fort: { value: 6 }, ref: { value: 9 }, will: { value: 5 } },
    },
    offense: {
      offensive_actions: [{
        name: 'Jaws',
        attack: { attack_type: 'melee', name: 'jaws', bonus: { bonuses: [9, 4, -1] }, damage: [{ formula: '1d6+2', damage_type: 'piercing' }, { effect: 'Knockdown' }] },
      }],
    },
  },
});
const base = () => tagItems(wolf(), 'base');
const step = (kind, params, id = '01STEP') => ({ kind, id, on: true, v: 1, params });
const bonus = (target, amount, extra = {}) => step('bonus', { target, amount, on: 'value', ...extra });
const STEALTH = '/stat_block/statistics/skills/@base.stealth.0/value';
const JAWS = '/stat_block/offense/offensive_actions/@base.jaws.0';
const apply = (doc, s) => {
  const r = applyStep(doc, s);
  assert.equal(r.status, 'applied', r.reason);
  return r.doc;
};
const changed = (before, after) => diff(before, after).map((op) => [op.op, op.path, op.value]);

test('tagItems gives each list item <origin>.<slug>.<nth>, leaves tagged items and plain arrays alone', () => {
  const doc = base();
  const skills = doc.stat_block.statistics.skills;
  assert.deepEqual(skills.map((s) => s.lab_id), ['base.athletics.0', 'base.stealth.0']);
  const jaws = doc.stat_block.offense.offensive_actions[0];
  assert.equal(jaws.lab_id, 'base.jaws.0');
  assert.deepEqual(jaws.attack.damage.map((c) => c.lab_id), ['base.piercing.0', 'base.knockdown.0'], 'nameless items slug their damage_type or effect');
  assert.deepEqual(jaws.attack.bonus.bonuses, [9, 4, -1], 'an array of plain values is not an item list');
  assert.deepEqual(tagItems(wolf(), 'base'), doc, 'the same doc and origin give the same ids');
  skills.push({ name: 'Stealth', value: 3 }, { name: 'Stealth Hunter!', value: 1 });
  const again = tagItems(doc, '01T');
  assert.deepEqual(again.stat_block.statistics.skills.map((s) => s.lab_id), ['base.athletics.0', 'base.stealth.0', '01T.stealth.0', '01T.stealth-hunter.0']);
  assert.equal(doc.stat_block.statistics.skills[2].lab_id, undefined, 'tagItems does not change its input');
  const odd = tagItems({ list: [{ value: 1 }, { type: 'Aura', effect: 'Fire', name: '' }, { name: '!!' }, { lab_id: 'x.item.0' }] }, 'x');
  assert.deepEqual(odd.list.map((i) => i.lab_id), ['x.item.1', 'x.fire.0', 'x.item.2', 'x.item.0'],
    'slug from the first string of name, damage_type, effect, type; else item; a taken id is skipped');
  assert.deepEqual(untagItems(again).stat_block.statistics.skills[0], { name: 'Athletics', value: 6 });
  assert.deepEqual(untagItems(base()), wolf(), 'an untouched creature comes back unchanged');
});

test('a value bonus is a delta on that one number', () => {
  const doc = base();
  const out = apply(doc, bonus(STEALTH, 5));
  assert.deepEqual(changed(doc, out), [['replace', '/stat_block/statistics/skills/1/value', 15]]);
  const raised = apply(doc, bonus(STEALTH, 2));
  assert.equal(apply(raised, bonus(STEALTH, 5)).stat_block.statistics.skills[1].value, 17);
  assert.equal(doc.stat_block.statistics.skills[1].value, 10, 'applyStep does not change its input');
});

test('a bonus on an attribute reaches every stat built on it', () => {
  const doc = base();
  const out = apply(doc, bonus('/stat_block/statistics/con', 1));
  assert.deepEqual(changed(doc, out), [
    ['replace', '/stat_block/statistics/con', 2],
    ['replace', '/stat_block/defense/hitpoints/0/hp', 25],
    ['replace', '/stat_block/defense/saves/fort/value', 7],
  ]);
  const str = apply(doc, bonus('/stat_block/statistics/str', 1));
  assert.deepEqual(str.stat_block.offense.offensive_actions[0].attack.bonus.bonuses, [10, 5, 0]);
  assert.equal(str.stat_block.offense.offensive_actions[0].attack.damage[0].formula, '1d6+3');
});

test('two bonuses on one number both count: a GM edit is not a typed bonus', () => {
  const once = apply(base(), bonus(STEALTH, 2));
  assert.equal(apply(once, bonus(STEALTH, 3)).stat_block.statistics.skills[1].value, 15);
});

test('a bonus on a number the converter does not model still adds', () => {
  const doc = base();
  doc.stat_block.defense.hardness = { value: 5 };
  assert.equal(apply(doc, bonus('/stat_block/defense/hardness/value', 2)).stat_block.defense.hardness.value, 7);
});

test('set writes things that are not sums, and keeps an item\'s lab_id', () => {
  const doc = base();
  const out = apply(doc, step('set', { target: `${JAWS}/attack/damage/@base.piercing.0/damage_type`, value: 'fire' }));
  assert.equal(out.stat_block.offense.offensive_actions[0].attack.damage[0].damage_type, 'fire');
  assert.equal(apply(doc, step('set', { target: '/name', value: 'Dire Wolf' })).name, 'Dire Wolf');
  assert.equal(apply(doc, step('set', { target: '/stat_block/creature_type/size', value: 'Large' })).stat_block.creature_type.size, 'Large');
  const notes = apply(doc, step('set', { target: '/stat_block/defense/ac/notes', value: ['with shield raised'] }));
  assert.deepEqual(notes.stat_block.defense.ac.notes, ['with shield raised'], 'set may add a key to an object');
  const swapped = apply(doc, step('set', { target: JAWS, value: { name: 'Bite' } }));
  assert.deepEqual(swapped.stat_block.offense.offensive_actions[0], { name: 'Bite', lab_id: 'base.jaws.0' });
});

test('set copies its value, and a target may escape / and ~', () => {
  const value = { name: 'Bite' };
  const out = apply(base(), step('set', { target: JAWS, value }));
  value.name = 'changed';
  assert.equal(out.stat_block.offense.offensive_actions[0].name, 'Bite');
  const extra = { x: 1 };
  const plain = apply(base(), step('set', { target: '/stat_block/defense/ac/extra', value: extra }));
  extra.x = 2;
  assert.equal(plain.stat_block.defense.ac.extra.x, 1, 'a value set outside an item is copied too');
  const doc = base();
  doc.stat_block['a/b~c'] = { value: 1 };
  assert.equal(apply(doc, bonus('/stat_block/a~1b~0c/value', 2)).stat_block['a/b~c'].value, 3);
});

test('set on a number the engine models moves what is built on it', () => {
  const out = apply(base(), step('set', { target: '/stat_block/statistics/con', value: 3 }));
  assert.deepEqual([out.stat_block.statistics.con, out.stat_block.defense.hitpoints[0].hp, out.stat_block.defense.saves.fort.value], [3, 26, 8]);
  const ac = apply(base(), step('set', { target: '/stat_block/defense/ac/value', value: 20 }));
  assert.equal(ac.stat_block.defense.ac.value, 20, 'a set lands as typed, not on top of Dex');
  assert.equal(apply(ac, bonus('/stat_block/statistics/dex', 1)).stat_block.defense.ac.value, 21, 'and Dex still moves it');
});

test('a missing target waits with a reason, and applies again when it is back', () => {
  const doc = base();
  const gone = structuredCloneish(doc);
  gone.stat_block.offense.offensive_actions = [];
  const s = bonus(`${JAWS}/attack/bonus/bonuses/0`, 1);
  const r = applyStep(gone, s);
  assert.deepEqual(r, { status: 'waiting', reason: 'Jaws: no longer on the creature' });
  assert.deepEqual(apply(doc, s).stat_block.offense.offensive_actions[0].attack.bonus.bonuses, [10, 5, 0]);
  assert.deepEqual(applyStep(doc, bonus('/stat_block/defense/hardness/value', 1)),
    { status: 'waiting', reason: '/stat_block/defense/hardness/value is not on the creature' });
  assert.deepEqual(applyStep(doc, bonus('/stat_block/extra/@01ABC.fire-aura.0/value', 1)),
    { status: 'waiting', reason: 'Fire aura: no longer on the creature' }, 'a whole missing section still names the item');
  assert.deepEqual(applyStep(doc, bonus(`${JAWS}/attack/nope/value`, 1)),
    { status: 'waiting', reason: `${JAWS}/attack/nope/value is not on the creature` }, 'an item before the gap is there, so it is not blamed');
  assert.deepEqual(applyStep(doc, bonus('/stat_block/defense/hardness', 1)),
    { status: 'waiting', reason: '/stat_block/defense/hardness is not on the creature' }, 'a missing last key waits too');
  assert.deepEqual(applyStep(doc, bonus(`${JAWS}/attack/bonus/bonuses/3`, 1)),
    { status: 'waiting', reason: `${JAWS}/attack/bonus/bonuses/3 is not on the creature` });
  assert.deepEqual(applyStep(doc, step('set', { target: `${JAWS}/attack/bonus/bonuses/3`, value: 1 })),
    { status: 'waiting', reason: `${JAWS}/attack/bonus/bonuses/3 is not on the creature` }, 'a set past the end waits, it does not grow the list');
  assert.deepEqual(applyStep(gone, step('set', { target: '/stat_block/offense/offensive_actions/@01T.fire-aura.0/name', value: 'x' })),
    { status: 'waiting', reason: 'Fire aura: no longer on the creature' });
});

test('a step that cannot apply fails with a reason, without throwing', () => {
  const doc = base();
  const cases = [
    [bonus('/name', 1), /\/name is not a number/],
    [step('dance', {}), /unknown step kind dance/],
    [bonus('/stat_block/statistics/skills/1/value', 1), /use the item's lab id/],
    [bonus('stat_block/name', 1), /target must be a JSON Pointer/],
    [bonus(STEALTH, '5'), /bonus amount must be a number/],
    [bonus(STEALTH, 1, { on: 'sometimes' }), /bonus on must be value or roll/],
    [step('set', { target: '/stat_block/statistics/con', value: 'high' }), /\/stat_block\/statistics\/con is a number/],
    [{ ...bonus(STEALTH, 1), v: 2 }, /step version 2 is not supported/],
    [step('bonus', undefined), /target must be a JSON Pointer, got undefined/],
    [bonus(`${JAWS}/attack/bonus/bonuses/@x`, 1), /names an item, but this list holds plain values/],
    [bonus(`${JAWS}/attack/bonus/bonuses/first`, 1), /first is not a position/],
    [step('set', { target: '/name/first', value: 'x' }), /\/name holds no fields/],
    [step('set', { target: '/name' }), /set needs a value/],
    [step('set', { target: JAWS, value: 'Bite' }), /is an item; set it to an object/],
    [step('set', { target: '/__proto__', value: { polluted: true } }), /__proto__ is not a field/],
    [step('set', { target: '/stat_block/__proto__/x', value: 1 }), /__proto__ is not a field/],
  ];
  for (const [s, re] of cases) {
    const r = applyStep(doc, s);
    assert.equal(r.status, 'failed', JSON.stringify(s));
    assert.match(r.reason, re);
    assert.equal(r.doc, undefined);
  }
});

test('a roll bonus keeps the value and adds its note to the value\'s modifiers', () => {
  const doc = base();
  const out = apply(doc, bonus(STEALTH, 1, { on: 'roll', note: '+1 vs. magic' }));
  assert.equal(out.stat_block.statistics.skills[1].value, 10);
  assert.deepEqual(out.stat_block.statistics.skills[1].modifiers, [{ name: '+1 vs. magic', type: 'stat_block_section', subtype: 'modifier' }]);
  const plain = apply(out, bonus(STEALTH, 2, { on: 'roll' }));
  const minus = apply(plain, bonus(STEALTH, -1, { on: 'roll', note: '' }));
  assert.deepEqual(minus.stat_block.statistics.skills[1].modifiers.map((m) => m.name), ['+1 vs. magic', '+2', '-1']);
});

function structuredCloneish(v) {
  return JSON.parse(JSON.stringify(v));
}

// The wolf with speeds and a breath ability whose sentence repeats its numbers.
const breather = (text, saves = [41], damage = ['13d10'], effect) => {
  const doc = wolf();
  doc.stat_block.offense.speed = { movement: [{ movement_type: 'walk', name: '35 feet', subtype: 'speed', value: 35 }, { movement_type: 'fly', name: 'fly 125 feet', subtype: 'speed', value: 125 }] };
  doc.stat_block.offense.offensive_actions.push({ name: 'Breath', ability: {
    name: 'Breath', subtype: 'ability', text, ...(effect ? { effect } : {}),
    saving_throw: saves.map((dc) => ({ basic: true, dc, save_type: 'Will', subtype: 'save_dc', text: `DC ${dc} basic Will save` })),
    damage: damage.map((formula) => ({ damage_type: 'spirit', formula, subtype: 'attack_damage' })),
  } });
  return tagItems(doc, 'base');
};
const BREATH = '/stat_block/offense/offensive_actions/@base.breath.0/ability';
const ability = (doc) => doc.stat_block.offense.offensive_actions[1].ability;

test('a value bonus on a damage formula adds to its flat part, and stacks with Strength', () => {
  const doc = base();
  const F = `${JAWS}/attack/damage/@base.piercing.0/formula`;
  const formula = (d) => d.stat_block.offense.offensive_actions[0].attack.damage[0].formula;
  assert.equal(formula(apply(doc, bonus(F, 2))), '1d6+4');
  assert.equal(formula(apply(doc, bonus(F, -2))), '1d6', 'a flat of 0 drops its sign part');
  assert.equal(formula(apply(doc, bonus(F, -3))), '1d6-1');
  assert.equal(formula(apply(apply(doc, bonus(F, 2)), bonus('/stat_block/statistics/str', 1))), '1d6+5', 'Strength still moves it');
  const plain = breather('It deals 1d4 damage.', [20], ['1d4']);
  const D = `${BREATH}/damage/@base.spirit.0/formula`;
  assert.equal(ability(apply(plain, bonus(D, 1))).damage[0].formula, '1d4+1');
  const flat = breather('It deals 3 damage.', [20], ['3']);
  assert.equal(ability(apply(flat, bonus(D, 1))).damage[0].formula, '4');
  const odd = breather('x', [20], ['1d6 plus 1d4']);
  assert.deepEqual(applyStep(odd, bonus(D, 1)), { status: 'failed', reason: `${D}: 1d6 plus 1d4 is not dice and/or a number` });
  assert.equal(applyStep(doc, bonus(F, 1, { on: 'roll' })).status, 'failed', 'a roll note still needs a number');
});

test('a speed\'s name follows its value', () => {
  const doc = breather('x');
  const speed = (d) => d.stat_block.offense.speed.movement.map((m) => [m.name, m.value]);
  assert.deepEqual(speed(apply(doc, bonus('/stat_block/offense/speed/movement/@base.fly-125-feet.0/value', 10))), [['35 feet', 35], ['fly 135 feet', 135]]);
  assert.deepEqual(speed(apply(doc, step('set', { target: '/stat_block/offense/speed/movement/@base.35-feet.0/value', value: 5 }))), [['5 feet', 5], ['fly 125 feet', 125]]);
  const WALK = '/stat_block/offense/speed/movement/@base.35-feet.0/value';
  const walk = (d) => d.stat_block.offense.speed.movement[0].value;
  // An edit sets the number: the 5-foot floor is for penalties only.
  assert.deepEqual([bonus(WALK, -35), bonus(WALK, -32), step('set', { target: WALK, value: 0 })].map((s) => walk(apply(doc, s))), [0, 3, 0]);
});

test('a DC or damage change follows into the save\'s text and the ability\'s sentence', () => {
  const doc = breather('It deals 13d10 spirit damage (DC 41 basic Will save); DC 410 and 113d10 are not it. Again DC 41.', [41], ['13d10'], 'Recharge 1d4 rounds.');
  const DC = `${BREATH}/saving_throw/@base.item.0/dc`;
  const D = `${BREATH}/damage/@base.spirit.0/formula`;
  const up = ability(apply(doc, bonus(DC, 2)));
  assert.equal(up.saving_throw[0].dc, 43);
  assert.equal(up.saving_throw[0].text, 'DC 43 basic Will save');
  assert.equal(up.text, 'It deals 13d10 spirit damage (DC 43 basic Will save); DC 410 and 113d10 are not it. Again DC 43.', 'every whole DC 41');
  const big = ability(apply(doc, step('set', { target: D, value: '14d10' })));
  assert.equal(big.text, 'It deals 14d10 spirit damage (DC 41 basic Will save); DC 410 and 113d10 are not it. Again DC 41.');
  assert.equal(big.effect, 'Recharge 1d4 rounds.');
  assert.equal(ability(apply(doc, bonus(D, 5))).text.slice(0, 22), 'It deals 13d10+5 spiri');
});

test('ability prose is left alone where the old number is ambiguous', () => {
  const two = breather('DC 30 Reflex, then DC 30 Will.', [30, 30]);
  const DC = `${BREATH}/saving_throw/@base.item.0/dc`;
  const out = ability(apply(two, bonus(DC, 1)));
  assert.equal(out.text, 'DC 30 Reflex, then DC 30 Will.', 'another save still has DC 30');
  assert.equal(out.saving_throw[0].text, 'DC 31 basic Will save', 'the save\'s own text still follows');
  const twice = breather('Deals 1d4 damage, then again 1d4 damage.', [20], ['1d4']);
  const D = `${BREATH}/damage/@base.spirit.0/formula`;
  assert.equal(ability(apply(twice, bonus(D, 1))).text, 'Deals 1d4 damage, then again 1d4 damage.', 'damage said twice is left alone');
  const shared = breather('Deals 2d6 and 2d6.', [20], ['2d6', '2d6']);
  assert.equal(ability(apply(shared, bonus(D, 1))).text, 'Deals 2d6 and 2d6.');
});

test('proseSpan finds the one place an ability states a save\'s DC or a damage formula', () => {
  const a = ability(breather('Deals 13d10 spirit damage (DC 41 basic Will save).', [41], ['13d10'], 'Then DC 9.'));
  assert.deepEqual(proseSpan(a, a.saving_throw[0]), { field: 'text', start: 27, end: 32 });
  assert.equal(a.text.slice(27, 32), 'DC 41');
  assert.deepEqual(proseSpan(a, a.damage[0]), { field: 'text', start: 6, end: 11 });
  const eff = ability(breather('Breathes.', [41], ['13d10'], 'Deals 13d10 (DC 41).'));
  assert.deepEqual(proseSpan(eff, eff.saving_throw[0]), { field: 'effect', start: 13, end: 18 });
  const said2 = ability(breather('DC 41 now, DC 41 later.'));
  assert.equal(proseSpan(said2, said2.saving_throw[0]), null, 'said twice');
  const engulf = ability(breather('DC 33, 2d10 bludgeoning, Escape DC 33, Rupture 25', [33]));
  assert.deepEqual(proseSpan(engulf, engulf.saving_throw[0]), { field: 'text', start: 0, end: 5 }, 'an Escape DC is not the save');
  const shared = ability(breather('DC 30 only once.', [30, 30]));
  assert.equal(proseSpan(shared, shared.saving_throw[0]), null, 'another save shares it');
  const none = ability(breather('No numbers. DC 410.'));
  assert.equal(proseSpan(none, none.saving_throw[0]), null);
  assert.equal(proseSpan(none, { effect: 'Knockdown' }), null);
  assert.equal(proseSpan(undefined, none.saving_throw[0]), null);
  assert.equal(none.lab_id, undefined, 'nothing is stored on the creature');
});

test('formula and prose edge cases: signs, effect, longer numbers, non-abilities and bad amounts', () => {
  const minus = breather('x', [20], ['1d6-2']);
  const D = `${BREATH}/damage/@base.spirit.0/formula`;
  assert.equal(ability(apply(minus, bonus(D, 1))).damage[0].formula, '1d6-1');
  assert.equal(ability(apply(breather('x', [20], ['-3']), bonus(D, 1))).damage[0].formula, '-2');
  for (const amount of [0.5, 1e21]) assert.deepEqual(applyStep(minus, bonus(D, amount)), { status: 'failed', reason: `a bonus on a formula must be a whole number, got ${amount}` });
  const signs = ability(breather('Deals 2d6+1, 2d6-1, then 2d6 fire.', [20], ['2d6']));
  assert.deepEqual(proseSpan(signs, signs.damage[0]), { field: 'text', start: 25, end: 28 });
  assert.equal(proseSpan(signs, { formula: '' }), null);
  const eff = breather('Breathes.', [99], ['13d10'], 'DC 99 Will; on a failure, DC 99 again.');
  const DC = `${BREATH}/saving_throw/@base.item.0/dc`;
  assert.equal(ability(apply(eff, bonus(DC, 1))).effect, 'DC 100 Will; on a failure, DC 100 again.', 'effect follows, and a longer number keeps both');
  const attack = base();
  attack.stat_block.offense.offensive_actions[0].attack.text = 'Bites for 1d6+2.';
  const out = apply(attack, bonus(`${JAWS}/attack/damage/@base.piercing.0/formula`, 1));
  assert.equal(out.stat_block.offense.offensive_actions[0].attack.text, 'Bites for 1d6+2.', 'only an ability\'s prose follows');
});

test('two saves sharing a DC: the sentence is left alone whichever is changed first', () => {
  const two = breather('DC 41 Reflex, DC 41 Will.', [41, 41]);
  const [A, B] = ['@base.item.0', '@base.item.1'].map((id) => `${BREATH}/saving_throw/${id}/dc`);
  const set = (t, value) => step('set', { target: t, value });
  const ab = ability(apply(apply(two, set(A, 43)), set(B, 50)));
  const ba = ability(apply(apply(two, set(B, 50)), set(A, 43)));
  assert.equal(ab.text, 'DC 41 Reflex, DC 41 Will.');
  assert.deepEqual(ba, ab);
  const near = breather('DC 41 Reflex, DC 43 Will.', [41, 43]);
  const rw = ability(apply(apply(near, set(A, 43)), set(B, 50)));
  const wr = ability(apply(apply(near, set(B, 50)), set(A, 43)));
  assert.equal(rw.text, 'DC 43 Reflex, DC 43 Will.', 'Reflex follows onto Will\'s DC; whose the second is can\'t be told then, so Will is left: stale, never wrong');
  assert.equal(wr.text, 'DC 43 Reflex, DC 50 Will.');
  const bare = breather('DC 41 Reflex.', [41]);
  ability(bare).saving_throw.push({ lab_id: 'base.item.9', save_type: 'Will', text: 'see below' });
  assert.equal(ability(apply(bare, bonus(A, 2))).text, 'DC 43 Reflex.', 'a sibling with no DC does not block it');
  const odd = breather('Deals undefined damage.', [20], [null]);
  assert.equal(ability(apply(odd, set(`${BREATH}/damage/@base.spirit.0/formula`, { dice: 2 }))).text, 'Deals undefined damage.', 'no formula before or after: the prose is left');
  // o3q0.1: only one side has a formula. follow() returns early on a type change (null -> string, string -> object), so
  // these never reach its 'from === undefined || to === undefined' guard; they pin that the prose is left either way.
  assert.equal(ability(apply(odd, set(`${BREATH}/damage/@base.spirit.0/formula`, '2d6'))).text, 'Deals undefined damage.', 'no formula before: the prose is left');
  const plain = breather('Deals 2d6 damage.', [20], ['2d6']);
  assert.equal(ability(apply(plain, set(`${BREATH}/damage/@base.spirit.0/formula`, { dice: 2 }))).text, 'Deals 2d6 damage.', 'no formula after: the prose is left');
  const apart = breather('DC 41 Reflex, DC 45 Will.', [41, 45]);
  assert.equal(ability(apply(apart, set(A, 43))).text, 'DC 43 Reflex, DC 45 Will.', 'saves with their own DCs still follow');
});

const level = (by, mode) => step('level', { by, mode });

test('level keep changes only the level, at any level', () => {
  const doc = base();
  assert.deepEqual(changed(doc, apply(doc, level(2, 'keep'))), [['replace', '/stat_block/creature_type/level', 3]]);
  assert.equal(apply(doc, level(40, 'keep')).stat_block.creature_type.level, 41, 'a typed level is never refused');
  assert.deepEqual(doc, base(), 'the input is unchanged');
});

test('level move moves each number by its nearest GM Core column, once', () => {
  const doc = base();
  const out = apply(doc, level(2, 'move'));
  // Each comment: the number's column, and that column's table cells at levels 1 and 3.
  assert.deepEqual(changed(doc, out).sort(), [
    ['replace', '/stat_block/creature_type/level', 3],
    ['replace', '/stat_block/defense/ac/value', 18], // moderate 15 -> 18
    ['replace', '/stat_block/defense/hitpoints/0/hp', 55], // high 25 -> 56
    ['replace', '/stat_block/defense/saves/fort/value', 8], // moderate 7 -> 9
    ['replace', '/stat_block/defense/saves/ref/value', 11], // high 10 -> 12
    ['replace', '/stat_block/defense/saves/will/value', 7], // low 4 -> 6
    ['replace', '/stat_block/offense/offensive_actions/0/attack/bonus/bonuses/0', 12], // high 9 -> 12; later attacks move with it
    ['replace', '/stat_block/offense/offensive_actions/0/attack/bonus/bonuses/1', 7],
    ['replace', '/stat_block/offense/offensive_actions/0/attack/bonus/bonuses/2', 2],
    ['replace', '/stat_block/offense/offensive_actions/0/attack/damage/0/formula', '1d6+8'], // average 5.5 ties high and moderate: high, 6 -> 12
    ['replace', '/stat_block/statistics/skills/0/value', 9], // moderate 6 -> 9
    ['replace', '/stat_block/statistics/skills/1/value', 13], // extreme 10 -> 13
  ].sort());
  assert.equal(out.stat_block.statistics.str, 2, 'attributes stay');
  assert.deepEqual(changed(out, apply(out, level(-2, 'move'))).length, 12, 'moving back changes the same numbers');
});

test('level move reads the column from a GM edit, keeps the edit, and prose follows', () => {
  const edited = apply(base(), step('set', { target: '/stat_block/defense/ac/value', value: 19 })); // extreme at level 1
  assert.equal(apply(edited, level(2, 'move')).stat_block.defense.ac.value, 22, 'extreme 19 -> 22, from the edited number');
  const doc = breather('Deals 13d10 (DC 41 basic Will save).', [41]);
  doc.stat_block.offense.offensive_actions.push({ name: 'Arcane Innate Spells', spells: { saving_throw: { dc: 17, subtype: 'save_dc', text: 'DC 17' }, spell_attack: 9 } });
  const out = apply(doc, level(2, 'move'));
  const breath = ability(out);
  assert.equal(breath.saving_throw[0].dc, 44, 'an ability DC moves on the spell DC table: extreme 20 -> 23');
  assert.equal(breath.saving_throw[0].text, 'DC 44 basic Will save');
  assert.equal(breath.text, 'Deals 13d10 (DC 44 basic Will save).', 'ability damage does not move; its DC does');
  assert.deepEqual(out.stat_block.offense.offensive_actions[2].spells, { saving_throw: { dc: 20, subtype: 'save_dc', text: 'DC 20' }, spell_attack: 12 });
  assert.deepEqual(out.stat_block.offense.speed, doc.stat_block.offense.speed, 'speeds stay');
});

test('level step failures', () => {
  const doc = base();
  const reason = (s, d = doc) => { const r = applyStep(d, s); assert.equal(r.status, 'failed'); assert.equal(r.doc, undefined); return r.reason; };
  for (const by of [0, 1.5, '2', undefined]) assert.match(reason(level(by, 'keep')), /whole number other than 0/);
  assert.match(reason(level(1, 'up')), /keep or move/);
  assert.match(reason(step('level', null)), /whole number/);
  assert.match(reason(level(24, 'move')), /level 25 can't move/);
  assert.match(reason(level(-3, 'move')), /level -2 can't move/);
  const high = apply(doc, level(30, 'keep'));
  assert.match(reason(level(-1, 'move'), high), /level 31 can't move/);
  const none = base();
  delete none.stat_block.creature_type.level;
  assert.match(reason(level(1, 'keep'), none), /no level/);
});

test('level move: every ability DC, Perception, a Strike\'s columns, an unreadable formula, the table edges', () => {
  const doc = wolf();
  const sb = doc.stat_block;
  const dc = (n) => ({ name: 'Aura', subtype: 'ability', saving_throw: [{ dc: n, subtype: 'save_dc', text: `DC ${n}` }] });
  sb.defense.automatic_abilities = [dc(17)]; // high 17 -> 20
  sb.defense.reactive_abilities = [dc(14)]; // moderate 14 -> 17
  sb.interaction_abilities = [dc(20)]; // extreme 20 -> 23
  sb.senses = { perception: { value: 7 } }; // moderate 7 -> 9
  // Persistent damage is left out of the average (5.5: high 6 -> 12, not 9: extreme 8 -> 15), and the main formula is the first one.
  sb.offense.offensive_actions[0].attack.damage = [{ effect: 'Grab' }, { formula: '1d6+2', damage_type: 'piercing' }, { formula: '1d6', damage_type: 'bleed', persistent: true }];
  sb.offense.offensive_actions.push({ name: 'Odd', attack: { attack_type: 'melee', name: 'odd', bonus: { bonuses: [9] }, damage: [{ formula: '2d6 plus 1d4', damage_type: 'fire' }] } });
  const out = apply(tagItems(doc, 'base'), level(2, 'move')).stat_block;
  assert.deepEqual([out.defense.automatic_abilities, out.defense.reactive_abilities, out.interaction_abilities].map(([a]) => a.saving_throw[0].text), ['DC 20', 'DC 17', 'DC 23']);
  assert.equal(out.senses.perception.value, 9);
  assert.deepEqual(out.offense.offensive_actions[0].attack.damage.map((c) => c.formula), [undefined, '1d6+8', '1d6']);
  assert.equal(out.offense.offensive_actions[1].attack.damage[0].formula, '2d6 plus 1d4', 'a formula addFlat can\'t read keeps its number');

  const four = wolf();
  four.stat_block.creature_type.level = 4;
  four.stat_block.offense.offensive_actions[0].attack.bonus.bonuses = [16, 9];
  assert.deepEqual(apply(four, level(1, 'move')).stat_block.offense.offensive_actions[0].attack.bonus.bonuses, [17, 10],
    'a later attack takes the first\'s column (extreme +1), not its own (low +2)');
  four.stat_block.offense.offensive_actions[0].attack.bonus.bonuses = ['+16', 9];
  assert.deepEqual(apply(four, level(1, 'move')).stat_block.offense.offensive_actions[0].attack.bonus.bonuses, ['+16', 9],
    'a non-number first bonus leaves the later attacks alone');
  const edge = (from, by) => { const d = wolf(); d.stat_block.creature_type.level = from; return apply(d, level(by, 'move')).stat_block.creature_type.level; };
  assert.equal(edge(0, -1), -1);
  assert.equal(edge(23, 1), 24);
  assert.equal(edge(-1, 25), 24);
  const three = wolf();
  three.stat_block.creature_type.level = 3;
  three.stat_block.statistics.skills[0].value = 4; // low column, table cells 6 at level 3 and 7.5 at level 4: +1.5
  const up = apply(three, level(1, 'move'));
  assert.equal(up.stat_block.statistics.skills[0].value, 6, 'a half delta rounds away from zero');
  assert.equal(apply(up, level(-1, 'move')).stat_block.statistics.skills[0].value, 4, 'and back down');
});

test('a changed DC follows into every prose field of its ability: degrees of success and affliction stages', () => {
  const doc = wolf();
  doc.stat_block.offense.offensive_actions.push({ name: 'Rotting Curse', ability: {
    name: 'Rotting Curse', subtype: 'ability', ability_type: 'affliction', text: 'Saving Throw DC 32 Fortitude.',
    failure: 'The target must attempt a DC 32 save again.',
    saving_throw: [{ dc: 32, save_type: 'Fort', subtype: 'save_dc', text: 'DC 32 Fortitude' }],
    stages: [{ name: 'Stage 1', text: 'drained 1 (1 day)' }, { name: 'Stage 2', text: 'creatures within 30 feet must succeed at a DC 32 Fortitude save or become sickened 1' }],
  } });
  const cursed = tagItems(doc, 'base');
  const CURSE = '/stat_block/offense/offensive_actions/@base.rotting-curse.0/ability';
  const out = apply(cursed, bonus(`${CURSE}/saving_throw/@base.item.0/dc`, 1)).stat_block.offense.offensive_actions[1].ability;
  assert.equal(out.text, 'Saving Throw DC 33 Fortitude.');
  assert.equal(out.failure, 'The target must attempt a DC 33 save again.');
  assert.deepEqual(out.stages.map((s) => s.text), ['drained 1 (1 day)', 'creatures within 30 feet must succeed at a DC 33 Fortitude save or become sickened 1']);
  const ability = cursed.stat_block.offense.offensive_actions[1].ability;
  assert.deepEqual(proseSpan(ability, ability.saving_throw[0]), { field: 'text', start: 13, end: 18 }, 'proseSpan still reads only the sentence');
});

test('every degree of success follows, an Escape DC too; siblings and damage are read across all the prose', () => {
  const make = (extra) => {
    const doc = wolf();
    doc.stat_block.offense.offensive_actions.push({ name: 'Cold', ability: {
      name: 'Cold', subtype: 'ability', saving_throw: [{ dc: 32, subtype: 'save_dc', text: 'DC 32' }], damage: [{ damage_type: 'cold', formula: '2d6' }], ...extra,
    } });
    return tagItems(doc, 'base');
  };
  const COLD = '/stat_block/offense/offensive_actions/@base.cold.0/ability';
  const cold = (d) => d.stat_block.offense.offensive_actions[1].ability;
  const DC = `${COLD}/saving_throw/@base.item.0/dc`;
  const degrees = { critical_success: 'Unaffected by DC 32.', success: 'Half; DC 32.', failure: 'Full.', critical_failure: 'It\'s immobilized (Escape DC 32).' };
  assert.deepEqual(
    (({ critical_success, success, failure, critical_failure }) => ({ critical_success, success, failure, critical_failure }))(cold(apply(make(degrees), bonus(DC, 1)))),
    { critical_success: 'Unaffected by DC 33.', success: 'Half; DC 33.', failure: 'Full.', critical_failure: 'It\'s immobilized (Escape DC 33).' });

  const two = make({ text: 'DC 32 Reflex.', stages: [{ text: 'then a DC 25 Will save' }] });
  cold(two).saving_throw.push({ dc: 25, subtype: 'save_dc', text: 'DC 25', lab_id: 'base.item.9' });
  assert.equal(cold(apply(two, bonus(DC, 1))).text, 'DC 33 Reflex.', 'a sibling stated only in a stage is still stated');

  const F = `${COLD}/damage/@base.cold.0/formula`;
  const set = (t, value) => step('set', { target: t, value });
  assert.equal(cold(apply(make({ stages: [{ text: 'takes 2d6 cold' }] }), set(F, '3d6'))).stages[0].text, 'takes 3d6 cold', 'damage follows into a stage');
  const twice = cold(apply(make({ text: 'Deals 2d6.', failure: 'Takes 2d6 again.' }), set(F, '3d6')));
  assert.deepEqual([twice.text, twice.failure], ['Deals 2d6.', 'Takes 2d6 again.'], 'said twice across the prose: left alone');
});

test('level move leaves a flat check DC alone; a GM can still change it (h1hn.27)', () => {
  const doc = wolf();
  // Trimmed from the Lich's Steady Spellcasting.
  doc.stat_block.defense.reactive_abilities = [{
    name: 'Steady Spellcasting', subtype: 'ability', text: 'If a reaction would disrupt its spellcasting action, it attempts a DC 15 flat check.',
    saving_throw: [{ dc: 15, save_type: 'Flat Check', subtype: 'save_dc', text: 'DC 15 flat check' }, { dc: 14, save_type: 'Will', subtype: 'save_dc', text: 'DC 14 Will' }],
  }];
  const tagged = tagItems(doc, 'base');
  const ability = (d) => d.stat_block.defense.reactive_abilities[0];
  const moved = ability(apply(tagged, level(2, 'move')));
  assert.deepEqual(moved.saving_throw.map((s) => s.dc), [15, 17], 'the flat check stays; a real save beside it still moves');
  assert.match(moved.text, /DC 15 flat check/);
  const id = ability(tagged).saving_throw[0].lab_id;
  assert.equal(ability(apply(tagged, step('set', { target: `/stat_block/defense/reactive_abilities/@${ability(tagged).lab_id}/saving_throw/@${id}/dc`, value: 11 }))).saving_throw[0].dc, 11);
});

// A creature_type as pfsrd2 prints it: its traits again as size, rarity, alignment and creature_types.
const typed = () => {
  const doc = wolf();
  const t = (name, cls) => ({ name, classes: [cls], type: 'trait' });
  doc.stat_block.creature_type = {
    level: 1, size: 'Medium', rarity: 'Uncommon', alignment: 'Chaotic Evil', creature_types: ['Undead'],
    traits: [t('Uncommon', 'uncommon'), t('Chaotic', 'alignment'), t('Evil', 'alignment'), t('Medium', 'size'), t('Undead', 'creature_type')],
  };
  return tagItems(doc, 'base');
};
const TRAITS = '/stat_block/creature_type/traits';

test('remove takes out a list item; one already gone waits, anything else fails', () => {
  const doc = base();
  const out = apply(doc, step('remove', { target: JAWS }));
  assert.deepEqual(changed(doc, out), [['remove', '/stat_block/offense/offensive_actions/0', undefined]]);
  assert.deepEqual(applyStep(out, step('remove', { target: JAWS })), { status: 'waiting', reason: 'Jaws: no longer on the creature' });
  for (const target of ['/stat_block/defense/ac', `${JAWS}/name`, `${JAWS}/attack/bonus/bonuses/0`, '/stat_block/statistics/skills/0']) {
    const r = applyStep(doc, step('remove', { target }));
    assert.equal(r.status, 'failed', target);
  }
});

test('add appends a copy of the item with lab_ids from the step id, the same on every replay', () => {
  const doc = base();
  doc.stat_block.offense.speed = {}; // no movement list yet: add makes one
  const item = { name: 'Swim', value: 20, lab_id: 'stale', modifiers: [{ name: 'only in water' }] };
  const s = step('add', { section: '/stat_block/offense/speed/movement', item }, '01ADD');
  const out = apply(doc, s);
  assert.deepEqual(out.stat_block.offense.speed.movement, [{ name: 'Swim', value: 20, lab_id: '01ADD.swim.0', modifiers: [{ name: 'only in water', lab_id: '01ADD.only-in-water.0' }] }]);
  assert.deepEqual(applyStep(doc, s).doc, out, 'replay');
  assert.equal(item.lab_id, 'stale', 'the step\'s item is not changed');
  const two = apply(out, step('add', { section: '/stat_block/offense/offensive_actions', item: { name: 'Howl' } }, '01HOWL'));
  assert.deepEqual(two.stat_block.offense.offensive_actions.map((a) => a.lab_id), ['base.jaws.0', '01HOWL.howl.0'], 'at the end');
  assert.deepEqual(applyStep(doc, step('add', { section: '/stat_block/defense/hitpoints/@base.gone.0/resistances', item: { name: 'fire' } })),
    { status: 'waiting', reason: 'Gone: no longer on the creature' });
  const fails = [
    [{ section: '/stat_block/defense/ac', item: { name: 'x' } }, /is not a list/],
    [{ section: `${JAWS}/attack/bonus/bonuses`, item: { name: 'x' } }, /holds plain values/],
    [{ section: JAWS, item: { name: 'x' } }, /add takes a list, not a list item/],
    [{ section: '/stat_block/offense/offensive_actions', item: 'Howl' }, /needs an item/],
  ];
  for (const [params, re] of fails) assert.match(applyStep(doc, step('add', params)).reason, re);
});

test('size, rarity and alignment follow the traits, and removing a creature type drops it from creature_types', () => {
  const doc = typed();
  const ct = (d) => { const { size, rarity, alignment, creature_types } = d.stat_block.creature_type; return { size, rarity, alignment, creature_types }; };
  const large = apply(doc, step('set', { target: `${TRAITS}/@base.medium.0`, value: { name: 'Large', classes: ['size'], type: 'trait' } }));
  assert.equal(ct(large).size, 'Large');
  const common = apply(doc, step('remove', { target: `${TRAITS}/@base.uncommon.0` }));
  assert.equal(ct(common).rarity, 'Common');
  const rare = apply(common, step('add', { section: TRAITS, item: { name: 'Rare', classes: ['rare'], type: 'trait' } }));
  assert.equal(ct(rare).rarity, 'Rare');
  const neutral = apply(doc, step('remove', { target: `${TRAITS}/@base.chaotic.0` }));
  assert.equal(ct(neutral).alignment, 'Evil');
  const none = apply(neutral, step('remove', { target: `${TRAITS}/@base.evil.0` }));
  assert.equal('alignment' in none.stat_block.creature_type, false, 'no alignment traits, no alignment');
  const living = apply(doc, step('remove', { target: `${TRAITS}/@base.undead.0` }));
  assert.deepEqual(ct(living).creature_types, []);
  // creature_types matches by name in any case and keeps what isn't a name; a malformed trait is skipped.
  const odd = typed();
  odd.stat_block.creature_type.creature_types = ['UNDEAD', 7, 'Beast'];
  odd.stat_block.creature_type.traits.unshift(null, { classes: ['size'], type: 'trait', lab_id: 'base.nameless.0' });
  const cleared = apply(odd, step('remove', { target: `${TRAITS}/@base.undead.0` }));
  assert.deepEqual(ct(cleared).creature_types, [7, 'Beast']);
  assert.equal(ct(cleared).size, 'Medium', 'a size trait with no name is skipped');
  const sizeless = apply(doc, step('remove', { target: `${TRAITS}/@base.medium.0` }));
  assert.equal(ct(sizeless).size, 'Medium', 'no size trait left: size stays');
  assert.deepEqual(ct(apply(doc, bonus(STEALTH, 1))), ct(doc), 'a step off the traits leaves them');
});

test('an added trait goes where the books print it: rarity, alignment, size, then the rest by name (eotr)', () => {
  const doc = typed();
  const t = (name, cls = 'creature_type') => ({ name, classes: [cls], type: 'trait' });
  const names = (d) => d.stat_block.creature_type.traits.map((x) => x.name);
  const add = (d, item, replaces) => apply(d, step('add', { section: TRAITS, item, ...(replaces && { replaces }) }, '01T'));
  assert.deepEqual(names(add(doc, t('Mindless', 'mindless'))), ['Uncommon', 'Chaotic', 'Evil', 'Medium', 'Mindless', 'Undead']);
  assert.deepEqual(names(add(doc, t('Zombie'))), ['Uncommon', 'Chaotic', 'Evil', 'Medium', 'Undead', 'Zombie']);
  assert.deepEqual(names(add(doc, t('Lawful', 'alignment'))), ['Uncommon', 'Chaotic', 'Evil', 'Lawful', 'Medium', 'Undead'], 'after the last alignment');
  const common = apply(doc, step('remove', { target: `${TRAITS}/@base.uncommon.0` }));
  assert.deepEqual(names(add(common, t('Rare', 'rare'))), ['Rare', 'Chaotic', 'Evil', 'Medium', 'Undead'], 'rarity first');
  assert.deepEqual(names(add(doc, t('Unique', 'unique'))), ['Uncommon', 'Unique', 'Chaotic', 'Evil', 'Medium', 'Undead'], 'after the other rarity');
  assert.deepEqual(names(add(doc, t('Large', 'size'), 'base.medium.0')), ['Uncommon', 'Chaotic', 'Evil', 'Large', 'Undead'], 'a size swap keeps its place');
  const bare = apply(doc, step('remove', { target: `${TRAITS}/@base.undead.0` }));
  assert.deepEqual(names(add(bare, t('Small', 'size'))), ['Uncommon', 'Chaotic', 'Evil', 'Medium', 'Small'], 'nothing after it: at the end');
  // An out-of-order printed list keeps its order; the new one goes before the first later name.
  const printed = typed();
  printed.stat_block.creature_type.traits.push(t('Mummy'), t('Mindless', 'mindless'));
  assert.deepEqual(names(add(printed, t('Beast'))), ['Uncommon', 'Chaotic', 'Evil', 'Medium', 'Beast', 'Undead', 'Mummy', 'Mindless']);
});

test('an add that replaces a trait drops its name from creature_types and puts the new one in order (26ld)', () => {
  const doc = typed();
  doc.stat_block.creature_type.traits.push({ name: 'Human', classes: ['creature_type'], type: 'trait', lab_id: 'base.human.0' });
  doc.stat_block.creature_type.creature_types = ['Undead', 'Human'];
  const out = apply(doc, step('add', { section: TRAITS, item: { name: 'Beast', classes: ['creature_type'], type: 'trait' }, replaces: 'base.human.0' }, '01X'));
  const ct = out.stat_block.creature_type;
  assert.deepEqual(ct.creature_types, ['Undead']);
  assert.deepEqual(ct.traits.map((x) => x.name), ['Uncommon', 'Chaotic', 'Evil', 'Medium', 'Beast', 'Undead']);
});

test('a set on alignment replaces the alignment traits where they were, and empty means none', () => {
  const doc = typed();
  const ALIGN = '/stat_block/creature_type/alignment';
  const names = (d) => d.stat_block.creature_type.traits.map((t) => t.name);
  const ne = apply(doc, step('set', { target: ALIGN, value: 'Neutral Evil' }, '01AL'));
  assert.deepEqual(names(ne), ['Uncommon', 'Neutral', 'Evil', 'Medium', 'Undead']);
  assert.equal(ne.stat_block.creature_type.alignment, 'Neutral Evil');
  assert.deepEqual(ne.stat_block.creature_type.traits[1], { name: 'Neutral', type: 'trait', 'game-obj': 'Traits', classes: ['alignment'], lab_id: '01AL.neutral.0' });
  const n = apply(doc, step('set', { target: ALIGN, value: 'Neutral' }));
  assert.deepEqual(names(n), ['Uncommon', 'Neutral', 'Medium', 'Undead']);
  const none = apply(doc, step('set', { target: ALIGN, value: '' }));
  assert.deepEqual(names(none), ['Uncommon', 'Medium', 'Undead']);
  assert.equal('alignment' in none.stat_block.creature_type, false);
  const lg = apply(none, step('set', { target: ALIGN, value: 'Lawful Good' }));
  assert.deepEqual(names(lg), ['Lawful', 'Good', 'Uncommon', 'Medium', 'Undead'], 'with none before, at the front');
  assert.equal(lg.stat_block.creature_type.alignment, 'Lawful Good');
  for (const value of ['Evil Lawful', 'Neutral Neutral', 'CE', 7]) assert.equal(applyStep(doc, step('set', { target: ALIGN, value })).status, 'failed', String(value));
  assert.equal(applyStep(wolf(), step('set', { target: ALIGN, value: 'Neutral' })).status, 'applied', 'no alignment field yet');
  const split = typed();
  const [unc, cha, evil, med] = split.stat_block.creature_type.traits;
  split.stat_block.creature_type.traits = [unc, cha, med, evil];
  assert.deepEqual(names(apply(split, step('set', { target: ALIGN, value: 'Lawful Good' }))), ['Uncommon', 'Lawful', 'Good', 'Medium'], 'split alignment traits: the new ones go where the first was');
  const typeless = typed();
  delete typeless.stat_block.creature_type;
  assert.equal(applyStep(typeless, step('set', { target: ALIGN, value: 'Neutral' })).status, 'waiting', 'no creature_type yet');
});

test('add puts a Strike where the book does: after the last of its kind, a first ranged one after the melee ones', () => {
  const ACTIONS = '/stat_block/offense/offensive_actions';
  const strike = (name, attack_type) => ({ name, offensive_action_type: 'attack', attack: { attack_type, name, bonus: { bonuses: [5] } } });
  const ability = (name) => ({ name, offensive_action_type: 'ability' });
  const order = (actions, item) => {
    const doc = base();
    doc.stat_block.offense.offensive_actions = tagItems(actions, 'base');
    return apply(doc, step('add', { section: ACTIONS, item })).stat_block.offense.offensive_actions.map((a) => a.name);
  };
  const book = [strike('Jaws', 'melee'), strike('Claw', 'melee'), strike('Spit', 'ranged'), ability('Pounce')];
  assert.deepEqual(order(book, strike('Tail', 'melee')), ['Jaws', 'Claw', 'Tail', 'Spit', 'Pounce']);
  assert.deepEqual(order(book, strike('Rock', 'ranged')), ['Jaws', 'Claw', 'Spit', 'Rock', 'Pounce']);
  assert.deepEqual(order([strike('Jaws', 'melee'), ability('Pounce')], strike('Rock', 'ranged')), ['Jaws', 'Rock', 'Pounce'], 'no ranged yet: after the melee');
  assert.deepEqual(order([strike('Spit', 'ranged'), ability('Pounce')], strike('Tail', 'melee')), ['Tail', 'Spit', 'Pounce'], 'no melee yet: first');
  assert.deepEqual(order([ability('Pounce')], strike('Rock', 'ranged')), ['Rock', 'Pounce'], 'no Strikes: first');
  assert.deepEqual(order(book, ability('Roar')), ['Jaws', 'Claw', 'Spit', 'Pounce', 'Roar'], 'an ability goes at the end');
  assert.deepEqual(order(book, { ...strike('Odd', 'melee'), offensive_action_type: 'ability' }), ['Jaws', 'Claw', 'Spit', 'Pounce', 'Odd'], 'only an attack counts');
  assert.deepEqual(order(book, strike('Odd', 'touch')), ['Jaws', 'Claw', 'Spit', 'Pounce', 'Odd'], 'an unknown attack_type goes at the end');
  const tagged = base();
  tagged.stat_block.offense.offensive_actions = tagItems(book, 'base');
  const ids = apply(tagged, step('add', { section: ACTIONS, item: strike('Tail', 'melee') }, '01ADD')).stat_block.offense.offensive_actions.map((a) => a.lab_id);
  assert.deepEqual(ids, ['base.jaws.0', 'base.claw.0', '01ADD.tail.0', 'base.spit.0', 'base.pounce.0'], 'mid-list, it gets its own lab_id and its neighbours keep theirs');
  const doc = base();
  doc.stat_block.offense.speed = { movement: [{ name: '25 feet', value: 25 }] };
  const moved = apply(doc, step('add', { section: '/stat_block/offense/speed/movement', item: strike('Swim', 'melee') }));
  assert.deepEqual(moved.stat_block.offense.speed.movement.map((m) => m.name), ['25 feet', 'Swim'], 'only offensive_actions orders Strikes');
});

test('an added language goes in book order, alphabetical, as 2,489 of 2,490 published creatures print them (ly7c)', () => {
  const doc = tagItems({ name: 'X', stat_block: { statistics: { languages: { languages: [{ name: 'Aklo' }, { name: 'Sakvroth' }] } } } }, 'base');
  const add = (on, name, replaces) => applyStep(on, { id: name.toLowerCase(), v: 1, kind: 'add', params: { section: '/stat_block/statistics/languages/languages', item: { name }, replaces } }).doc;
  const names = (d) => d.stat_block.statistics.languages.languages.map((l) => l.name);
  assert.deepEqual(names(add(doc, 'Empyrean')), ['Aklo', 'Empyrean', 'Sakvroth'], 'Monster Lab #44');
  assert.deepEqual(names(add(doc, 'Common')), ['Aklo', 'Common', 'Sakvroth'], 'Common in its place, as the books print it');
  assert.deepEqual(names(add(doc, 'abyssal')), ['abyssal', 'Aklo', 'Sakvroth'], 'ignoring case');
  assert.deepEqual(names(add(doc, 'Undercommon')), ['Aklo', 'Sakvroth', 'Undercommon']);
  assert.deepEqual(names(add(doc, 'Common', doc.stat_block.statistics.languages.languages[1].lab_id)), ['Aklo', 'Common'], 'a swap goes in order too');
});

test('add gives a creature its first language, or telepathy, when it has no languages at all', () => {
  const doc = { stat_block: { statistics: { str: 1 } } };
  const add = (id, list, item, on = doc) => applyStep(on, { id, v: 1, kind: 'add', params: { section: `/stat_block/statistics/languages/${list}`, item } });
  const one = add('a', 'languages', { name: 'Common' });
  assert.equal(one.status, 'applied', one.reason);
  assert.deepEqual(one.doc.stat_block.statistics.languages, { type: 'stat_block_section', subtype: 'languages', languages: [{ name: 'Common', lab_id: 'a.common.0' }] });
  const two = add('b', 'communication_abilities', { name: 'telepathy' }, one.doc);
  assert.deepEqual([two.doc.stat_block.statistics.languages.languages.length, two.doc.stat_block.statistics.languages.communication_abilities[0].name], [1, 'telepathy']);
  assert.equal(doc.stat_block.statistics.languages, undefined);
  assert.equal(add('c', 'languages', { name: 'Common' }, { stat_block: {} }).status, 'waiting');
  assert.equal(add('d', 'languages', 'Common').status, 'failed');
});

// tvdz (Monster Lab's Strike editing): agile reworks the later attacks; a trait goes in name order; damage with a
// formula goes before effect-only entries. Glabrezu's pincer and claw, as pfsrd2-data has them.
test('tvdz: adding or removing agile reworks the second and third attacks, only from the standard spacing', () => {
  const trait = (name) => ({ name, type: 'trait' });
  const pincer = (bonuses, traits) => ({ name: 'Melee', offensive_action_type: 'attack', attack: { attack_type: 'melee', weapon: 'pincer', name: 'Melee', traits: traits.map(trait),
    bonus: { bonuses, link: { alt: bonuses.slice(1).map((b) => `+${b}`).join('/'), name: bonuses.slice(1).map((b) => `+${b}`).join('/'), type: 'link' } } } });
  const doc = (strike) => tagItems({ name: 'Glabrezu', stat_block: { offense: { offensive_actions: [strike] } } }, 'base');
  const attack = (d) => d.stat_block.offense.offensive_actions[0].attack;
  const s = (d) => `/stat_block/offense/offensive_actions/@${d.stat_block.offense.offensive_actions[0].lab_id}/attack/traits`;
  const add = (d, name) => apply(d, { id: 'x', v: 1, kind: 'add', params: { section: s(d), item: trait(name) } });
  const remove = (d, name) => apply(d, { id: 'y', v: 1, kind: 'remove', params: { target: `${s(d)}/@${attack(d).traits.find((t) => t.name === name).lab_id}` } });

  const agile = add(doc(pincer([27, 22, 17], ['Deadly', 'Evil', 'Magical', 'Reach'])), 'Agile');
  assert.deepEqual(attack(agile).bonus.bonuses, [27, 23, 19], 'the pincer made agile: 27/23/19');
  assert.deepEqual([attack(agile).bonus.link.alt, attack(agile).bonus.link.name], ['+23/+19', '+23/+19']);
  assert.deepEqual(attack(agile).traits.map((t) => t.name), ['Agile', 'Deadly', 'Evil', 'Magical', 'Reach']);
  const claw = remove(doc(pincer([27, 23, 19], ['Agile', 'Evil', 'Magical', 'Reach'])), 'Agile');
  assert.deepEqual(attack(claw).bonus.bonuses, [27, 22, 17], 'the claw without agile: 27/22/17');
  assert.deepEqual(attack(add(doc(pincer([27, 21, 15], ['Evil'])), 'Agile')).bonus.bonuses, [27, 21, 15], 'odd spacing is left as printed');
  assert.deepEqual(attack(add(doc(pincer([27, 22, 17], ['Evil'])), 'Magical')).bonus.bonuses, [27, 22, 17], 'another trait changes nothing');
  assert.deepEqual(attack(add(doc(pincer([-1, -6, -11], ['Evil'])), 'Agile')).bonus.bonuses, [-1, -5, -9], 'below zero');
  const reach = add(doc(pincer([10, 5, 0], ['Agile', 'Reach 10 feet'])), 'magical');
  assert.deepEqual(attack(reach).traits.map((t) => t.name), ['Agile', 'magical', 'Reach 10 feet'], 'name order, ignoring case');
});

test('tvdz: damage with a formula goes before the first entry that is only an effect', () => {
  const dmg = (formula, damage_type) => ({ formula, damage_type, subtype: 'attack_damage', type: 'stat_block_section' });
  const doc = (damage) => tagItems({ name: 'G', stat_block: { offense: { offensive_actions: [{ name: 'Melee', offensive_action_type: 'attack', attack: { attack_type: 'melee', damage } }] } } }, 'base');
  const add = (d, item) => apply(d, { id: 'z', v: 1, kind: 'add', params: { section: `/stat_block/offense/offensive_actions/@${d.stat_block.offense.offensive_actions[0].lab_id}/attack/damage`, item } });
  const show = (d) => d.stat_block.offense.offensive_actions[0].attack.damage.map((x) => x.formula ?? x.effect);
  const grab = { effect: 'Grab', subtype: 'attack_damage', type: 'stat_block_section' };
  assert.deepEqual(show(add(doc([dmg('3d10+13', 'bludgeoning'), dmg('1d6', 'evil'), grab]), dmg('1d6', 'bleed'))), ['3d10+13', '1d6', '1d6', 'Grab'], 'before Grab');
  assert.deepEqual(show(add(doc([dmg('3d10+13', 'bludgeoning')]), dmg('1d6', 'bleed'))), ['3d10+13', '1d6'], 'with no effect, at the end');
  assert.deepEqual(show(add(doc([dmg('3d10+13', 'bludgeoning'), grab]), { effect: 'Push', subtype: 'attack_damage', type: 'stat_block_section' })), ['3d10+13', 'Grab', 'Push'], 'an effect goes last');
});

// h1hn.65: a set damage type or persistence changes the words that say the entry, where they're said exactly once.
test('h1hn.65: setting an ability damage type or persistence rewords its text, and damageWordsSpan says where', () => {
  const D = `${BREATH}/damage/@base.spirit.0`;
  const set = (t, value) => step('set', { target: t, value });
  const pulse = breather('Deals 2d6+2 spirit damage (DC 41 basic Will save).', [41], ['2d6+2']);
  const mental = ability(apply(pulse, set(`${D}/damage_type`, 'mental')));
  assert.deepEqual([mental.text, mental.damage[0].damage_type], ['Deals 2d6+2 mental damage (DC 41 basic Will save).', 'mental']);
  const lasting = ability(apply(pulse, set(`${D}/persistent`, true)));
  assert.equal(lasting.text, 'Deals 2d6+2 persistent spirit damage (DC 41 basic Will save).');
  assert.equal(ability(apply(apply(pulse, set(`${D}/persistent`, true)), set(`${D}/persistent`, false))).text, ability(pulse).text, 'and back');
  assert.equal(ability(apply(apply(pulse, set(`${D}/persistent`, true)), set(`${D}/damage_type`, 'fire'))).text, 'Deals 2d6+2 persistent fire damage (DC 41 basic Will save).');
  assert.deepEqual(damageWordsSpan(ability(pulse), ability(pulse).damage[0]), { field: 'text', start: 6, end: 18 });
  const crit = breather('Deals 2d6 spirit.', [41], ['2d6']);
  ability(crit).critical_failure = 'Takes 2d6 spirit and is stunned.';
  assert.deepEqual(damageWordsSpan(ability(crit), ability(crit).damage[0]), null, 'said twice across the prose');
  assert.equal(ability(apply(crit, set(`${D}/damage_type`, 'fire'))).text, 'Deals 2d6 spirit.', 'left alone');
  for (const [text, why] of [['Deals 2d6 damage of the spirit kind.', 'not said'], ['Deals 12d6 spirit.', 'not a whole formula']]) {
    const doc = breather(text, [41], ['2d6']);
    assert.equal(damageWordsSpan(ability(doc), ability(doc).damage[0]), null, why);
    assert.equal(ability(apply(doc, set(`${D}/damage_type`, 'fire'))).text, text, why);
  }
  const shared = breather('Deals 2d6 spirit, then 2d6 spirit.', [41], ['2d6', '2d6']);
  assert.equal(damageWordsSpan(ability(shared), ability(shared).damage[1]), null, 'another entry says the same');
  assert.equal(ability(apply(shared, set(`${D}/damage_type`, 'fire'))).text, 'Deals 2d6 spirit, then 2d6 spirit.');
  for (const [text, formula] of [['Deals 1d6+4 spirit.', '4'], ['Deals 1d6+2d6 spirit.', '2d6']]) {
    const doc = breather(text, [41], [formula]);
    assert.equal(damageWordsSpan(ability(doc), ability(doc).damage[0]), null, `${formula} is not the tail of a longer formula`);
    assert.equal(ability(apply(doc, set(`${D}/damage_type`, 'fire'))).text, text);
  }
  const ball = breather('Deals 2d6 spiritball.', [41], ['2d6']);
  assert.equal(damageWordsSpan(ability(ball), ability(ball).damage[0]), null, 'not the start of a longer word');
  const staged = breather('Breathes.', [41], ['2d6']);
  ability(staged).stages = [{ text: 'Stage 1 2d6 spirit damage (1 round)' }];
  assert.equal(ability(apply(staged, set(`${D}/damage_type`, 'poison'))).stages[0].text, 'Stage 1 2d6 poison damage (1 round)', 'a stage');
  const pair = breather('Deals 2d6 spirit and 2d6 fire.', [41], ['2d6', '2d6']);
  ability(pair).damage[1].damage_type = 'fire';
  assert.equal(ability(apply(pair, set(`${D}/damage_type`, 'fire'))).text, 'Deals 2d6 spirit and 2d6 fire.', "not onto another entry's words");
  const both = breather('Deals 1d6 spirit and 1d6 persistent spirit.', [41], ['1d6', '1d6']);
  ability(both).damage[1].persistent = true;
  assert.equal(ability(apply(both, set(`${D}/damage_type`, 'cold'))).text, 'Deals 1d6 cold and 1d6 persistent spirit.', 'plain and persistent are told apart');
  const attack = base();
  attack.stat_block.offense.offensive_actions[0].attack.text = 'Bites for 1d6+2 piercing.';
  const out = apply(attack, set(`${JAWS}/attack/damage/@base.piercing.0/damage_type`, 'slashing'));
  assert.equal(out.stat_block.offense.offensive_actions[0].attack.text, 'Bites for 1d6+2 piercing.', "a Strike's text isn't an ability's prose");
});

// 1n2za: an ability's checks (PFSRD2-Parser-2cby), in its own list and in its degrees of success.
const check = (dc, text, subtype = 'action_check') => ({ subtype, text, dc, ...(subtype === 'action_check' ? { action: { name: 'Escape' } } : { skills: [{ name: 'Athletics' }] }) });
const save = (dc, text = `DC ${dc}`, more = {}) => ({ subtype: 'save_dc', dc, text, ...more });
const engulfer = (fields) => { const doc = wolf(); doc.stat_block.offense.offensive_actions.push({ name: 'Engulf', ability: { name: 'Engulf', subtype: 'ability', ...fields } }); return tagItems(doc, 'base'); };
const ENGULF = '/stat_block/offense/offensive_actions/@base.engulf.0/ability';
const edit = (doc, at, value) => ability(apply(doc, step('set', { target: `${ENGULF}/${at}/dc`, value })));

test('a check and a save of one DC: an edit changes its own words only, and each entry keeps its number', () => {
  const doc = engulfer({ text: 'DC 33, 2d10 bludgeoning, *Escape* DC 33, Rupture 25', saving_throw: [save(33)], checks: [check(33, 'Escape DC 33')] });
  const [SAVE, CHECK] = ['saving_throw/@base.item.0', 'checks/@base.item.0'];
  const escaped = edit(doc, CHECK, 30);
  assert.deepEqual([escaped.text, escaped.checks[0].text, escaped.saving_throw[0].dc], ['DC 33, 2d10 bludgeoning, *Escape* DC 30, Rupture 25', 'Escape DC 30', 33]);
  const saved = edit(doc, SAVE, 35);
  assert.deepEqual([saved.text, saved.saving_throw[0].text, saved.checks[0].dc], ['DC 35, 2d10 bludgeoning, *Escape* DC 33, Rupture 25', 'DC 35', 33]);
  assert.equal(ability(apply(apply(doc, step('set', { target: `${ENGULF}/${SAVE}/dc`, value: 30 })), step('set', { target: `${ENGULF}/${CHECK}/dc`, value: 28 }))).text, 'DC 30, 2d10 bludgeoning, *Escape* DC 28, Rupture 25');
  const a = ability(doc);
  assert.deepEqual([a.saving_throw[0], a.checks[0]].map((e) => proseSpan(a, e)?.start), [0, 34]);
  // Two saves and skill checks of one DC (Soul Mask).
  const mask = engulfer({ text: 'Break it with a DC 40 Athletics check or steal it with a DC 40 Thievery check, or attempt a DC 40 Fortitude save.', saving_throw: [save(40, 'DC 40 Fortitude save')], checks: [check(40, 'DC 40 Athletics check', 'skill_check'), check(40, 'DC 40 Thievery check', 'skill_check')] });
  assert.equal(edit(mask, 'checks/@base.item.1', 20).text, 'Break it with a DC 40 Athletics check or steal it with a DC 20 Thievery check, or attempt a DC 40 Fortitude save.');
  // Words that aren't there: whose number it is can't be told.
  const lost = engulfer({ text: 'DC 33, Escape at DC 33', saving_throw: [save(33)], checks: [check(33, 'Escape DC 33')] });
  assert.deepEqual([edit(lost, SAVE, 35).text, proseSpan(ability(lost), ability(lost).saving_throw[0])], ['DC 33, Escape at DC 33', null]);
});

test("a degree of success's own DCs follow in that degree's words", () => {
  const doc = engulfer({ text: 'DC 33 Reflex.', failure: 'Grabbed (Escape DC 33).', critical_failure: 'Restrained (Escape DC 33), then a DC 25 Will save.', saving_throw: [save(33, 'DC 33 Reflex')],
    degree_effects: [{ degree: 'failure', checks: [check(33, 'Escape DC 33')] }, { degree: 'critical_failure', checks: [check(33, 'Escape DC 33')], saving_throw: [save(25, 'DC 25 Will save')] }] });
  const D = (i, list) => `degree_effects/@base.item.${i}/${list}/@base.item.0`;
  const words = (a) => [a.text, a.failure, a.critical_failure];
  assert.deepEqual(words(edit(doc, D(1, 'checks'), 30)), ['DC 33 Reflex.', 'Grabbed (Escape DC 33).', 'Restrained (Escape DC 30), then a DC 25 Will save.']);
  assert.deepEqual(words(edit(doc, D(1, 'saving_throw'), 27)), ['DC 33 Reflex.', 'Grabbed (Escape DC 33).', 'Restrained (Escape DC 33), then a DC 27 Will save.']);
  assert.deepEqual(words(edit(doc, 'saving_throw/@base.item.0', 31)), ['DC 31 Reflex.', 'Grabbed (Escape DC 33).', 'Restrained (Escape DC 33), then a DC 25 Will save.']);
});

test("a degree's check never takes another field's DC of the same number, one no entry stores", () => {
  const doc = engulfer({ text: 'DC 33 Reflex.', failure: 'Grabbed (Escape DC 33).', degree_effects: [{ degree: 'failure', checks: [check(33, 'Escape DC 33')] }] });
  const words = (a) => [a.text, a.failure];
  assert.deepEqual(words(edit(doc, 'degree_effects/@base.item.0/checks/@base.item.0', 30)), ['DC 33 Reflex.', 'Grabbed (Escape DC 30).']);
  assert.equal(proseSpan(ability(doc), ability(doc).degree_effects[0].checks[0]), null);
  const leveled = ability(apply(doc, step('level', { by: 2, mode: 'move' })));
  assert.deepEqual(words(leveled), ['DC 33 Reflex.', `Grabbed (Escape DC ${leveled.degree_effects[0].checks[0].dc}).`]);
});

test('a level move moves every check and degree DC on the spell DC table, and their words all at once', () => {
  const moved = (from, to, fields) => { const doc = engulfer(fields); doc.stat_block.creature_type.level = from; return ability(apply(doc, step('level', { by: to - from, mode: 'move' }))); };
  const dcs = (a) => [a, ...(a.degree_effects ?? [])].flatMap((x) => [...(x.saving_throw ?? []), ...(x.checks ?? [])]).map((e) => e.dc);
  const a = moved(5, 6, { text: 'DC 22 Reflex, Escape DC 22.', failure: 'Grabbed (Escape DC 20) until it passes a DC 15 flat check.', saving_throw: [save(22, 'DC 22 Reflex'), save(15, 'DC 15 flat check', { save_type: 'Flat Check' })], checks: [check(22, 'Escape DC 22')],
    degree_effects: [{ degree: 'failure', checks: [check(20, 'Escape DC 20')], saving_throw: [save(15, 'DC 15 flat check', { save_type: 'Flat Check' })] }] });
  const [s, flat, c, dflat, d] = dcs(a);
  assert.deepEqual([flat, dflat, s === c, s > 22, d > 20], [15, 15, true, true, true]);
  assert.deepEqual([a.text, a.failure], [`DC ${s} Reflex, Escape DC ${s}.`, `Grabbed (Escape DC ${d}) until it passes a DC 15 flat check.`]);
  // One DC lands on another's old one: neither is changed twice.
  for (const [from, to] of [[5, 8], [8, 5]]) {
    const b = moved(from, to, { text: 'DC 26 Reflex, DC 24 Will, Escape DC 22.', saving_throw: [save(26, 'DC 26 Reflex'), save(24, 'DC 24 Will')], checks: [check(22, 'Escape DC 22')] });
    const [x, y, z] = dcs(b);
    assert.equal(b.text, `DC ${x} Reflex, DC ${y} Will, Escape DC ${z}.`);
    assert.ok(x !== 26 && y !== 24 && z !== 22);
  }
  const both = moved(5, 8, { text: 'DC 24 Reflex and DC 24 Will.', saving_throw: [save(24), save(24)] });
  assert.equal(both.text, `DC ${both.saving_throw[0].dc} Reflex and DC ${both.saving_throw[0].dc} Will.`, 'two that move alike need no telling apart');
});

// mchxw (521-Architect): a gear line's data after its name changes, in PFSRD2-Parser-ow0r's shape.
const hex = (c) => c.repeat(32);
const uuid = (c) => [8, 4, 4, 4, 12].map((n) => c.repeat(n)).join('-');
const armed = (more = {}) => {
  const doc = wolf();
  doc.stat_block.gear = [{ name: '+1 striking silver dagger', game_id: hex('a'), entry_id: uuid('a'), entry_type: 'weapons', qty: 2, differs: ['large'], variant: 'Dagger (Low-Grade)', runes: [{ game_id: hex('b'), entry_type: 'equipment', grade: 2 }, { game_id: hex('c'), entry_type: 'equipment' }], material: { game_id: hex('d'), entry_type: 'equipment', grade: 'low' }, ...more }, { name: 'rope' }];
  return tagItems(doc, 'base');
};
const NAME = '/stat_block/gear/@base.1-striking-silver-dagger.0/name';
const rename = (value, gear) => step('set', { target: NAME, value, ...(gear === undefined ? {} : { gear }) });
const gearLine = (doc) => { const { lab_id: _, ...line } = untagItems(doc).stat_block.gear[0]; return line; };
const KEPT = { game_id: hex('a'), entry_id: uuid('a'), entry_type: 'weapons', qty: 2, differs: ['large'] };
const PARTS = { runes: [{ game_id: hex('b'), entry_type: 'equipment', grade: 2 }, { game_id: hex('c'), entry_type: 'equipment' }], material: { game_id: hex('d'), entry_type: 'equipment', grade: 'low' }, variant: 'Dagger (Low-Grade)' };

test("a gear line's rename writes the data it carries; null takes a key off and a key left out stays", () => {
  const after = (value, gear, doc = armed()) => gearLine(apply(doc, rename(value, gear)));
  assert.deepEqual(after('+1 silver dagger', { runes: [{ game_id: hex('b'), entry_type: 'equipment', grade: 2 }] }), { ...KEPT, ...PARTS, name: '+1 silver dagger', runes: [{ game_id: hex('b'), entry_type: 'equipment', grade: 2 }] });
  assert.deepEqual(after('dagger', { runes: [], material: null, variant: null }), { ...KEPT, name: 'dagger', runes: [] });
  const ids = { game_id: hex('e'), entry_id: uuid('e'), entry_type: 'equipment' };
  assert.deepEqual(after('silver knife', ids), { ...KEPT, ...PARTS, ...ids, name: 'silver knife' });
  assert.deepEqual(after('+1 striking silver dagger', { runes: [] }).runes, [], 'the same name still takes its data');
});

test("a rename without data marks a line's runes unknown, and a later one with data clears that", () => {
  const { variant } = PARTS;
  const old = apply(armed(), rename('+2 silver dagger'));
  assert.deepEqual(gearLine(old), { ...KEPT, variant, name: '+2 silver dagger', pending: 'rune' });
  assert.deepEqual(gearLine(apply(old, rename('+1 dagger', { runes: [{ game_id: hex('b'), entry_type: 'equipment', grade: 2 }], material: null }))), { ...KEPT, variant, name: '+1 dagger', runes: [{ game_id: hex('b'), entry_type: 'equipment', grade: 2 }] });
  assert.deepEqual(gearLine(apply(armed(), rename('+1 striking silver dagger'))), gearLine(armed()), 'the same name changes nothing');
  assert.deepEqual(gearLine(apply(armed(), step('set', { target: NAME.replace('name', 'qty'), value: 3 }))), { ...gearLine(armed()), qty: 3 }, 'nor does another field');
});

test('a gear line with no game_id only gets its name, with data or without', () => {
  const doc = () => armed({ game_id: undefined, entry_id: undefined, entry_type: undefined, runes: undefined, material: undefined, variant: undefined, pending: 'spell' });
  for (const gear of [undefined, { runes: [], material: null }]) assert.deepEqual(gearLine(apply(doc(), rename('dagger', gear))), { ...gearLine(doc()), name: 'dagger' });
});

test("a rename keeps a rune's choices, and one of a wrong shape fails (4fnk6)", () => {
  const rune = (choices) => ({ game_id: hex('b'), entry_type: 'equipment', grade: 8, choices });
  const long = Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`k${i}`, Array(20).fill('é'.repeat(50))]));
  for (const c of [{ damage_type: 'fire' }, { damage_type: ['fire', 'cold'] }, long]) assert.deepEqual(gearLine(apply(armed(), rename('dagger', { runes: [rune(c)] }))).runes, [rune(c)]);
  for (const c of [null, [], 'fire', {}, { a: '' }, { a: ' ' }, { '': 'x' }, { a: 3 }, { a: [] }, { a: Array(21).fill('x') }, { a: [['x']] }, { a: 'x'.repeat(101) }, { a: 'é'.repeat(51) }, { ...long, k8: 'x' }]) {
    const r = applyStep(armed(), rename('dagger', { runes: [rune(c)] }));
    assert.deepEqual([r.status, /choices/.test(r.reason)], ['failed', true], JSON.stringify(c)?.slice(0, 60));
  }
  // The same name, with only a choice made.
  assert.deepEqual(gearLine(apply(armed(), rename(gearLine(armed()).name, { runes: [rune({ damage_type: 'cold' })] }))).runes, [rune({ damage_type: 'cold' })]);
  assert.equal(applyStep(armed(), rename('dagger', { material: { ...rune({ a: 'x' }), grade: 'low' } })).status, 'failed', 'not on a material');
  // The line's own choices (a ring of fire resistance) stay, and params.gear doesn't take them.
  const ring = armed({ choices: { damage_type: 'fire' } });
  assert.deepEqual(gearLine(apply(ring, rename('dagger', { runes: [] }))).choices, { damage_type: 'fire' });
  assert.equal(applyStep(ring, rename('dagger', { choices: { damage_type: 'cold' } })).status, 'failed');
});

test('gear data of a wrong shape, or on another target, fails the step', () => {
  const ids = { game_id: hex('e'), entry_id: uuid('e'), entry_type: 'weapons' };
  const rune = { game_id: hex('b'), entry_type: 'equipment' };
  for (const gear of [null, [], 'x', { qty: 3 }, { runes: null }, { runes: [null] }, { runes: [{}] }, { runes: [{ game_id: 'B'.repeat(32) }] }, { runes: [{ ...rune, grade: '2' }] }, { runes: [{ game_id: hex('b') }] }, { runes: [{ ...rune, entry_type: 'spells' }] }, { material: { game_id: hex('b') } }, { material: { ...rune, entry_type: 'spells' } }, { runes: [{ ...rune, grade: 1.5 }] }, { runes: [{ ...rune, entry_id: 'x' }] },
    { runes: Array(21).fill(rune) }, { runes: [{ ...rune, note: 'x'.repeat(1000) }] }, { material: 'silver' }, { material: { ...rune, grade: 2 } }, { variant: '' }, { variant: 'x'.repeat(201) }, { variant: 3 }, { game_id: hex('e') }, { ...ids, entry_id: undefined },
    { ...ids, entry_type: 'spells' }, { ...ids, entry_id: 'e' }, { ...ids, game_id: null }, { game_id: null, entry_id: null, entry_type: null }]) {
    const r = applyStep(armed(), rename('dagger', gear));
    assert.equal(r.status, 'failed', JSON.stringify(gear)?.slice(0, 80));
    assert.match(r.reason, /gear/);
  }
  assert.equal(applyStep(armed(), step('set', { target: STEALTH, value: 3, gear: { runes: [] } })).status, 'failed');
  for (const name of [5, null, ['q'], { x: 1 }]) for (const gear of [undefined, { runes: [] }]) assert.equal(applyStep(armed(), rename(name, gear)).status, 'failed', "a name that isn't text");
  assert.equal(applyStep(armed(), rename('dagger', { runes: Array(20).fill(rune), material: { ...rune, grade: 'high' }, variant: 'Dagger', ...ids })).status, 'applied');
});
