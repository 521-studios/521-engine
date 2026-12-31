// fc82 step 4, PR 3: build() and refsOf() (doc 14 §5), on small made-up records.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAG, build, refsOf } from '../src/index.js';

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
  assert.deepEqual(r.marks.filter((m) => m.code === 'superseded'), [{ code: 'superseded', step: 'L1', slot: 'root/level', by: 'L2', kind: 'info' }]);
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
  assert.deepEqual(r.marks, [{ code: 'nothing_new', step: 'A', slot: 'root/lore', by: ['f@C'], kind: 'info' }], 'C gives rank 2');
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

test('repeatable as a number (fc82.39, "up to three times"): copies past it are marked repeated, the rest aren\'t', () => {
  const many = (n) => ({ three: rec('three', { grants: ['a', 'b', 'c'].map((id) => ({ id, level: 1, ref: { id: 'h' } })) }), h: rec('h', { repeatable: n }) });
  const marks = (n) => codes(run(many(n), [choice('A', 'root/pick', { id: 'three' })]));
  assert.deepEqual([marks(3), marks(2), marks(true), marks(undefined)], [[], ['repeated'], [], ['repeated', 'repeated']]);
});

test('two records with one same_as are copies, and the one that allows more counts, whichever came first (fc82.63)', () => {
  const pair = (order, n) => ({ both: rec('both', { grants: order.map((id) => ({ id, level: 1, ref: { id } })) }), old: rec('old', { same_as: 'x' }), young: rec('young', { same_as: 'x', repeatable: n }) });
  const marks = (order, n) => run(pair(order, n), [choice('A', 'root/pick', { id: 'both' })]).marks.map((m) => [m.code, m.record]);
  for (const order of [['old', 'young'], ['young', 'old']]) assert.deepEqual([marks(order, true), marks(order, 2), marks(order)], [[], [], [['repeated', 'young']]], order.join());
});

test('a global node declared again with a different base is marked node_conflict, and its effects still apply', () => {
  const records = { h: rec('h', { nodes: { 'a.x': { base: 7 } }, effects: [{ target: 'a.x', value: 2 }] }) };
  const r = run(records, [choice('A', 'root/pick', { id: 'h' })]);
  assert.deepEqual(r.marks, [{ code: 'node_conflict', app: 'A', node: 'a.x', with: 'root', kind: 'fault' }]);
  assert.equal(r.graph.resolve('a.x'), 2);
});

test('a cycle drops its effects and marks their applications; a missing read drops its effect', () => {
  const records = {
    p: rec('p', { effects: [{ target: 'a.x', value: 1 }, { target: 'a.x', from: 'a.y' }] }),
    q: rec('q', { effects: [{ target: 'a.y', from: 'a.x' }, { target: 'a.y', from: 'nowhere' }] }),
  };
  const r = run(records, [choice('A', 'root/feat-a', { id: 'p' }), choice('B', 'root/feat-b', { id: 'q' })]);
  assert.deepEqual(r.marks.map(({ code, app, effect, effects }) => [code, app, effect ?? effects]).sort(), [['bad_reference', 'B', 1], ['cycle', 'A', [1]], ['cycle', 'B', [0]]]);
  assert.deepEqual([r.graph.resolve('a.x'), r.graph.resolve('a.y')], [1, 0]);
});

test('counts, pools, options, filters and distinct only mark; open lists what is left', () => {
  const records = { f: rec('f', { level: 1 }), g: rec('g', { level: 1 }), k: rec('k', { type: 'spell' }), u: rec('u') };
  const steps = [
    choice('A', 'root/feat-a', { id: 'f' }), choice('B', 'root/feat-b', { id: 'g' }), choice('C', 'root/feat-a', { id: 'u' }),
    choice('D', 'root/pick', { id: 'k' }), choice('E', 'root/boost', { value: 'x' }), choice('F', 'root/boost', { value: 'x' }), choice('G', 'root/boost', { value: 'y' }),
  ];
  // The smallest step ids are kept and the most recent marked, whatever the stored order (fc82.4, labs.md §5).
  const [r, back] = [steps, [...steps].reverse()].map((order) => run(records, order));
  assert.deepEqual(back.marks, r.marks);
  const by = (code) => r.marks.filter((m) => m.code === code).map((m) => m.step);
  assert.deepEqual(by('over_pool'), ['C']);
  assert.deepEqual(by('off_list'), ['D']);
  assert.deepEqual(by('not_distinct'), ['F']);
  assert.deepEqual(by('over_count'), ['G']);
  assert.equal(r.graph.resolve('a.x'), 2, 'marked answers stay applied');
  assert.ok(!r.open.includes('root/feat-a') && !r.open.includes('root/boost'));
  assert.ok(run(records, [choice('A', 'root/feat-a', { id: 'f' })]).open.includes('root/feat-b'));
  const unknown = build({ ...ROOT, choices: [...ROOT.choices, { id: 'odd', level: 1, from: { colour: 'red' } }] }, [choice('A', 'root/odd', { id: 'f' })], (ref) => records[ref.id]);
  assert.deepEqual(unknown.marks, [{ code: 'off_list', step: 'A', slot: 'root/odd', reason: 'unknown filter field colour', kind: 'rule' }]);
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

// Review of #92: each of these failed the build, or depended on stored order.
test('a filter naming a missing node marks its choice once and skips that check; malformed steps wait', () => {
  const root = { ...ROOT, choices: [...ROOT.choices, { id: 'odd', level: 1, count: 3, from: { type: { node: 'nope' }, level: { max: { node: 'gone' } }, traits: [null] } }] };
  const records = { f: rec('f', { level: 1 }) };
  const r = build(root, [choice('A', 'root/odd', { id: 'f' }), choice('B', 'root/odd', { id: 'f' }),
    { kind: 'choice', id: 'C', v: 1, params: { slot: 'root/pick', pick: null } }, { kind: 'choice', id: 'D', v: 1, params: {} }, { kind: 'equip', id: 'E', v: 1, params: {} }], (ref) => records[ref.id]);
  assert.deepEqual(r.marks.filter((m) => m.code === 'bad_reference').map((m) => m.node), ['nope', 'gone']);
  assert.deepEqual(r.marks.filter((m) => m.code === 'off_list').map((m) => m.reason), ['lacks traits ', 'lacks traits '], 'a null trait is a value, not a node');
  assert.deepEqual(['C', 'D', 'E'].map((id) => statusOf(r, id).reason), ['malformed step', 'malformed step', 'malformed step']);
});

test("a record that fails to load doesn't take the global nodes it declares", () => {
  const records = { bad: rec('bad', { nodes: { 'g.n': { base: 1 } }, effects: [{ target: 'g.n', op: 'bogus' }] }), ok: rec('ok', { nodes: { 'g.n': { base: 1 } }, effects: [{ target: 'g.n', value: 2 }] }) };
  const r = run(records, [choice('A', 'root/feat-a', { id: 'bad' }), choice('B', 'root/feat-b', { id: 'ok' })]);
  assert.deepEqual(r.marks.map((m) => m.code), ['bad_record']);
  assert.equal(r.graph.resolve('g.n'), 3);
});

test("a level outside the choice's range waits, a number choice's own node takes its pick, and ties don't depend on order", () => {
  const out = run({}, [choice('L', 'root/level', { number: 99 })]);
  assert.deepEqual([out.level, statusOf(out, 'L').status], [1, 'waiting']);
  const root = { ...ROOT, choices: [...ROOT.choices, { id: 'n', level: 1, number: { min: 0, max: 9 }, node: 'a.y' }] };
  const n = build(root, [choice('N', 'root/n', { number: 4 }), choice('X', 'root/boost', { number: 4 })], () => undefined);
  assert.deepEqual([n.graph.resolve('a.y'), statusOf(n, 'X').reason], [4, 'this slot takes a value pick']);
  const records = { h: rec('h') };
  const steps = [choice('L2', 'root/level', { number: 3 }), choice('L1', 'root/level', { number: 3 }), choice('B', 'root/feat-b', { id: 'h' }), choice('A', 'root/feat-a', { id: 'h' }),
    choice('S2', 'root/lore', { value: 'legal', name: 'Two' }), choice('S1', 'root/lore', { value: 'legal', name: 'One' })];
  for (const order of [steps, [...steps].reverse()]) {
    const r = run(records, order);
    assert.deepEqual(r.marks.filter((m) => m.code !== 'over_count').map(({ code, step, by, app, first }) => ({ code, step, by, app, first })), [
      { code: 'superseded', step: 'L2', by: 'L1', app: undefined, first: undefined },
      { code: 'repeated', step: undefined, by: undefined, app: 'B', first: 'A' },
      { code: 'nothing_new', step: 'S2', by: ['root-record@S1'], app: undefined, first: undefined },
    ]);
    assert.equal(r.graph.explain('rank.t.legal').data.label, 'One');
  }
});

test('a negative count marks every pick; refs of two versions are two records', () => {
  const root = { ...ROOT, choices: [...ROOT.choices, { id: 'none', level: 1, count: -1, options: ['x', 'y'], effects: [{ target: 'a.{pick}', value: 1 }] }] };
  const r = build(root, [choice('A', 'root/none', { value: 'x' }), choice('B', 'root/none', { value: 'y' })], () => undefined);
  assert.deepEqual(r.marks.map((m) => m.step), ['A', 'B']);
  const v = (version) => ({ entry_id: 'e1', version });
  assert.deepEqual(refsOf(ROOT, [choice('A', 'root/pick', v('1.3')), choice('B', 'root/pick', v('1.4'))]), [v('1.3'), v('1.4')]);
});

// 521-Architect's review of #92.
test("whether an expansion runs doesn't depend on which record applied first", () => {
  const records = { k: rec('k', { nodes: { 'rank.t.legal': { base: 1, data: { fold: 'rank' } } } }) };
  const steps = [choice('A', 'root/pick', { id: 'k' }), choice('B', 'root/lore', { value: 'legal' })];
  const seen = [steps, [...steps].reverse()].map((order) => {
    const r = run(records, order);
    return [r.marks, r.graph.resolve('rank.t.legal'), statusOf(r, 'B').status];
  });
  assert.deepEqual(seen[0], seen[1]);
  assert.deepEqual(seen[0], [[{ code: 'node_conflict', app: 'A', node: 'rank.t.legal', with: 'root/new:thing:legal', kind: 'fault' }], 1, 'applied']);
});

test('{app} in a choice is its application: in effects, count, pool and filter', () => {
  const records = { f: rec('f', { nodes: { 'f.{app}.n': { base: 1 } }, choices: [{ id: 'c', level: 1, count: { node: 'f.{app}.n', plus: 1 }, options: ['x', 'y'], effects: [{ target: 'f.{app}.n', value: 5 }] }] }) };
  const r = run(records, [choice('A', 'root/pick', { id: 'f' }), choice('B', 'A/c', { value: 'x' })]);
  assert.deepEqual([r.marks, r.graph.resolve('f.A.n'), r.open], [[], 6, ['root/level', 'root/feat-a', 'root/feat-b', 'root/boost', 'root/lore', 'A/c']]);
});

test('a pick of the wrong shape waits; an equip with replaces or worn waits; inherited keys are plain names', () => {
  const records = { f: rec('f') };
  const r = run(records, [choice('A', 'root/pick', { value: 'x' }), choice('B', 'root/boost', { id: 'f' }), choice('C', 'root/level', { value: 'x' }),
    { kind: 'equip', id: 'E', v: 1, params: { item: { id: 'f' }, replaces: 'base.strike.club.0' } }]);
  assert.deepEqual(['A', 'B', 'C', 'E'].map((id) => statusOf(r, id).reason),
    ['this slot takes a record pick', 'this slot takes a value pick', 'this slot takes a number pick', 'replaces and worn are not supported yet']);
  const odd = { ...ROOT, choices: [{ id: 'a', level: 1, new: 'constructor', effects: [{ target: 'a.{pick}', value: 1 }] }, { id: 'b', level: 1, from: { list: 'constructor' }, effects: [{ target: 'a.{pick}', value: 1 }] }] };
  const o = build(odd, [choice('A', 'root/a', { value: 'z' }), choice('B', 'root/b', { value: 'x' })], () => undefined);
  assert.deepEqual([statusOf(o, 'A').reason, o.marks.map((m) => m.reason)], ['no node a.z', ['not on list constructor']]);
});

test('two of one weapon share its nodes and damage; an equipped item is never repeated', () => {
  const dagger = rec('dagger', { type: 'weapon', nodes: { 'strikes.dagger.attack': { base: 0 } },
    damage: { 'strikes.dagger.damage': { pointer: '/d', components: [{ count: 1, die: 4, flat: 0, type: 'piercing' }] } },
    effects: [{ target: 'strikes.dagger.attack', value: 1, bonus_type: 'item' }] });
  const equip = (id) => ({ kind: 'equip', id, v: 1, params: { item: { id: 'dagger' } } });
  const r = run({ dagger }, [equip('E1'), equip('E2')]);
  // Both copies' effects apply to the shared Strike (§1), so an untyped +1 counts twice; a typed one stacks by its rule.
  assert.deepEqual([r.marks, r.graph.resolve('strikes.dagger.attack')], [[], 2]);
});

test('many cycles drop in few rounds; a missing pool names its choices; distinct ignores the version', () => {
  const n = 400;
  const records = { loop: rec('loop', { effects: Array.from({ length: n }, () => ({ target: 'a.x', from: 'a.x' })) }) };
  const r = run(records, [choice('A', 'root/pick', { id: 'loop' })]);
  // One mark for the application, every effect listed (fc82.19).
  assert.deepEqual(r.marks.map(({ code, app, effects, path }) => [code, app, effects.length, effects.slice(0, 3), path]), [['cycle', 'A', n, [0, 1, 2], ['a.x', 'a.x']]]);
  const root = { ...ROOT, choices: [{ id: 'p', level: 1, pool: 'nope', options: ['x'], effects: [{ target: 'a.{pick}', value: 1 }] }, { id: 'q', level: 1, pool: 'nope', distinct: true, from: { type: 'feat' } }] };
  const v = (version) => ({ entry_id: 'e1', version });
  const two = build(root, [choice('A', 'root/q', v('1.3')), choice('B', 'root/q', v('1.4'))], () => rec('f'));
  assert.deepEqual(two.marks, [{ code: 'repeated', app: 'B', record: 'f', first: 'A', kind: 'rule' }, { code: 'not_distinct', step: 'B', slot: 'root/q', by: 'A', kind: 'rule' }, { code: 'bad_reference', slots: ['root/p', 'root/q'], node: 'nope', kind: 'fault' }]);
});

// fc82 step 4 PR 4 (521-Architect, #92): each equipped weapon is its own Strike, so a weapon record puts {app} in
// every node it owns, damage included.
test('{app} in a pointer is one segment: a granted application path is escaped', () => {
  const dag = new DAG();
  dag.load({ id: 'fist', nodes: { 'strikes.{app}.attack': { base: 3, pointer: '/strikes/{app}' } } }, undefined, { app: 'root/x/fist' });
  assert.deepEqual(dag.applyTo({ strikes: { 'root/x/fist': 0 } }), { strikes: { 'root/x/fist': 3 } });
});

test('two equipped daggers are two Strikes: no marks, and an effect on one leaves the other alone', () => {
  const dagger = rec('dagger', { type: 'weapon', nodes: { 'strikes.{app}.attack': { base: 0 } },
    damage: { 'strikes.{app}.damage': { pointer: '/strikes/{app}/damage', components: [{ count: 1, die: 4, flat: 0, type: 'piercing' }] } },
    effects: [{ target: 'strikes.{app}.attack', value: 1, bonus_type: 'item' }, { target: 'strikes.{app}.damage.0.flat', from: 'a.x' }] });
  const rune = rec('rune', { effects: [{ target: 'strikes.E1.attack', value: 2, bonus_type: 'status' }] });
  const equip = (id) => ({ kind: 'equip', id, v: 1, params: { item: { id: 'dagger' } } });
  const r = run({ dagger, rune }, [equip('E1'), equip('E2'), choice('R', 'root/pick', { id: 'rune' })]);
  assert.deepEqual(r.marks, []);
  assert.deepEqual([r.graph.resolve('strikes.E1.attack'), r.graph.resolve('strikes.E2.attack')], [3, 1]);
  assert.deepEqual(r.graph.names().filter((n) => n.includes('damage.0.count')).sort(), ['strikes.E1.damage.0.count', 'strikes.E2.damage.0.count']);
});

test('a node over its data.max is marked over_max once, and its value stands', () => {
  const root = { ...ROOT, nodes: { ...ROOT.nodes, worn: { base: 0, data: { max: 1 } } } };
  const suit = rec('suit', { repeatable: true, effects: [{ target: 'worn', value: 1 }] });
  const r = (picks) => build(root, picks.map((slot, i) => choice(`S${i}`, `root/${slot}`, { id: 'suit' })), (ref) => ({ suit })[ref.id]);
  assert.deepEqual(r(['pick']).marks.filter((m) => m.code === 'over_max'), []);
  const two = r(['pick', 'feat-a', 'feat-b']);
  assert.deepEqual(two.marks.filter((m) => m.code === 'over_max'), [{ code: 'over_max', node: 'worn', max: 1, value: 3, apps: ['S0', 'S1', 'S2'], kind: 'rule' }]);
  assert.equal(two.graph.resolve('worn'), 3);  // A node with {app} in its name is checked as each application fills it.
  const own = rec('own', { nodes: { 'n.{app}': { base: 0, data: { max: 0 } } }, effects: [{ target: 'n.{app}', value: 1 }] });
  const marks = build(root, [choice('O', 'root/pick', { id: 'own' })], (ref) => ({ own })[ref.id]).marks.filter((m) => m.code === 'over_max');
  assert.deepEqual(marks, [{ code: 'over_max', node: 'n.O', max: 0, value: 1, apps: ['O'], kind: 'rule' }]);
});

test('an option with when is on the list while its node is in range, inclusive; a missing node is bad_reference, unchecked (fc82.6.1)', () => {
  const when = (w, access) => ({ ...ROOT, choices: [...ROOT.choices, { id: 'w', level: 1, options: ['x', { id: 'y', when: w }], ...(access ? { access } : {}), effects: [{ target: 'a.y', value: 1 }] }] });
  const marks = (root, value, more = []) => build(root, [...more, choice('A', 'root/w', { value })], (ref) => ({}[ref.id])).marks.map((m) => [m.code, m.reason ?? m.node]);
  const bump = () => [choice('B', 'root/boost', { value: 'x' })];
  // a.x is 0, or 1 after a boost: the node a pick elsewhere moves.
  assert.deepEqual([marks(when({ node: 'a.x', min: 1 }), 'y'), marks(when({ node: 'a.x', min: 1 }), 'y', bump())], [[['off_list', 'not in options']], []]);
  assert.deepEqual([marks(when({ node: 'a.x', max: 0 }), 'y'), marks(when({ node: 'a.x', max: 0 }), 'y', bump())], [[], [['off_list', 'not in options']]]);
  assert.deepEqual(marks(when({ node: 'a.x', min: 0, max: 0 }), 'y'), [], 'both bounds inclusive');
  assert.deepEqual(marks(when({ node: 'a.x', min: 1 }), 'x'), [], 'a plain option is unconditional');
  // access offers values off the list, not an option whose when fails.
  assert.deepEqual([marks(when({ node: 'a.x', min: 1 }, true), 'y'), marks(when({ node: 'a.x', min: 1 }, true), 'z')], [[['off_list', 'not in options']], [['off_list', 'needs access, ask your GM']]]);
  assert.deepEqual(marks(when({ node: 'no.such', min: 1 }), 'y'), [['bad_reference', 'no.such']]);
});

// fc82.44 and fc82.45 (doc 14 §4, §5).
const SKILLS = {
  id: 'skills', nodes: { level: { base: 1 }, 'rank.s.climb': { base: 0, data: { fold: 'rank' } }, 'rank.s.swim': { base: 0, data: { fold: 'rank' } } },
  expansions: { s: { names: { end: '_lore', text: 'not a skill or a Lore' }, nodes: { 'rank.s.{new}': { base: 0, data: { fold: 'rank' } } }, effects: [] } },
  choices: [
    { id: 'level', level: 1, number: { min: 1, max: 20 }, node: 'level' },
    { id: 'train', level: 1, count: 3, from: { list: 's' }, new: 's', effects: [{ target: 'rank.s.{pick}', op: 'rank', value: 1 }] },
    { id: 'raise', level: 3, count: 3, from: { list: 's' }, new: 's', effects: [{ target: 'rank.s.{pick}', op: 'increase' }] },
    { id: 'late', level: 7, count: 3, from: { list: 's' }, new: 's', effects: [{ target: 'rank.s.{pick}', op: 'rank', value: 1 }] },
    { id: 'own', level: 1, count: 3, new: 's', effects: [{ target: 'rank.s.{pick}', op: 'rank', value: 1 }] },
    { id: 'use', level: 1, count: 3, from: { list: 's' }, made: 's', when: { node: 'rank.s.{pick}', min: 1 }, distinct: 'use' },
    { id: 'use-2', level: 1, options: ['climb', { id: 'swim', when: { node: 'level', min: 5 } }], made: 's', when: { node: 'rank.s.{pick}', min: 1, max: 2 }, distinct: 'use' },
  ],
};
const skills = (level, picks, order = (x) => x) => {
  const r = build(SKILLS, order([choice('L', 'root/level', { number: level }), ...picks.map(([slot, value], i) => choice(`S${i}`, `root/${slot}`, { value }))]), () => null, { lists: { s: ['climb', 'swim'] } });
  return Object.assign(r, { got: r.marks.map((m) => [m.step, m.code, m.reason ?? m.by]) });
};

test('new beside a list makes what the list lacks, by names the expansion allows; made only takes what is made', () => {
  assert.deepEqual([skills(3, [['train', 'sea_lore'], ['raise', 'sea_lore']]), skills(3, [['raise', 'sea_lore']])].map((r) => [r.got, r.graph.resolve('rank.s.sea_lore')]), [[[], 2], [[], 1]]);
  for (const slot of ['train', 'own']) {
    const typo = skills(1, [[slot, 'clmb']]);
    assert.deepEqual([typo.got, typo.graph.resolve('rank.s.clmb')], [[['S0', 'off_list', 'not a skill or a Lore']], 1], 'made and applied, but marked');
  }
  assert.deepEqual(skills(1, [['own', 'climb']]).got, [['S0', 'off_list', 'not a new s']]);
  assert.deepEqual(skills(1, [['use', 'sea_lore'], ['use-2', 'air_lore']]).got, [['S0', 'off_list', 'not on list s'], ['S1', 'off_list', 'not in options']], 'no bad_reference for a Lore nobody made');
  assert.deepEqual(skills(1, [['train', 'sea_lore'], ['train', 'air_lore'], ['use', 'sea_lore'], ['use-2', 'air_lore']]).got, []);
});

test("a choice's when reads its pick's node, after the list, and with an option's own", () => {
  assert.deepEqual(skills(1, [['use', 'climb']]).got, [['S0', 'off_list', 'needs rank.s.climb at 1 or more']]);
  assert.deepEqual(skills(1, [['train', 'swim'], ['use-2', 'swim']]).got, [['S1', 'off_list', 'not in options']]);
  assert.deepEqual([skills(5, [['use-2', 'swim']]).got, skills(5, [['train', 'swim'], ['use-2', 'swim']]).got], [[['S0', 'off_list', 'needs rank.s.swim at 1 or more']], []]);
  assert.deepEqual(skills(3, [['train', 'climb'], ['raise', 'climb'], ['raise', 'climb'], ['use-2', 'climb']]).got, [['S3', 'off_list', 'needs rank.s.climb at 2 or less']]);
});

test("an option's own access asks, once its when holds", () => {
  const record = { ...SKILLS, choices: [SKILLS.choices[0], { id: 'c', level: 1, options: [{ id: 'x', access: ['uncommon'], when: { node: 'level', min: 5 } }] }] };
  const why = (level) => build(record, [choice('L', 'root/level', { number: level }), choice('S', 'root/c', { value: 'x' })], () => null, { lists: { s: ['climb'] } }).marks.map((m) => [m.kind, m.reason]);
  assert.deepEqual([why(3), why(5)], [[['rule', 'not in options']], [['ask', 'needs access, ask your GM: uncommon']]]);
});

test('a distinct group spans slots: the later step is marked, with the one that has it, in either stored order', () => {
  for (const order of [(x) => x, (x) => [...x].reverse()]) {
    assert.deepEqual(skills(1, [['train', 'climb'], ['use-2', 'climb'], ['use', 'climb']], order).got, [['S2', 'not_distinct', 'S1']]);
  }
});

test('over_rank: an increase past what its level allows is marked, the newest first, and stays applied', () => {
  const record = { ...SKILLS, choices: [...SKILLS.choices, ...[3, 5, 7, 15].map((l) => ({ id: `up-${l}`, level: l, count: 3, from: { list: 's' }, new: 's', rank_levels: { 3: 7, 4: 15 }, effects: [{ target: 'rank.s.{pick}', op: 'increase' }] }))] };
  const up = (level, slots, order = (x) => x) => {
    const r = build(record, order([choice('L', 'root/level', { number: level }), ...slots.map((s, i) => choice(`S${i}`, `root/${s}`, { value: 'climb' }))]), () => null, { lists: { s: ['climb', 'swim'] } });
    return [r.graph.resolve('rank.s.climb'), ...r.marks.filter((m) => m.code === 'over_rank').map((m) => [m.step, m.kind, m.node, m.rank, m.needs])];
  };
  for (const order of [(x) => x, (x) => [...x].reverse()]) {
    assert.deepEqual(up(5, ['train', 'up-3', 'up-5'], order), [3, ['S2', 'rule', 'rank.s.climb', 3, 7]], 'master at 5th');
    assert.deepEqual(up(20, ['up-5', 'up-3', 'train'], order), [3, ['S0', 'rule', 'rank.s.climb', 3, 7]], 'by the slot\'s level, not the character\'s or the step\'s');
    assert.deepEqual(up(5, ['train', 'up-5', 'up-5'], order), [3, ['S2', 'rule', 'rank.s.climb', 3, 7]], 'two at one level: the newer');
    assert.deepEqual(up(20, ['train', 'up-3', 'up-7', 'up-15'], order), [4], 'as print allows');
    assert.deepEqual(up(20, ['train', 'up-3', 'up-7', 'up-7'], order), [4, ['S3', 'rule', 'rank.s.climb', 4, 15]], 'legendary at 7th');
  }
  assert.deepEqual(up(20, ['train', 'up-3', 'up-7', 'up-15', 'up-15']), [4], 'an increase on a legendary rank is nothing_new, not over_rank');
  assert.deepEqual(up(3, ['up-3', 'train']), [2], 'trained and expert need no level');
  assert.deepEqual(up(3, ['up-5']), [0], 'a slot not reached yet');
  assert.deepEqual(up(3, ['train', 'raise', 'raise']), [3], 'a choice without rank_levels');
});

test('nothing_new: an increase on a rank already legendary, by its level; a temporary rank is not a rank to build on', () => {
  const many = (level, ...slots) => skills(level, slots.map((x) => [x, 'climb'])).got;
  const legend = { ...SKILLS, choices: [...SKILLS.choices, { id: 'legend', level: 7, options: ['climb'], effects: [{ target: 'rank.s.{pick}', op: 'rank', value: 4 }] }, { id: 'brief', level: 1, options: ['climb'], effects: [{ target: 'rank.s.{pick}', op: 'rank', value: 4, temporary: true }] }, { id: 'up', level: 9, from: { list: 's' }, effects: [{ target: 'rank.s.{pick}', op: 'increase' }] }] };
  const got = (...slots) => build(legend, [choice('L', 'root/level', { number: 9 }), ...slots.map((x, i) => choice(`S${i}`, `root/${x}`, { value: 'climb' }))], () => null, { lists: { s: ['climb', 'swim'] } }).marks.map((m) => [m.step, m.code, m.by]);
  assert.deepEqual(many(3, 'train', 'raise', 'raise', 'raise'), [], 'the third makes it legendary');
  assert.deepEqual(got('legend', 'up'), [['S1', 'nothing_new', ['skills@S0']]]);
  assert.deepEqual(got('legend', 'raise'), [], 'raised at 3rd, before it was legendary');
  assert.deepEqual(got('brief', 'up'), []);
});

test('nothing_new: a rank already there before its level, increases included, or given at its level', () => {
  const climb = (level, ...slots) => skills(level, slots.map((s) => [s, 'climb'])).got;
  assert.deepEqual(climb(7, 'late', 'raise'), [['S0', 'nothing_new', ['skills@S1']]], 'trained by the increase at 3rd');
  assert.deepEqual(climb(3, 'train', 'raise'), []);
  assert.deepEqual(climb(7, 'late', 'train'), [['S0', 'nothing_new', ['skills@S1']]], 'the lower level gives it, whatever the step ids');
  assert.deepEqual(climb(1, 'train', 'train', 'train'), [['S2', 'nothing_new', ['skills@S0']], ['S1', 'nothing_new', ['skills@S0']]], 'one is left');
});

test('drops and fixes (fc82.66): a record picked on another replaces parts of it and answers its choice; naming nothing does nothing', () => {
  const base = { grants: [{ id: 'g', level: 1, ref: { id: 'feature' } }], effects: [{ target: 'x', value: 1 }, { target: 'y', value: 2 }], choices: [{ id: 'arch', level: 1, optional: true }, { id: 'slot', level: 1 }] };
  const records = (arch) => ({ cls: rec('cls', { ...base, nodes: { x: { base: 0 }, y: { base: 0 }, z: { base: 0 } } }), feature: rec('feature', { effects: [{ target: 'z', value: 4 }], choices: [{ id: 'more', level: 1 }] }),
    arch: rec('arch', { name: 'Arch', ...arch }), it: rec('it', { effects: [{ target: 'x', value: 10 }] }), other: rec('other') });
  const go = (arch, ...more) => {
    const r = run(records(arch), [choice('A', 'root/pick', { id: 'cls' }), choice('B', 'A/arch', { id: 'arch' }), ...more]);
    return [['x', 'y', 'z'].map((n) => r.graph.resolve(n)), r.marks.map((m) => [m.code, m.kind, m.reason ?? m.node ?? m.slot]), r.open.filter((x) => x.startsWith('A/')), r.replaced?.map((x) => x.name)];
  };
  const fixes = [{ id: 'f', slot: 'slot', ref: { id: 'it', name: 'It' } }];
  assert.deepEqual(go({}), [[1, 2, 4], [], ['A/slot', 'A/g/more'], undefined]);
  assert.deepEqual(go({ drops: [{ name: 'X', effects: ['x'] }, { name: 'G', grant: 'g' }], fixes }), [[10, 2, 0], [], [], ['X', 'G']]);
  assert.deepEqual(go({ fixes }, choice('C', 'A/slot', { id: 'it' }))[1], []);
  assert.deepEqual(go({ fixes }, choice('C', 'A/slot', { id: 'other' })), [[1, 2, 4], [['off_list', 'rule', 'Arch gives It']], ['A/g/more'], undefined]);
  assert.deepEqual(go({ drops: [{ name: 'Q', effects: ['q'] }, { name: 'H', grant: 'h' }], fixes: [{ id: 'f', slot: 'none', ref: { id: 'it' } }] }), [[1, 2, 4], [], ['A/slot', 'A/g/more'], undefined]);
});
