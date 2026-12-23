import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DAG, Registry, diff } from '../src/index.js';
import { PF2E_STACKING } from '../pf2e/rules.js';
import { MODULES } from '../pf2e/modules.js';
import { convertCreature } from '../pf2e/convert.js';
import { condition } from '../pf2e/conditions.js';

const registry = new Registry();
for (const [id, fn] of Object.entries(MODULES)) registry.addModule(id, fn);
const wolfDoc = JSON.parse(readFileSync(new URL('fixtures/wolf.json', import.meta.url), 'utf8'));

// A character-shaped object: attributes, level and stats, no stat_block.
const minimal = {
  id: 'test:minimal', name: 'Minimal', type: 'character',
  nodes: {
    rules_level: { base: 1 }, 'attributes.str': { base: 3 }, 'attributes.dex': { base: 2 },
    ac: { base: 16 }, perception: { base: 5 }, 'saving_throws.will': { base: 4 }, 'skills.athletics': { base: 7 },
    'attacks.fist.bonus': { base: 9 }, 'attacks.fist.bonus_2nd': { base: -5 }, hp_max: { base: 20 }, 'speed.walk': { base: 25 },
  },
  effects: [{ target: 'attacks.fist.bonus_2nd', from: 'attacks.fist.bonus' }],
};

const subjects = { wolf: () => convertCreature(wolfDoc), minimal: () => minimal };
// Every check and DC, and the attacks that follow a Strike's first.
const isCheckOrDC = (n) => /^(ac|perception|saving_throws\.[^.]+|skills\.[^.]+|attacks\.[^.]+\.bonus(_2nd|_3rd)?)$/.test(n);

function load(obj, ...more) {
  const dag = new DAG();
  dag.load(PF2E_STACKING);
  dag.load(obj, registry);
  for (const m of more) dag.load(m);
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

  test(`${label}: removing the condition restores every value`, () => {
    const before = load(make()).resolveAll();
    const dag = load(make(), condition('frightened', 2));
    dag.removeModifiersBySource('pf2e:condition:frightened');
    assert.deepEqual(dag.resolveAll(), before);
  });
}

test('the Wolf\'s stat block shows the penalty and returns to print when it is removed', () => {
  const dag = load(convertCreature(wolfDoc), condition('sickened', 1));
  const shown = dag.applyTo(wolfDoc);
  assert.equal(shown.stat_block.defense.ac.value, wolfDoc.stat_block.defense.ac.value - 1);
  dag.removeModifiersBySource('pf2e:condition:sickened');
  assert.deepEqual(diff(wolfDoc, dag.applyTo(wolfDoc)), []);
});

test('a condition needs a known name and a whole value of 0 or more', () => {
  assert.throws(() => condition('dazed', 1), /unknown condition: dazed/);
  for (const bad of [-1, 1.5, '2', undefined]) assert.throws(() => condition('frightened', bad), /Frightened needs a whole number value/);
  assert.equal(condition('frightened', 3).name, 'Frightened 3');
});
