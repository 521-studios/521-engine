// fc82 step 4, PR 2: rank nodes (doc 14 §3), effect levels, module args, application paths, and structured resolve errors.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAG, Registry } from '../src/index.js';

const rankNode = { 'rank.skills.athletics': { base: 0, data: { fold: 'rank' } } };
const grant = (value, level) => ({ target: 'rank.skills.athletics', op: 'rank', value, ...(level === undefined ? {} : { level }) });
const increase = (level) => ({ target: 'rank.skills.athletics', op: 'increase', ...(level === undefined ? {} : { level }) });

function loadAll(objs) {
  const dag = new DAG();
  for (const [obj, opts] of objs) dag.load(obj, undefined, opts);
  return dag;
}

test('a rank folds level by level: trained at 1, increased at 3, granted expert at 5 is expert, not master', () => {
  const objs = [
    [{ id: 'root', nodes: rankNode }, { app: 'root', level: 0 }],
    [{ id: 'class', effects: [grant(1)] }, { app: 'root/class', level: 1 }],
    [{ id: 'skill-increase', effects: [increase()] }, { app: 'A', level: 3 }],
    [{ id: 'expertise', effects: [grant(2)] }, { app: 'B', level: 5 }],
  ];
  for (const order of [objs, [objs[0], ...objs.slice(1).reverse()]]) {
    const dag = loadAll(order);
    assert.equal(dag.resolve('rank.skills.athletics'), 2);
    const { steps, modifiers } = dag.explain('rank.skills.athletics');
    assert.deepEqual(steps, [{ level: 1, rank: 1, sources: ['class@root/class'] }, { level: 3, rank: 2, sources: ['skill-increase@A'] }]);
    assert.deepEqual(modifiers.filter((m) => !m.kept).map((m) => [m.source, m.reason]), [['expertise@B', 'rank: already 2 at level 5']]);
  }
});

test('a feat taken at 8 whose grant says level 1 folds at 8, after the increases at 3, 5 and 7', () => {
  const dag = loadAll([
    [{ id: 'root', nodes: rankNode, effects: [grant(1)] }, { app: 'root', level: 0 }],
    ...[3, 5, 7].map((l) => [{ id: `inc${l}`, effects: [increase()] }, { app: `I${l}`, level: l }]),
    [{ id: 'feat', effects: [grant(3, 1)] }, { app: 'F', level: 8 }],
  ]);
  assert.equal(dag.resolve('rank.skills.athletics'), 4, 'trained, then 2, 3, 4; master at 8 is already passed');
  const feat = dag.explain('rank.skills.athletics').modifiers.find((m) => m.source === 'feat@F');
  assert.deepEqual([feat.level, feat.kept], [8, false]);
});

test("an effect's own level counts when it is higher than its application's", () => {
  const dag = loadAll([
    [{ id: 'root', nodes: rankNode }, {}],
    [{ id: 'skilled', effects: [grant(1), grant(2, 5)] }, { app: 'S', level: 1 }],
    [{ id: 'inc', effects: [increase()] }, { app: 'I', level: 3 }],
  ]);
  assert.equal(dag.resolve('rank.skills.athletics'), 2, 'trained at 1, expert at 3; the expert grant at 5 changes nothing');
  assert.deepEqual(dag.explain('rank.skills.athletics').steps.map((s) => s.level), [1, 3]);
});

test('an increase past legendary is kept: false, with a reason', () => {
  const dag = loadAll([[{ id: 'root', nodes: rankNode, effects: [grant(4), increase()] }, {}]]);
  assert.equal(dag.resolve('rank.skills.athletics'), 4);
  const inc = dag.explain('rank.skills.athletics').modifiers.find((m) => m.op === 'increase');
  assert.deepEqual([inc.kept, inc.reason], [false, 'increase: already legendary (4) at level 0']);
});

test('a rank node takes only rank and increase, and rank ops need a rank node', () => {
  assert.throws(() => loadAll([[{ id: 'x', nodes: rankNode, effects: [{ target: 'rank.skills.athletics', value: 1 }] }, {}]]), /takes only ops rank and increase/);
  const dag = new DAG();
  dag.addModifier({ source: 'early', target: 'rank.skills.athletics', value: 1 });
  assert.throws(() => dag.load({ id: 'x', nodes: rankNode }), /already has op add/);
  assert.throws(() => loadAll([[{ id: 'x', nodes: { n: { base: 0 } }, effects: [{ target: 'n', op: 'rank', value: 1 }] }, {}]]), /needs a rank node/);
  assert.throws(() => loadAll([[{ id: 'x', nodes: rankNode, effects: [grant(5)] }, {}]]), /value from 0 to 4/);
  assert.throws(() => loadAll([[{ id: 'x', nodes: rankNode, effects: [{ ...increase(), value: 1 }] }, {}]]), /increase takes no value/);
  assert.throws(() => new DAG().addNode('r', { base: 0, data: { fold: 'sum' } }), /data.fold must be 'rank'/);
  // By wildcard, an add reaches a rank node and a rank op reaches a plain one: each is listed, kept: false.
  const wild = loadAll([[{ id: 'x', nodes: { ...rankNode, 'skills.athletics': { base: 0 } }, effects: [{ target: '*.skills.athletics', value: 1 }, { target: '*.athletics', op: 'increase' }] }, {}]]);
  assert.equal(wild.resolve('rank.skills.athletics'), 0);
  assert.equal(wild.resolve('skills.athletics'), 0);
  assert.deepEqual(wild.explain('skills.athletics').modifiers.map((m) => [m.op, m.kept, m.reason]), [['increase', false, 'increase: skills.athletics is not a rank node']]);
  assert.equal(wild.explain('rank.skills.athletics').modifiers[0].reason, 'add: a rank takes only rank and increase');
});

test('a node reads a rank like any other node', () => {
  const reg = new Registry();
  reg.addModule('cmp:01', ({ graph, args }) => graph.resolve(args.rank) * 2 + graph.resolve('level'));
  const dag = new DAG();
  dag.load({ id: 'root', nodes: { ...rankNode, level: { base: 3 }, 'skills.athletics': { base: 0 } }, effects: [grant(1)] }, reg);
  dag.load({ id: 'prof', effects: [{ target: 'skills.athletics', compute: 'cmp:01', args: { rank: 'rank.skills.athletics' } }] }, reg);
  assert.equal(dag.resolve('skills.athletics'), 5);
  const line = dag.explain('skills.athletics').modifiers[0];
  assert.deepEqual([line.args, line.reads], [{ rank: 'rank.skills.athletics' }, ['rank.skills.athletics', 'level']]);
  assert.throws(() => dag.addModifier({ source: 's', target: 'level', value: 1, args: {} }), /args must be an object, with a compute/);
});

test('an application path: effects take <id>@<app> as source, and {app} keeps two copies of a record apart', () => {
  const feat = { id: 'feat', nodes: { 'feats.{app}.uses': { base: 1 } }, effects: [{ target: 'feats.{app}.uses', value: 1 }, { target: 'total', from: 'feats.{app}.uses' }] };
  const dag = new DAG();
  dag.addNode('total');
  dag.load(feat, undefined, { app: '01JA' });
  dag.load(feat, undefined, { app: 'root/bonus-feat' });
  assert.equal(dag.resolve('feats.01JA.uses'), 2);
  assert.equal(dag.resolve('total'), 4);
  assert.deepEqual(dag.explain('total').modifiers.map((m) => m.source), ['feat@01JA', 'feat@root/bonus-feat']);
  dag.removeModifiersBySource('feat@01JA');
  assert.equal(dag.resolve('total'), 2);
});

test('a failed resolve throws with a code: cycle with its path and sources, a missing read, an unknown node', () => {
  const dag = new DAG();
  for (const n of ['a', 'x', 'y']) dag.addNode(n);
  dag.load({ id: 'A', effects: [{ target: 'x', from: 'y' }] }, undefined, { app: 'P' });
  dag.load({ id: 'B', effects: [{ target: 'y', from: 'x' }] });
  dag.addModifier({ source: 'C', target: 'a', from: 'x' });
  const cycle = (() => { try { dag.resolve('a'); } catch (e) { return e; } })();
  assert.deepEqual([cycle.code, cycle.path, cycle.sources], ['cycle', ['x', 'y', 'x'], [{ source: 'A@P', target: 'x', effect: 0, from: 'y' }, { source: 'B', target: 'y', effect: 0, from: 'x' }]]);
  assert.match(cycle.message, /^cycle: a -> x -> y -> x$/);
  // Started from y, the same cycle reads the same: from its smallest node.
  const again = (() => { try { dag.resolve('y'); } catch (e) { return e; } })();
  assert.deepEqual([again.path, again.sources], [cycle.path, cycle.sources]);
  dag.removeModifiersBySource('B');
  dag.addModifier({ source: 'D', target: 'y', from: 'nowhere' });
  assert.throws(() => dag.resolve('a'), (e) => e.code === 'missing_node' && e.node === 'nowhere' && e.by.source === 'D' && e.by.node === 'y');
  assert.throws(() => dag.resolve('zzz'), (e) => e.code === 'unknown_node' && e.node === 'zzz');
});

test('an append loads with a level, and {app} is filled in args', () => {
  const reg = new Registry();
  reg.addModule('cmp:02', ({ graph, args }) => graph.resolve(args.uses));
  const dag = new DAG();
  dag.addNode('t');
  dag.addDamage('strike', { pointer: '/d', components: [{ count: 1, die: 8, flat: 0, type: 'slashing' }] });
  dag.load({ id: 'f', nodes: { 'f.{app}.uses': { base: 3 } }, effects: [
    { target: 't', compute: 'cmp:02', args: { uses: 'f.{app}.uses' } },
    { target: 'strike', op: 'append', value: { count: 1, die: 6, type: 'fire' } },
  ] }, reg, { app: 'A$&', level: 3 });
  assert.equal(dag.resolve('t'), 3);
  assert.ok(dag.hasNode('f.A$&.uses'), 'an app id is used as is, $ and all');
  assert.equal(dag.explain('strike').formula, '1d8 slashing plus 1d6 fire');
  assert.throws(() => dag.load({ id: 'g', effects: [{ target: 't', value: 1, level: '3' }] }), /level must be a whole number/);
});

test('in one level, the highest grant counts and the lower one is listed as changing nothing', () => {
  const dag = loadAll([[{ id: 'root', nodes: rankNode }, {}], [{ id: 'a', effects: [grant(1)] }, { app: 'A', level: 1 }], [{ id: 'z', effects: [grant(3)] }, { app: 'Z', level: 1 }]]);
  assert.equal(dag.resolve('rank.skills.athletics'), 3);
  assert.deepEqual(dag.explain('rank.skills.athletics').modifiers.filter((m) => !m.kept).map((m) => m.source), ['a@A']);
});

test('a load that fails leaves no {app} node behind', () => {
  const dag = new DAG();
  assert.throws(() => dag.load({ id: 'f', nodes: { 'f.{app}.n': { base: 0 } }, effects: [{ target: 'f.{app}.n', op: 'nope' }] }, undefined, { app: 'A' }));
  assert.equal(dag.hasNode('f.A.n'), false);
});

test('on a rank node, a line that is not a rank op is listed without reading its from or compute', () => {
  const reg = new Registry();
  reg.addModule('cmp:0b', ({ graph }) => graph.resolve('n.b'));
  const dag = new DAG();
  dag.addNode('p.a', { base: 1, data: { fold: 'rank' } });
  dag.addNode('n.b');
  dag.addModifier({ source: 'R', target: 'p.a', op: 'rank', value: 2 });
  dag.addModifier({ source: 'W', target: 'p.*', from: 'nope' });
  dag.addModifier({ source: 'V', target: 'p.*', compute: reg.module('cmp:0b'), module: 'cmp:0b' });
  dag.addModifier({ source: 'L', target: 'n.b', from: 'p.a' });
  assert.equal(dag.resolve('p.a'), 2);
  assert.equal(dag.resolve('n.b'), 2);
  const listed = dag.explain('p.a').modifiers.filter((m) => !m.kept).map(({ source, from, module, value }) => ({ source, from, module, value }));
  assert.deepEqual(listed, [{ source: 'V', from: undefined, module: 'cmp:0b', value: undefined }, { source: 'W', from: 'nope', module: undefined, value: undefined }]);
});

test('errors name the exact effect: two like effects of one record differ by their index', () => {
  const dag = new DAG();
  for (const n of ['x', 'y']) dag.addNode(n);
  dag.load({ id: 'A', effects: [{ target: 'x', from: 'y' }, { target: 'x', from: 'gone' }] });
  assert.throws(() => dag.resolve('x'), (e) => e.code === 'missing_node' && e.node === 'gone' && e.by.effect === 1 && e.by.source === 'A');
  assert.throws(() => dag.addModifier({ source: 'C', target: 'x', value: 1, effect: -1 }), /effect must be an index/);
});

test('a rank node refuses data.min', () => {
  assert.throws(() => new DAG().addNode('r', { data: { fold: 'rank', min: 0 } }), /takes no data.min/);
});

test('temporary (fc82.39): a floor under the finished rank, kept apart as lasting; refused anywhere but op rank', () => {
  const temp = (value) => ({ ...grant(value), temporary: true });
  const rank = (...effects) => { const { resolved, lasting } = loadAll([[{ id: 'root', nodes: rankNode }], [{ id: 'a', effects }]]).explain('rank.skills.athletics'); return [resolved, lasting]; };
  assert.deepEqual([rank(temp(1)), rank(temp(1), increase(3)), rank(temp(1), grant(1, 5)), rank(temp(2), grant(1))], [[1, 0], [1, undefined], [1, undefined], [2, 1]]);
  for (const more of [{ op: 'add', value: 1 }, { op: 'increase' }, { op: 'append', value: { count: 1, die: 6, type: 'fire' } }, { entry: { id: 'x' } }, { op: 'rank', value: 1, temporary: 'yes' }]) {
    assert.throws(() => new DAG().addModifier({ source: 's', target: 'x', temporary: true, ...more }), /temporary is true, on op rank/, JSON.stringify(more));
  }
});
