// fc82 step 4, PR 3: build() and refsOf() (doc 14 §5), on small made-up records.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build, refsOf } from '../src/index.js';

const ROOT = {
  id: 'root-record',
  nodes: { level: { base: 1 }, 'a.x': { base: 0 }, 'a.y': { base: 0 }, feats: { base: 2 }, 'rank.r': { base: 0, data: { fold: 'rank' } } },
  choices: [
    { id: 'level', level: 1, number: { min: 1, max: 20 }, node: 'level' },
    { id: 'pick', level: 1, from: { type: 'feat' } },
    { id: 'feat-a', level: 1, pool: 'feats', from: { type: 'feat' } },
    { id: 'feat-b', level: 1, pool: 'feats', from: { type: 'feat' } },
    { id: 'boost', level: 1, count: 2, distinct: true, options: ['x', 'y'], effects: [{ target: 'a.{pick}', value: 1 }] },
    { id: 'late', level: 5, options: ['x'], effects: [{ target: 'a.{pick}', value: 10 }] },
    { id: 'lore', level: 1, new: 'thing', effects: [{ target: 'rank.t.{pick}', op: 'rank', value: 1 }] },
  ],
  expansions: { thing: { nodes: { 'rank.t.{new}': { base: 0, data: { fold: 'rank' } } }, effects: [] } },
};
const rec = (id, rest = {}) => ({ id, type: 'feat', ...rest });
const choice = (id, slot, pick, rest = {}) => ({ kind: 'choice', id, v: 1, params: { slot, pick }, ...rest });
const run = (records, steps, opts) => build(ROOT, steps, (ref) => records[ref.id], opts);
const codes = (r) => r.marks.map((m) => m.code).sort();
const statusOf = (r, id) => r.steps.find((s) => s.id === id);

test('the highest level answer counts, the rest are superseded, and slots open on it', () => {
  const steps = [choice('L1', 'root/level', { number: 3 }), choice('L2', 'root/level', { number: 5 }), choice('S', 'root/late', { value: 'x' })];
  const r = run({}, steps);
  assert.equal(r.level, 5);
  assert.equal(r.graph.resolve('level'), 5);
  assert.equal(r.graph.resolve('a.x'), 10);
  assert.deepEqual(r.marks.filter((m) => m.code === 'superseded'), [{ code: 'superseded', step: 'L1', slot: 'root/level', by: 'L2' }]);
  const one = run({}, [choice('S', 'root/late', { value: 'x' })]);
  assert.deepEqual([one.level, statusOf(one, 'S').status, one.open.includes('root/level')], [1, 'waiting', true]);
});

test('steps apply in any order; a switched-off step is off', () => {
  const records = { f: rec('f', { choices: [{ id: 'inner', level: 1, options: ['y'], effects: [{ target: 'a.{pick}', value: 3 }] }] }) };
  const steps = [choice('A', 'root/pick', { id: 'f' }), choice('B', 'A/inner', { value: 'y' }), choice('C', 'root/boost', { value: 'x' }, { on: false })];
  for (const order of [steps, [...steps].reverse()]) {
    const r = run(records, order);
    assert.equal(r.graph.resolve('a.y'), 3);
    assert.deepEqual(['A', 'B', 'C'].map((id) => statusOf(r, id).status), ['applied', 'applied', 'off']);
  }
});

test('a missing record leaves the build unfinished; a record that does not exist waits with its reason', () => {
  const unfetched = build(ROOT, [choice('A', 'root/pick', { id: 'later' })], () => undefined);
  assert.deepEqual([unfetched.status, unfetched.missing, statusOf(unfetched, 'A').reason], ['unfinished', [{ id: 'later' }], 'not fetched']);
  const gone = build(ROOT, [choice('A', 'root/pick', { id: 'gone' })], () => null);
  assert.deepEqual([gone.status, statusOf(gone, 'A').reason], ['done', 'no such record']);
});

test('a value pick that is not a name, or whose target is missing, waits', () => {
  const r = run({}, [choice('A', 'root/boost', { value: 'X!' }), choice('B', 'root/late', { value: 'x' })]);
  assert.deepEqual([statusOf(r, 'A').reason, statusOf(r, 'B').reason], ['not a valid name', 'no slot yet']);
  const t = run({}, [choice('A', 'root/boost', { value: 'z' })]);
  assert.equal(statusOf(t, 'A').reason, 'no node a.z');
});

test('an expansion runs once, under new, and two picks of one name share it', () => {
  const records = { f: rec('f', { choices: [{ id: 'lore', level: 1, new: 'thing', effects: [{ target: 'rank.t.{pick}', op: 'rank', value: 2 }] }] }) };
  const r = run(records, [choice('A', 'root/lore', { value: 'legal', name: 'Legal Lore' }), choice('B', 'root/pick', { id: 'f' }), choice('C', 'B/lore', { value: 'legal' })]);
  assert.deepEqual(r.marks, []);
  assert.equal(r.graph.resolve('rank.t.legal'), 2);
  assert.equal(r.graph.explain('rank.t.legal').data.label, 'Legal Lore');
  assert.deepEqual(r.applications.map((a) => a.path), ['root', 'B']);
});

test('a grant loop is skipped and marked; a second copy of a record that is not repeatable is marked repeated', () => {
  const records = { g: rec('g', { grants: [{ id: 'again', level: 1, ref: { id: 'g' } }] }), h: rec('h', { nodes: { 'a.h': { base: 1 } } }) };
  const r = run(records, [choice('A', 'root/pick', { id: 'g' }), choice('B', 'root/feat-a', { id: 'h' }), choice('C', 'root/feat-b', { id: 'h' })]);
  assert.deepEqual(codes(r), ['grant_loop', 'repeated']);
  assert.equal(r.graph.resolve('a.h'), 1, 'the second copy shares the node');
});

test('a global node declared again with a different base is marked node_conflict, and its effects still apply', () => {
  const records = { h: rec('h', { nodes: { 'a.x': { base: 7 } }, effects: [{ target: 'a.x', value: 2 }] }) };
  const r = run(records, [choice('A', 'root/pick', { id: 'h' })]);
  assert.deepEqual(r.marks, [{ code: 'node_conflict', app: 'A', node: 'a.x', with: 'root' }]);
  assert.equal(r.graph.resolve('a.x'), 2);
});

test('a cycle drops its effects and marks their applications; a missing read drops its effect', () => {
  const records = {
    p: rec('p', { effects: [{ target: 'a.x', value: 1 }, { target: 'a.x', from: 'a.y' }] }),
    q: rec('q', { effects: [{ target: 'a.y', from: 'a.x' }, { target: 'a.y', from: 'nowhere' }] }),
  };
  const r = run(records, [choice('A', 'root/feat-a', { id: 'p' }), choice('B', 'root/feat-b', { id: 'q' })]);
  assert.deepEqual(r.marks.map(({ code, app, effect }) => [code, app, effect]).sort(), [['bad_reference', 'B', 1], ['cycle', 'A', 1], ['cycle', 'B', 0]]);
  assert.deepEqual([r.graph.resolve('a.x'), r.graph.resolve('a.y')], [1, 0]);
});

test('counts, pools, options, filters and distinct only mark; open lists what is left', () => {
  const records = { f: rec('f', { level: 1 }), g: rec('g', { level: 1 }), k: rec('k', { type: 'spell' }), u: rec('u') };
  const r = run(records, [
    choice('A', 'root/feat-a', { id: 'f' }), choice('B', 'root/feat-b', { id: 'g' }), choice('C', 'root/feat-a', { id: 'u' }),
    choice('D', 'root/pick', { id: 'k' }), choice('E', 'root/boost', { value: 'x' }), choice('F', 'root/boost', { value: 'x' }), choice('G', 'root/boost', { value: 'y' }),
  ]);
  const by = (code) => r.marks.filter((m) => m.code === code).map((m) => m.step);
  assert.deepEqual(by('over_pool'), ['C']);
  assert.deepEqual(by('off_list'), ['D']);
  assert.deepEqual(by('not_distinct'), ['F']);
  assert.deepEqual(by('over_count'), ['G']);
  assert.equal(r.graph.resolve('a.x'), 2, 'marked answers stay applied');
  assert.ok(!r.open.includes('root/feat-a') && !r.open.includes('root/boost'));
  assert.ok(run(records, [choice('A', 'root/feat-a', { id: 'f' })]).open.includes('root/feat-b'));
  const unknown = build({ ...ROOT, choices: [...ROOT.choices, { id: 'odd', level: 1, from: { colour: 'red' } }] }, [choice('A', 'root/odd', { id: 'f' })], (ref) => records[ref.id]);
  assert.deepEqual(unknown.marks, [{ code: 'off_list', step: 'A', slot: 'root/odd', reason: 'unknown filter field colour' }]);
});

test("an effect's own level above the character's doesn't count yet", () => {
  const records = { f: rec('f', { effects: [{ target: 'rank.r', op: 'rank', value: 1 }, { target: 'rank.r', op: 'rank', value: 2, level: 5 }] }) };
  assert.equal(run(records, [choice('A', 'root/pick', { id: 'f' })]).graph.resolve('rank.r'), 1);
  assert.equal(run(records, [choice('L', 'root/level', { number: 5 }), choice('A', 'root/pick', { id: 'f' })]).graph.resolve('rank.r'), 2);
});

test('refsOf lists the picks, the items and every grant it can see, once each', () => {
  const records = { f: rec('f', { grants: [{ id: 'g', level: 9, ref: { id: 'g' } }] }), g: rec('g') };
  const steps = [choice('A', 'root/pick', { id: 'f' }), choice('B', 'root/feat-a', { id: 'f' }), { kind: 'equip', id: 'E', v: 1, params: { item: { id: 'sword' } } }, choice('C', 'root/boost', { value: 'x' })];
  assert.deepEqual(refsOf(ROOT, steps, (ref) => records[ref.id]), [{ id: 'f' }, { id: 'g' }, { id: 'sword' }]);
});
