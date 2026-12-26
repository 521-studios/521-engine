import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DAG, Registry, diff } from '../src/index.js';
import { PF2E_STACKING } from '../pf2e/rules.js';
import { MODULES } from '../pf2e/modules.js';
import { convertCreature } from '../pf2e/convert.js';
import { condition, removeCondition } from '../pf2e/conditions.js';
import { DRAINED_HP } from '../pf2e/modules.js';

const registry = new Registry();
for (const [id, fn] of Object.entries(MODULES)) registry.addModule(id, fn);
const clone = (v) => JSON.parse(JSON.stringify(v));
const wolfDoc = JSON.parse(readFileSync(new URL('fixtures/wolf.json', import.meta.url), 'utf8'));

// A character-shaped object: attributes, level and stats, each check saying the attribute it is built on; no stat_block.
const minimal = (level = 1) => ({
  id: 'test:minimal', name: 'Minimal', type: 'character',
  nodes: {
    rules_level: { base: level }, 'attributes.str': { base: 3 }, 'attributes.dex': { base: 2 },
    ac: { base: 16, data: { attribute: 'dex' } }, perception: { base: 5, data: { attribute: 'wis' } },
    'saving_throws.fortitude': { base: 6, data: { attribute: 'con' } }, 'saving_throws.reflex': { base: 5, data: { attribute: 'dex' } },
    'saving_throws.will': { base: 4, data: { attribute: 'wis' } }, 'skills.athletics': { base: 7, data: { attribute: 'str' } },
    'skills.arcana': { base: 3, data: { attribute: 'int' } }, 'skills.diplomacy': { base: 2, data: { attribute: 'cha' } },
    'attacks.fist.bonus': { base: 9, data: { attribute: 'str' } }, 'attacks.fist.bonus_2nd': { base: -5 }, hp_max: { base: 20 }, 'speed.walk': { base: 25 },
  },
  damage: { 'attacks.fist.damage': { pointer: '/fist', components: [{ count: 1, die: 4, flat: 3, type: 'bludgeoning', attribute: 'str' }] } },
  effects: [{ target: 'attacks.fist.bonus_2nd', from: 'attacks.fist.bonus' }],
});

const subjects = { wolf: () => convertCreature(wolfDoc), minimal: () => minimal() };
// Every check and DC, and the attacks that follow a Strike's first.
const isCheckOrDC = (n) => /^(ac|perception|saving_throws\.[^.]+|skills\.[^.]+|attacks\.[^.]+\.bonus(_2nd|_3rd)?)$/.test(n);

function load(obj, ...more) {
  const dag = new DAG();
  dag.load(PF2E_STACKING);
  dag.load(obj, registry);
  for (const m of more) dag.load(m, registry);
  return dag;
}
const changes = (before, after) => Object.keys(before).filter((n) => after[n] !== before[n]).map((n) => [n, after[n] - before[n]]);

for (const [label, make] of Object.entries(subjects)) {
  test(`${label}: Frightened 2 and Sickened 1 lower every check and DC by their value, and nothing else`, () => {
    const before = load(make()).resolveAll();
    for (const [key, value] of [['frightened', 2], ['sickened', 1]]) {
      const after = load(make(), condition(key, value)).resolveAll();
      const expected = Object.keys(before).filter(isCheckOrDC).map((n) => [n, -value]);
      assert.ok(expected.length >= 6, 'the subject has checks and DCs to change');
      assert.deepEqual(changes(before, after), expected, key);
    }
  });

  test(`${label}: Frightened 0 is no condition`, () => {
    assert.deepEqual(load(make(), condition('frightened', 0)).resolveAll(), load(make()).resolveAll());
  });

  test(`${label}: only the worst status penalty counts, and explain() names the condition`, () => {
    const dag = load(make(), condition('frightened', 2), condition('sickened', 1));
    dag.addModifier({ source: 'spell', target: 'ac', value: -1, bonus_type: 'status' });
    const ac = dag.explain('ac');
    const status = ac.modifiers.filter((m) => m.bonus_type === 'status').map(({ source, value, kept }) => [source, value, kept]);
    assert.deepEqual(status, [['pf2e:condition:frightened', -2, true], ['pf2e:condition:sickened', -1, false], ['spell', -1, false]]);
    assert.equal(ac.resolved, load(make()).resolve('ac') - 2);
    assert.equal(ac.modifiers.find((m) => m.source === 'pf2e:condition:sickened').reason, 'status penalty: pf2e:condition:frightened is worse');
  });

  test(`${label}: Clumsy, Enfeebled, Stupefied and Drained lower the checks and DCs built on their attributes, and nothing else`, () => {
    const base = load(make());
    const before = base.resolveAll();
    // A Strike's 2nd and 3rd attacks are built on what its first is.
    const attributeOf = (n) => base.explain(n.replace(/_(2nd|3rd)$/, '')).data?.attribute;
    const cases = [['clumsy', ['dex']], ['enfeebled', ['str']], ['stupefied', ['int', 'wis', 'cha']], ['drained', ['con']]];
    for (const [key, attributes] of cases) {
      const after = load(make(), condition(key, 2)).resolveAll();
      const expected = Object.keys(before).filter((n) => (isCheckOrDC(n) && attributes.includes(attributeOf(n)))
        || (key === 'enfeebled' && /^attacks\.[^.]+\.damage\.[^.]+\.flat$/.test(n) && attributeOf(n) === 'str'));
      assert.ok(expected.length >= 1, `${key} has something to change`);
      const level = Math.max(1, before.rules_level);
      assert.deepEqual(changes(before, after), [...expected.map((n) => [n, -2]), ...(key === 'drained' ? [['hp_max', -2 * level]] : [])]
        .sort(([a], [b]) => Object.keys(before).indexOf(a) - Object.keys(before).indexOf(b)), key);
    }
    const clumsy = load(make(), condition('clumsy', 2)).resolveAll();
    for (const n of ['ac', 'saving_throws.reflex', 'skills.acrobatics', 'skills.stealth']) if (n in before) assert.equal(clumsy[n], before[n] - 2, n);
    assert.equal(clumsy['skills.athletics'], before['skills.athletics'], 'Athletics is Str: Clumsy leaves it alone');
  });

  test(`${label}: Off-Guard, Prone, Fatigued, Blinded and Dazzled change only their numbers, and note the rest`, () => {
    const before = load(make()).resolveAll();
    const isAttack = (n) => /^attacks\.[^.]+\.bonus(_2nd|_3rd)?$/.test(n);
    // Encumbered is Clumsy 1: the same changes, under its own source.
    const clumsy1 = Object.fromEntries(changes(before, load(make(), condition('clumsy', 1)).resolveAll()));
    const cases = {
      'off-guard': (n) => (n === 'ac' ? -2 : 0),
      prone: (n) => (n === 'ac' || isAttack(n) ? -2 : 0),
      fatigued: (n) => (n === 'ac' || n.startsWith('saving_throws.') ? -1 : 0),
      blinded: (n) => (n === 'perception' ? -4 : 0),
      dazzled: () => 0,
      immobilized: () => 0,
      unconscious: (n) => ({ ac: -6, perception: -4, 'saving_throws.reflex': -4 })[n] ?? 0,
      encumbered: (n) => clumsy1[n] ?? (n.startsWith('speed.') ? -10 : 0),
      fascinated: (n) => (n === 'perception' || n.startsWith('skills.') ? -2 : 0),
      deafened: () => 0,
      ...Object.fromEntries(['grabbed', 'restrained', 'paralyzed', 'confused'].map((k) => [k, (n) => (n === 'ac' ? -2 : 0)])),
    };
    for (const [key, delta] of Object.entries(cases)) {
      const dag = load(make(), condition(key));
      const expected = Object.keys(before).map((n) => [n, delta(n)]).filter(([, d]) => d !== 0);
      assert.deepEqual(changes(before, dag.resolveAll()), expected, key);
      const node = dag.explain(`conditions.${key}`);
      assert.equal(node.resolved, 1, key);
      assert.match(node.data.note, /\w/, key);
    }
  });

  test(`${label}: Prone and Off-Guard take -2 from AC once, and add to Frightened and Fatigued`, () => {
    const ac = load(make()).resolve('ac');
    const dag = load(make(), condition('prone'), condition('off-guard'), condition('frightened', 2), condition('fatigued'));
    const kept = dag.explain('ac').modifiers.filter((m) => m.kept && m.source.startsWith('pf2e:condition:'));
    // Prone and Off-Guard tie at -2 circumstance: one of them counts.
    assert.deepEqual(kept.map(({ bonus_type, value }) => [bonus_type, value]), [['status', -2], ['circumstance', -2]]);
    assert.equal(kept[0].source, 'pf2e:condition:frightened');
    assert.equal(dag.resolve('ac'), ac - 4);
  });

  test(`${label}: Grabbed carries its own Off-Guard: with Off-Guard it is -2 once, and taking either off keeps the other's`, () => {
    const ac = load(make()).resolve('ac');
    const dag = load(make(), condition('grabbed'), condition('off-guard'));
    assert.equal(dag.resolve('ac'), ac - 2);
    // explain() shows both: one counts, the other is set aside with the winner named.
    const shown = dag.explain('ac').modifiers.filter((m) => m.bonus_type === 'circumstance')
      .map(({ source, value, kept, reason }) => [source, value, kept, reason]);
    assert.deepEqual(shown, [
      ['pf2e:condition:grabbed', -2, true, undefined],
      ['pf2e:condition:off-guard', -2, false, 'circumstance penalty: pf2e:condition:grabbed is equal'],
    ]);
    removeCondition(dag, 'off-guard');
    assert.equal(dag.resolve('ac'), ac - 2, 'still grabbed');
    dag.load(condition('off-guard'));
    removeCondition(dag, 'grabbed');
    assert.equal(dag.resolve('ac'), ac - 2, 'still off-guard');
    assert.equal(dag.hasNode('conditions.grabbed'), false);
  });

  test(`${label}: Dying N is Unconscious with its value as a node; Blinded, Off-Guard and Dying with Unconscious count once`, () => {
    const before = load(make()).resolveAll();
    const unconscious = load(make(), condition('unconscious')).resolveAll();
    const dying = load(make(), condition('dying', 2));
    const { 'conditions.dying': value, ...rest } = dying.resolveAll();
    const { 'conditions.unconscious': _, ...same } = unconscious;
    assert.deepEqual(rest, same, 'the same numbers as Unconscious');
    assert.equal(value, 2);
    assert.match(dying.explain('conditions.dying').data.note, /^Unconscious\. Dies at dying 4/);
    const all = load(make(), condition('unconscious'), condition('dying', 1), condition('blinded'), condition('off-guard')).resolveAll();
    for (const n of ['ac', 'perception', 'saving_throws.reflex']) assert.equal(all[n], same[n], n);
    assert.equal(all.ac, before.ac - 6);
    assert.deepEqual(load(make(), condition('dying', 0)).resolveAll(), before, 'Dying 0 is no condition');
    const note = load(make(), condition('unconscious')).explain('conditions.unconscious').data.note;
    assert.match(note, /^Blinded and off-guard\. .*Prone's penalties are not applied/);
    assert.ok(dying.explain('conditions.dying').data.note.endsWith(note), 'Dying carries the Unconscious note');
    for (const [off, kept] of [['dying', 'unconscious'], ['unconscious', 'dying']]) {
      const dag = load(make(), condition('unconscious'), condition('dying', 1));
      removeCondition(dag, off);
      for (const n of ['ac', 'perception', 'saving_throws.reflex']) assert.equal(dag.resolve(n), same[n], `${n} with ${kept} left`);
    }
  });

  test(`${label}: Blinded with another precise sense keeps its note but drops the -4 to Perception`, () => {
    const before = load(make()).resolveAll();
    const dag = load(make(), condition('blinded', undefined, { otherPreciseSense: true }));
    const { 'conditions.blinded': on, ...rest } = dag.resolveAll();
    assert.equal(on, 1);
    assert.deepEqual(rest, before);
    assert.match(dag.explain('conditions.blinded').data.note, /^Has another precise sense, so no -4 to Perception\. Critically fails/);
    assert.equal(load(make(), condition('blinded', undefined, { otherPreciseSense: false })).resolve('perception'), before.perception - 4);
    removeCondition(dag, 'blinded');
    assert.deepEqual(dag.resolveAll(), before);
  });

  test(`${label}: removing the condition restores every value`, () => {
    const before = load(make()).resolveAll();
    for (const [key, value] of [['frightened', 2], ['drained', 2], ['dying', 3], ['prone'], ['blinded'], ['unconscious'], ['flat-footed']]) {
      const dag = load(make(), condition(key, value));
      removeCondition(dag, key);
      assert.deepEqual(dag.resolveAll(), before, key);
    }
  });
}

test('Blinded, Off-Guard and Prone take only their own options', () => {
  assert.throws(() => condition('blinded', undefined, { otherPrecise: true }), /blinded takes no option otherPrecise/);
  assert.throws(() => condition('dazzled', undefined, { otherPreciseSense: true }), /dazzled takes no option otherPreciseSense/);
  assert.throws(() => condition('dazzled', undefined, { otherPreciseSense: false }), /dazzled takes no option/, 'even set to false');
  assert.throws(() => condition('blinded', 1, { otherPreciseSense: true }), /Blinded takes no value/);
  assert.throws(() => condition('blinded', undefined, { against: 'x' }), /blinded takes no option against/);
  assert.throws(() => condition('off-guard', undefined, { against: ' ' }), /off-guard's against names who or what/);
  assert.throws(() => condition('prone', undefined, { against: 'x' }), /prone takes no option against/);
  assert.throws(() => condition('prone', undefined, { takingCover: 'no' }), /prone's takingCover is true or false/);
});

// sfc6.3: off-guard to some creatures, and Take Cover, are situational: AC as printed, explain() lists the rest.
for (const [label, make] of Object.entries(subjects)) {
  test(`situational: Off-Guard to the flanker, and Prone taking cover (${label})`, () => {
    const ac = load(make()).resolve('ac');
    const flanked = load(make(), condition('flat-footed', undefined, { against: 'the flanker' }));
    assert.equal(flanked.resolve('ac'), ac, 'AC as it was');
    const [only] = flanked.explain('ac').situational;
    assert.deepEqual([only.against, only.resolved], ['the flanker', ac - 2]);
    assert.equal(condition('off-guard', undefined, { against: 'the flanker' }).name, 'Off-Guard to the flanker');

    const cover = load(make(), condition('prone', undefined, { takingCover: true }));
    assert.equal(cover.resolve('ac'), ac - 2, 'prone is off-guard against everything');
    assert.deepEqual(cover.explain('ac').situational.map((x) => [x.against, x.resolved]), [['ranged attacks', ac + 2]], 'still off-guard: -2 and +4');
    // Two situations at once, and each keeps the circumstance rule: the +4 and the flanker's -2 are a bonus and a penalty.
    const both = load(make(), condition('prone', undefined, { takingCover: true }), condition('off-guard', undefined, { against: ' the flanker ' }));
    assert.deepEqual(both.explain('ac').situational.map((x) => [x.against, x.resolved]), [['ranged attacks', ac + 2], ['the flanker', ac - 2]], 'the off-guard -2s are one penalty');
    const two = load(make(), condition('off-guard', undefined, { against: 'the flanker' }), condition('off-guard', undefined, { against: 'the rogue' }));
    assert.deepEqual(two.explain('ac').situational.map((x) => [x.against, x.resolved]), [['the flanker', ac - 2], ['the rogue', ac - 2]], 'two at once');
    assert.equal(two.hasNode('conditions.off-guard'), false, 'not off-guard to all');
    removeCondition(two, 'off-guard');
    assert.equal(two.explain('ac').situational, undefined, 'removeCondition takes off every one');
    removeCondition(cover, 'prone');
    assert.equal(cover.explain('ac').situational, undefined, 'removed with its condition');
  });
}

test('Encumbered takes 10 feet off every Speed, but not below 5 feet, and a Speed of 0 stays 0', () => {
  const doc = clone(wolfDoc);
  doc.stat_block.offense.speed.movement = [[ 'walk', 25 ], [ 'burrow', 10 ], [ 'swim', 5 ], [ 'fly', 0 ], [ 'climb', 3 ]]
    .map(([movement_type, value]) => ({ movement_type, value }));
  const dag = load(convertCreature(doc), condition('encumbered'));
  assert.deepEqual(['walk', 'burrow', 'swim', 'fly', 'climb'].map((m) => dag.resolve(`speed.${m}`)), [15, 5, 5, 0, 3], 'a Speed under 5 (a GM edit) stays where it is');
  assert.equal(dag.explain('speed.burrow').modifiers.at(-1).reason, "penalties can't take it below 5");
  // Its Clumsy 1 is a status penalty, so with Clumsy 2 only the -2 counts.
  const clumsy = load(convertCreature(doc), condition('clumsy', 2), condition('encumbered'));
  assert.equal(clumsy.resolve('ac'), load(convertCreature(doc), condition('clumsy', 2)).resolve('ac'));
});

test('the Wolf\'s stat block shows the penalty and returns to print when it is removed', () => {
  const dag = load(convertCreature(wolfDoc), condition('sickened', 1));
  const shown = dag.applyTo(wolfDoc);
  assert.equal(shown.stat_block.defense.ac.value, wolfDoc.stat_block.defense.ac.value - 1);
  removeCondition(dag, 'sickened');
  assert.deepEqual(diff(wolfDoc, dag.applyTo(wolfDoc)), []);
});

test('a condition needs a known name and a whole value of 0 or more', () => {
  assert.throws(() => condition('dazed', 1), /unknown condition: dazed/);
  for (const bad of [-1, 1.5, '2', undefined]) assert.throws(() => condition('frightened', bad), /Frightened needs a whole number value/);
  assert.equal(condition('frightened', 3).name, 'Frightened 3');
});

test('Flat-Footed is Off-Guard, and a binary condition takes no value', () => {
  assert.deepEqual(condition('flat-footed'), condition('off-guard'));
  const dag = load(minimal(), condition('off-guard'));
  removeCondition(dag, 'flat-footed');
  assert.deepEqual(dag.resolveAll(), load(minimal()).resolveAll());
  for (const bad of [0, 1]) assert.throws(() => condition('prone', bad), /Prone takes no value/);
});

test('Drained lowers max HP by level times value, level at least 1, and explain() names it', () => {
  for (const [level, value, loss] of [[3, 3, 9], [1, 2, 2], [0, 2, 2], [-1, 1, 1]]) {
    const dag = load(minimal(level), condition('drained', value));
    assert.equal(dag.resolve('hp_max'), 20 - loss, `level ${level}, drained ${value}`);
  }
  const hp = load(minimal(3), condition('drained', 1)).explain('hp_max').modifiers;
  assert.deepEqual(hp.map(({ source, module, value }) => [source, module, value]), [['pf2e:condition:drained', DRAINED_HP, -3]]);
  assert.equal(load(minimal(3), condition('drained', 0)).hasNode('conditions.drained'), false, 'Drained 0 adds nothing');
});

test('removeCondition needs a known condition, and does nothing to one that is not there', () => {
  const dag = load(minimal());
  assert.throws(() => removeCondition(dag, 'dazed'), /unknown condition: dazed/);
  const before = dag.resolveAll();
  removeCondition(dag, 'drained');
  assert.deepEqual(dag.resolveAll(), before);
});
