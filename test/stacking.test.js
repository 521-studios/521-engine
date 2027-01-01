import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAG } from '../src/dag.js';

function ac(rules, mods) {
  const dag = new DAG();
  for (const [type, rule] of Object.entries(rules)) dag.registerStackingRule(type, rule);
  dag.addNode('ac', { base: 10 });
  mods.forEach(([value, bonus_type], i) => dag.addModifier({ source: `s${i}`, target: 'ac', value, bonus_type }));
  return dag.resolve('ac');
}

test('untyped modifiers sum', () => {
  assert.equal(ac({}, [[2], [3], [-1]]), 14);
});

test('unknown bonus types fall back to sum for bonuses and penalties', () => {
  assert.equal(ac({}, [[2, 'bobs_house_rule'], [3, 'bobs_house_rule'], [-1, 'bobs_house_rule'], [-1, 'bobs_house_rule']]), 13);
});

test('"highest" keeps the largest bonus and the worst penalty of a type', () => {
  assert.equal(ac({ status: 'highest' }, [[1, 'status'], [3, 'status'], [-2, 'status'], [-1, 'status']]), 11);
});

test('different types resolve independently, then sum', () => {
  assert.equal(ac({ status: 'highest', item: 'highest' }, [[2, 'status'], [1, 'status'], [3, 'item'], [1, 'circumstance'], [1, 'circumstance']]), 17);
});

test('bonus and penalty strategies can differ per type', () => {
  // e.g. a system where same-type penalties stack but bonuses don't
  assert.equal(ac({ status: { bonus: 'highest', penalty: 'sum' } }, [[1, 'status'], [3, 'status'], [-2, 'status'], [-1, 'status']]), 10);
});

test('registering an unknown strategy throws', () => {
  assert.throws(() => new DAG().registerStackingRule('status', 'median'), /unknown stacking strategy: median/);
});

test('explain reports suppressed penalties', () => {
  const dag = new DAG();
  dag.registerStackingRule('status', 'highest');
  dag.addNode('will', { base: 8 });
  dag.addModifier({ source: 'frightened', target: 'will', value: -2, bonus_type: 'status' });
  dag.addModifier({ source: 'sickened', target: 'will', value: -1, bonus_type: 'status' });
  const { modifiers, resolved } = dag.explain('will');
  assert.equal(resolved, 6);
  assert.deepEqual(modifiers[1], {
    source: 'sickened', bonus_type: 'status', value: -1, kept: false, reason: 'status penalty: frightened is worse',
  });
});

test('equal bonuses: the same one wins whatever order they were added, and the reason says equal', () => {
  const build = (order) => {
    const dag = new DAG();
    dag.registerStackingRule('item', 'highest');
    dag.addNode('ac', { base: 10 });
    order.forEach((source) => dag.addModifier({ source, target: 'ac', value: 2, bonus_type: 'item' }));
    return dag.explain('ac').modifiers.find((m) => !m.kept);
  };
  assert.deepEqual(build(['amulet', 'bracers']), build(['bracers', 'amulet']));
  assert.equal(build(['amulet', 'bracers']).reason, 'item bonus: amulet is equal');
});

test('object strategies are validated', () => {
  const dag = new DAG();
  dag.registerStackingRule('a', { bonus: 'sum', penalty: 'lowest' });
  assert.throws(() => dag.registerStackingRule('b', { bonus: 'lowest', penalty: 'sum' }), /unknown stacking strategy/);
  assert.throws(() => dag.registerStackingRule('c', { bonus: 'highest' }), /unknown stacking strategy/);
});

test('changing a strategy object after registering it does not change resolution', () => {
  const dag = new DAG();
  const rule = { bonus: 'highest', penalty: 'lowest' };
  dag.registerStackingRule('item', rule);
  dag.addNode('ac', { base: 10 });
  dag.addModifier({ source: 'a', target: 'ac', value: 2, bonus_type: 'item' });
  dag.addModifier({ source: 'b', target: 'ac', value: 1, bonus_type: 'item' });
  rule.bonus = 'sum';
  assert.equal(dag.resolve('ac'), 12);
});

test('modifiers that read a node stack like static ones', () => {
  const dag = new DAG();
  dag.registerStackingRule('item', 'highest');
  dag.addNode('rune', { base: 3 });
  dag.addNode('atk', { base: 0 });
  dag.addModifier({ source: 'potency', target: 'atk', from: 'rune', bonus_type: 'item' });
  dag.addModifier({ source: 'mutagen', target: 'atk', value: 1, bonus_type: 'item' });
  const e = dag.explain('atk');
  assert.equal(e.resolved, 3);
  assert.equal(e.modifiers.find((m) => m.source === 'mutagen').reason, 'item bonus: potency is higher');
});

test('fractional values sum to the same result whatever order they were added', () => {
  const build = (values) => {
    const dag = new DAG();
    dag.addNode('x');
    values.forEach((value, i) => dag.addModifier({ source: `s${value}`, target: 'x', value }));
    return dag.resolve('x');
  };
  assert.equal(build([0.1, 0.2, 0.3]), build([0.3, 0.2, 0.1]));
});

test('equal penalties: the same one is kept whatever order they were added', () => {
  const build = (order) => {
    const dag = new DAG();
    dag.registerStackingRule('status', 'highest');
    dag.addNode('ac', { base: 10 });
    order.forEach((source) => dag.addModifier({ source, target: 'ac', value: -1, bonus_type: 'status' }));
    return dag.explain('ac').modifiers;
  };
  assert.deepEqual(build(['fear', 'sick']), build(['sick', 'fear']));
  assert.equal(build(['sick', 'fear']).find((m) => !m.kept).reason, 'status penalty: fear is equal');
});

test('one source with two equal readings: the result does not depend on insertion order', () => {
  const build = (froms) => {
    const dag = new DAG();
    dag.registerStackingRule('item', 'highest');
    dag.addNode('a', { base: 2 });
    dag.addNode('b', { base: 2 });
    dag.addNode('atk');
    froms.forEach((from) => dag.addModifier({ source: 'rune', target: 'atk', from, bonus_type: 'item' }));
    return dag.explain('atk').modifiers;
  };
  assert.deepEqual(build(['a', 'b']), build(['b', 'a']));
});

test('one source with several types and values: explain() is the same whatever order they were added', () => {
  const mods = [
    { value: 1, bonus_type: 'status' },
    { value: 1, bonus_type: 'item' },
    { value: 2, bonus_type: 'item' },
    { value: -1, bonus_type: 'item' },
  ];
  const build = (order) => {
    const dag = new DAG();
    dag.addNode('ac', { base: 10 });
    order.forEach((m) => dag.addModifier({ source: 'potion', target: 'ac', ...m }));
    return dag.explain('ac');
  };
  assert.deepEqual(build(mods), build([...mods].reverse()));
});

test('includes: a copy of another node does not count again what reached that node (bd_521Studios-7kjay)', () => {
  const g = new DAG();
  for (const type of ['status', 'speed']) g.registerStackingRule(type, 'highest');
  for (const n of ['land', 'climb']) g.addNode(n, { base: 0 });
  const add = (source, target, value, bonus_type, rest = {}) => g.addModifier({ source, target, value, bonus_type, ...rest });
  add('ancestry', 'land', 25);
  for (const n of ['land', 'climb']) { add('haste', n, 20, 'status'); add('load', n, -10); add('boots', n, 5, 'status'); }
  g.addModifier({ source: 'feat', target: 'climb', from: 'land', includes: 'land', bonus_type: 'speed' });
  assert.equal(g.resolve('climb'), 35);
  const why = (n) => Object.fromEntries(g.explain(n).modifiers.filter((m) => !m.kept).map((m) => [m.source, m.reason]));
  assert.deepEqual(why('climb'), { boots: 'already in land', haste: 'already in land', load: 'already in land' }, 'boots was stacked away on land, and is in it all the same');
  // A better one of its own type, with every line.
  add('claws', 'climb', 30, 'speed');
  assert.equal(g.resolve('climb'), 40);
  assert.equal(why('climb').feat, 'higher without the copy of land');
  for (const bad of [{ value: 1 }, { from: 'land', op: 'set' }]) assert.throws(() => g.addModifier({ source: 'x', target: 'climb', includes: 'land', ...bad }), /includes names the node/);
});

test('stands_in: another node\'s lines take this one\'s place, type for type, when that is higher (fc82.113)', () => {
  const g = new DAG();
  for (const type of ['item', 'status']) g.registerStackingRule(type, 'highest');
  for (const n of ['craft', 'heal']) g.addNode(n, { base: 0 });
  const add = (source, target, value, bonus_type, rest = {}) => g.addModifier({ source, target, value, bonus_type, ...rest });
  add('rules', 'craft', 4, 'ability'); add('rules', 'craft', 3, 'trained');
  add('rules', 'heal', 4, 'ability'); add('rules', 'heal', 0, 'trained'); add('feat', 'heal', 2, 'untrained');
  g.addModifier({ source: 'field', target: 'heal', stands_in: 'craft', swaps: ['ability', 'trained', 'untrained'] });
  assert.equal(g.resolve('heal'), 7, 'its own untrained line goes too');
  add('gloves', 'heal', 1, 'item'); add('lens', 'craft', 2, 'item');
  assert.equal(g.resolve('heal'), 9, 'two item bonuses: the higher');
  for (const n of ['craft', 'heal']) add('fear', n, -1);
  add('curse', 'craft', -1);
  assert.equal(g.resolve('heal'), 7, "one that reaches both counts once, and the other's own penalty counts");
  add('tools', 'craft', 5, undefined, { situation: 'to repair' }); add('kit', 'heal', 3, undefined, { situation: 'to treat' });
  const on = (situation) => g.view([{ situation }]).resolve('heal');
  assert.deepEqual([on('to repair'), on('to treat'), g.situational('heal').map((s) => s.against)], [7, 10, ['to treat']]);
  const why = () => Object.fromEntries(g.explain('heal').modifiers.filter((m) => !m.kept).map((m) => [`${m.source}${m.stands_in ? '>' : ''} ${m.bonus_type}`, m.reason]));
  assert.deepEqual(why(), { 'feat untrained': 'craft stands in (field)', 'rules ability': 'craft stands in (field)', 'rules trained': 'craft stands in (field)', 'gloves item': 'item bonus: lens (craft) is higher' });
  const sum = ({ base, modifiers }) => modifiers.reduce((n, m) => (m.kept ? n + m.value : n), base);
  assert.equal(sum(g.explain('heal')), 7, 'explain() adds up');
  // Its own when that is as high.
  add('training', 'heal', 3, 'trained');
  add('blessing', 'heal', 10, 'ability');
  assert.equal(why()['rules> ability'], 'higher without craft');
  for (const bad of [{ value: 1, swaps: ['item'] }, {}, { swaps: [] }, { swaps: ['item'], bonus_type: 'item' }, { swaps: ['item'], op: 'set' }]) assert.throws(() => g.addModifier({ source: 'x', target: 'heal', stands_in: 'craft', ...bad }), /stands_in takes another node's name/);
  assert.throws(() => g.addModifier({ source: 'x', target: 'heal', stands_in: 'heal', swaps: ['item'] }), /stands_in takes/);
  g.addModifier({ source: 'y', target: 'craft', stands_in: 'heal', swaps: ['item'] });
  assert.throws(() => g.resolve('heal'), /cycle/);
});
