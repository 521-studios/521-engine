import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAG } from '../src/index.js';

test('where limits a modifier to the target nodes whose data matches', () => {
  const dag = new DAG();
  dag.addNode('skills.athletics', { base: 5, data: { attribute: 'str' } });
  dag.addNode('skills.acrobatics', { base: 5, data: { attribute: 'dex' } });
  dag.addNode('skills.untrained', { base: 0 });
  dag.addModifier({ source: 'enfeebled', target: 'skills.*', where: { attribute: 'str' }, value: -2, bonus_type: 'status' });
  assert.deepEqual(['athletics', 'acrobatics', 'untrained'].map((s) => dag.resolve(`skills.${s}`)), [3, 5, 0]);
  const [m] = dag.explain('skills.athletics').modifiers;
  assert.deepEqual(m, { source: 'enfeebled', bonus_type: 'status', value: -2, target: 'skills.*', where: { attribute: 'str' }, kept: true });
  assert.deepEqual(dag.explain('skills.athletics').data, { attribute: 'str' });
  assert.equal(dag.explain('skills.untrained').data, undefined);
});

test('where matches by strict equality, numbers and booleans included', () => {
  const dag = new DAG();
  dag.addNode('a', { data: { rank: 2, trained: true } });
  dag.addModifier({ source: 'two', target: 'a', where: { rank: 2 }, value: 1 });
  dag.addModifier({ source: 'text', target: 'a', where: { rank: '2' }, value: 10 });
  dag.addModifier({ source: 'trained', target: 'a', where: { trained: true }, value: 100 });
  dag.addModifier({ source: 'truthy', target: 'a', where: { trained: 1 }, value: 1000 });
  assert.equal(dag.resolve('a'), 101);
});

test('modifiers that differ only in where are listed in the same order whatever order they were added', () => {
  const mods = [
    { source: 's', target: 'a', where: { x: 1 }, value: 1 },
    { source: 's', target: 'a', where: { y: 1 }, value: 1 },
  ];
  const order = (list) => {
    const dag = new DAG();
    dag.addNode('a', { data: { x: 1, y: 1 } });
    list.forEach((m) => dag.addModifier(m));
    return dag.explain('a').modifiers.map((m) => m.where);
  };
  assert.deepEqual(order(mods), [{ x: 1 }, { y: 1 }]);
  assert.deepEqual(order([...mods].reverse()), [{ x: 1 }, { y: 1 }]);
});

test('every key in where must match', () => {
  const dag = new DAG();
  dag.addNode('a', { data: { attribute: 'str', ranged: false } });
  dag.addModifier({ source: 's', target: 'a', where: { attribute: 'str', ranged: true }, value: 1 });
  dag.addModifier({ source: 't', target: 'a', where: { attribute: 'str', ranged: false }, value: 10 });
  assert.equal(dag.resolve('a'), 10);
});

test('damage numbers carry their component data, so where reaches Str-based damage only', () => {
  const dag = new DAG();
  dag.addDamage('jaws.damage', { pointer: '/d', components: [
    { count: 2, die: 8, flat: 4, type: 'piercing', attribute: 'str' },
    { count: 1, die: 6, flat: 0, type: 'fire' },
  ] });
  dag.addModifier({ source: 'enfeebled', target: 'jaws.damage.*.flat', where: { attribute: 'str' }, value: -2, bonus_type: 'status' });
  assert.equal(dag.explain('jaws.damage').formula, '2d8+2 piercing plus 1d6 fire');
  assert.deepEqual(dag.explain('jaws.damage.0.flat').data, { type: 'piercing', attribute: 'str' });
});

test('node data and where are copied, and where must be an object of plain values', () => {
  const dag = new DAG();
  const data = { attribute: 'str' };
  dag.addNode('a', { data });
  data.attribute = 'dex';
  dag.explain('a').data.attribute = 'cha';
  assert.deepEqual(dag.explain('a').data, { attribute: 'str' });
  const where = { attribute: 'str' };
  dag.addModifier({ source: 's', target: 'a', where, value: 1 });
  where.attribute = 'dex';
  assert.equal(dag.resolve('a'), 1);
  dag.explain('a').modifiers[0].where.attribute = 'dex';
  assert.deepEqual(dag.explain('a').modifiers[0].where, { attribute: 'str' }, 'explain() hands out a copy of where');
  for (const bad of ['str', null, ['str']]) assert.throws(() => dag.addNode('b', { data: bad }), /node b data must be an object/);
  for (const bad of ['str', null, ['str'], { attribute: { is: 'str' } }]) {
    assert.throws(() => dag.addModifier({ source: 's', target: 'a', where: bad, value: 1 }), /modifier s on a: where must be an object of strings, numbers or booleans/);
  }
});

test('load() passes node data and where through', () => {
  const dag = new DAG();
  dag.load({ id: 'beast', nodes: { athletics: { base: 4, data: { attribute: 'str' } } } });
  dag.load({ id: 'enfeebled', effects: [{ target: 'athletics', where: { attribute: 'str' }, value: -1, bonus_type: 'status' }] });
  assert.equal(dag.resolve('athletics'), 3);
});

test('where against an array in data matches when the array includes the value (fc82.19)', () => {
  const dag = new DAG();
  dag.addNode('strikes.a.attack', { data: { traits: ['agile', 'finesse'] } });
  dag.addNode('strikes.b.attack', { data: { traits: ['versatile'] } });
  dag.addNode('strikes.c.attack', { data: { traits: 'agile' } });
  dag.addModifier({ source: 'agile', target: 'strikes.*.attack', where: { traits: 'agile' }, value: 1 });
  // The whole array never matches: where takes only plain values.
  assert.deepEqual(['a', 'b', 'c'].map((s) => dag.resolve(`strikes.${s}.attack`)), [1, 0, 1]);
});
