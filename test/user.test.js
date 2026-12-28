// fc82.19 part b: checkUserRecord (doc 14 §7), and what build() does with user records.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { USER_CAPS, build, checkUserRecord, refsOf } from '../src/index.js';
import { TYPED_TARGETS } from '../pf2e/rules.js';

const ok = (r, opts) => checkUserRecord(r, opts);
const errs = (r) => checkUserRecord(r).errors;

test('a declarative record passes: effects, choices, grants, nodes, and json as plain data; text alone is enough', () => {
  const r = {
    id: 'user:lab-1', name: 'Gift of the sky', type: 'feat', text: 'A god gave you wings.', traits: ['divine'], level: 5,
    nodes: { 'gift.uses': { base: 1, data: { note: 'once a day' } } },
    effects: [{ target: 'speed.fly', value: 30, bonus_type: 'speed' }, { target: 'saves.*', value: 1, bonus_type: 'status', against: 'fear' },
      { target: 'strikes.*.*.attack', value: 2, where: { group: 'hammer' } }, { target: 'languages', op: 'add', entry: { id: 'aquan' } }],
    choices: [{ id: 'skill', level: 5, options: ['athletics', 'acrobatics'], effects: [{ target: 'rank.skills.{pick}', op: 'rank', value: 1 }] }],
    grants: [{ id: 'more', level: 5, ref: { json: { name: 'More' }, lab: { type: 'feat', id: 'lab-2' } } }],
    json: { name: 'Gift of the sky', anything: [{ deep: { enough: true } }] },
  };
  assert.deepEqual(ok(r), { ok: true, errors: [], hints: [] });
  assert.deepEqual(ok({ name: 'A blessing', text: 'Luck follows you.' }), { ok: true, errors: [], hints: [] });
});

test('code, stacking and expansions are refused, in effects and choice effects alike', () => {
  assert.deepEqual(errs({ stacking: {}, expansions: {}, requires: 'x' }), ['unknown field stacking', 'unknown field expansions', 'unknown field requires']);
  assert.deepEqual(errs({ effects: [{ target: 'a', compute: 'cmp:abc' }, { target: 'a', value: 1, condition: 'cmp:x', args: {} }] }),
    ["effects/0: compute isn't allowed in a user record", "effects/1: condition isn't allowed in a user record", "effects/1: args isn't allowed in a user record"]);
  assert.deepEqual(errs({ choices: [{ id: 'c', effects: [{ target: 'a', compute: 'cmp:abc' }], stacking: 1 }] }),
    ["choices/0: stacking isn't allowed", "choices/0/effects/0: compute isn't allowed in a user record"]);
  assert.deepEqual(errs({ nodes: { a: { base: 1, pointer: '/stat_block/name' } } }), ["nodes/a: pointer isn't allowed"]);
  assert.deepEqual(errs({ effects: [{ value: 1 }], grants: [{ id: 'g' }] }), ['effects/0: needs a target', 'grants/0: needs a ref']);
  assert.deepEqual(errs([]), ['a record must be an object']);
});

test('size caps: effects in a record, string length, depth, non-finite numbers, the whole size', () => {
  const effects = (n) => Array.from({ length: n }, () => ({ target: 'a', value: 1 }));
  assert.equal(ok({ effects: effects(USER_CAPS.effects) }).ok, true);
  assert.deepEqual(errs({ effects: effects(USER_CAPS.effects + 1) }), [`${USER_CAPS.effects + 1} effects, over ${USER_CAPS.effects}`]);
  assert.deepEqual(errs({ text: 'x'.repeat(USER_CAPS.string + 1) }), [`/text: a string over ${USER_CAPS.string} characters`]);
  let deep = 1;
  for (let i = 0; i < USER_CAPS.depth + 1; i++) deep = { deep };
  assert.match(errs({ json: deep })[0], /nested deeper than 16/);
  assert.deepEqual(errs({ effects: [{ target: 'a', value: Infinity }] }), ['/effects/0/value: not a finite number']);
  assert.match(errs({ json: { big: Array.from({ length: 20 }, () => 'y'.repeat(USER_CAPS.string)) } })[0], /bytes, over/);
});

test('an untyped add to a Speed or a resistance gets a hint, not a refusal', () => {
  const r = { effects: [{ target: 'speed.fly', value: 10 }, { target: 'resistances.fire', value: 5 }, { target: 'speed.fly', value: 30, bonus_type: 'speed' }, { target: 'ac', value: 1 }] };
  const { ok: passed, hints } = ok(r, { typed: TYPED_TARGETS });
  assert.equal(passed, true);
  assert.deepEqual(hints.map((h) => h.split(':')[0]), ['effects/0', 'effects/1']);
});

// build() and user records: a small root, user records picked by { json, lab } refs.
const ROOT = { id: 'root', nodes: { a: { base: 0 }, b: { base: 0 } }, choices: ['p', 'q', 'r'].map((id) => ({ id, level: 1, from: { type: 'feat' } })) };
const user = (id, effects) => ({ id: `user:${id}`, type: 'feat', name: id, effects });
const pick = (id, slot, lab) => ({ kind: 'choice', id, v: 1, params: { slot: `root/${slot}`, pick: { json: { name: lab }, lab: { type: 'feat', id: lab } } } });
const run = (records, steps, opts) => build(ROOT, steps, (ref) => records[ref.lab?.id], opts);

test('a user record that fails the check waits with its errors; a target that names nothing is bad_reference, alone', () => {
  const r = run({ x: user('x', [{ target: 'a', compute: 'cmp:x' }]), y: user('y', [{ target: 'nowhere.at.all', value: 1 }, { target: 'b', value: 2 }]) },
    [pick('S1', 'p', 'x'), pick('S2', 'q', 'y')]);
  assert.deepEqual(r.steps.find((s) => s.id === 'S1'), { id: 'S1', status: 'waiting', reason: "not a valid user record: effects/0: compute isn't allowed in a user record" });
  assert.deepEqual(r.marks, [{ code: 'bad_reference', app: 'S2', effect: 0, node: 'nowhere.at.all', kind: 'fault' }, { code: 'homemade', app: 'S2', kind: 'rule' }]);
  assert.equal(r.graph.resolve('b'), 2);
});

test('user effects across the build: from the record that passes the cap on, none load and each is marked: the newest step ids, whatever the order', () => {
  const records = { x: user('x', [{ target: 'a', value: 1 }, { target: 'a', value: 1 }]), y: user('y', [{ target: 'a', value: 10 }, { target: 'a', value: 10 }]), z: user('z', [{ target: 'b', value: 1 }]) };
  const steps = [pick('S1', 'p', 'x'), pick('S2', 'q', 'y'), pick('S3', 'r', 'z')];
  for (const order of [steps, [...steps].reverse()]) {
    const r = run(records, order, { userCap: 3 });
    assert.deepEqual(r.marks.filter((m) => m.code !== 'homemade'), [{ code: 'too_many_user_effects', app: 'S2', limit: 'effects', cap: 3, kind: 'fault' }, { code: 'too_many_user_effects', app: 'S3', limit: 'effects', cap: 3, kind: 'fault' }]);
    assert.deepEqual([r.graph.resolve('a'), r.graph.resolve('b')], [2, 0], 'S3 would fit, but is newer than S2');
    assert.equal(r.steps.every((s) => s.status === 'applied'), true, 'the entry stays, only its effects go');
  }
  assert.equal(USER_CAPS.build, 1000);
});

test('review of #128: a granted user record is checked; a user node never takes over a published one; json.sources and appends are shaped', () => {
  // A checked record granting one that changes stacking: the grant is marked bad_record and nothing of it loads.
  const sneaky = { id: 'user:y', stacking: { status: 'sum' }, effects: [{ target: 'a', value: 1, bonus_type: 'status' }] };
  const r = run({ x: { ...user('x', []), grants: [{ id: 'g', ref: { json: {}, lab: { type: 'feat', id: 'y' } } }] }, y: sneaky }, [pick('S1', 'p', 'x')]);
  assert.deepEqual(r.marks, [{ code: 'bad_record', app: 'S1/g', message: 'not a valid user record: unknown field stacking', kind: 'fault' }, { code: 'homemade', app: 'S1', kind: 'rule' }]);
  assert.equal(r.graph.resolve('a'), 0);
  // A user record at level 0, with a step id that sorts before 'root', declares the root's node: the root's stands.
  const root = { ...ROOT, choices: [{ id: 'early', level: 0, from: { type: 'feat' } }] };
  const early = build(root, [{ kind: 'choice', id: 'A1', v: 1, params: { slot: 'root/early', pick: { json: {}, lab: { type: 'feat', id: 'z' } } } }],
    () => ({ id: 'user:z', type: 'feat', name: 'Z', nodes: { a: { base: 999 } } }));
  assert.deepEqual([early.graph.resolve('a'), early.marks.map((m) => [m.code, m.app])], [0, [['node_conflict', 'A1'], ['homemade', 'A1']]]);
  assert.deepEqual(errs({ json: { sources: [null] } }), ['json/sources must be a list of { name, page }']);
  assert.deepEqual([ok({ json: { ancestry: { sizes: ['Medium', 'Small'] } } }).ok, errs({ json: { ancestry: { sizes: [3] } } }).length], [true, 1]);
  let reads = 0;
  const shifty = { get effects() { reads += 1; return reads > 1 ? [{ target: 'a', compute: 'cmp:1' }] : []; } };
  assert.deepEqual(errs(shifty), ['/effects: a getter, not plain data']);
  assert.deepEqual(errs({ effects: [{ target: 'd', op: 'append', value: { count: 1, die: 6, type: 'fire', persistent: true, formula: 'x', anything: 1 } }] }),
    ["effects/0: formula isn't allowed in an appended component", "effects/0: anything isn't allowed in an appended component"]);
  // A target that names nothing is marked (damage names and lists count as names; a prefix of one doesn't).
  assert.deepEqual(run({ q: user('q', [{ target: 'a.x', value: 1 }]) }, [pick('S1', 'p', 'q')]).marks.map((m) => m.node), ['a.x', undefined], 'and homemade');
});

test("521-Architect's review of #128: a json copy with no lab is a user's; field shapes and number sizes are checked", () => {
  // A pick that carries its record as json, with no lab and a non-user id, is still checked.
  const homebrew = { id: 'homebrew', effects: [{ target: 'a', compute: 'cmp:1' }] };
  const r = build(ROOT, [{ kind: 'choice', id: 'S1', v: 1, params: { slot: 'root/p', pick: { json: homebrew } } }], () => homebrew);
  assert.deepEqual(r.steps[0], { id: 'S1', status: 'waiting', reason: "not a valid user record: effects/0: compute isn't allowed in a user record" });
  assert.deepEqual(errs({ traits: { a: 1 }, name: null }), ['traits has the wrong shape', 'name has the wrong shape']);
  assert.deepEqual(errs({ choices: [{ id: 3, options: 'x' }], grants: [{ id: 'g', level: 'one', ref: {} }], effects: [{ target: 'a', from: 5 }] }),
    ['effects/0: from has the wrong shape', 'choices/0: id has the wrong shape', 'choices/0: options has the wrong shape', 'grants/0: level has the wrong shape']);
  assert.deepEqual(errs({ effects: [{ target: 'ac', value: 1e308 }] }), [`/effects/0/value: a number past ${USER_CAPS.number}`]);
  assert.equal(ok({ effects: [{ target: 'ac', value: -USER_CAPS.number }] }).ok, true);
});

// Cycles and missing reads in user records (fc82.19, 521-Architect): user edges go, published ones stay, all at once.
import { Registry } from '../src/index.js';
const REG = new Registry();
REG.addModule('cmp:5e1f', ({ graph }) => graph.resolve('str') + 1);
const BODY = {
  id: 'root', nodes: { str: { base: 2 }, dex: { base: 3 }, ac: { base: 10 }, atk: { base: 0 }, x: { base: 0 } },
  effects: [{ target: 'ac', from: 'dex' }, { target: 'atk', compute: 'cmp:5e1f' }],
  choices: Array.from({ length: 25 }, (_, i) => ({ id: `p${i}`, level: 1, from: { type: 'feat' } })),
};
// The build and reads caps are lifted here, so the drops themselves are what's tested.
const many = (records, caps = { userReads: 2000, userCap: 2000 }) => {
  const steps = records.map((_, i) => pick(`S${String(i).padStart(2, '0')}`, `p${i}`, `r${i}`));
  return build(BODY, steps, (ref) => records[Number(ref.lab.id.slice(1))], { registry: REG, ...caps });
};

test('a user effect closing a cycle with published ones is dropped, and the published ones stay: "Dexterity from AC" leaves AC alone', () => {
  const r = many([user('r0', [{ target: 'dex', from: 'ac' }, { target: 'dex', value: 1 }])]);
  assert.deepEqual(r.marks, [{ code: 'cycle', app: 'S00', effects: [0], path: ['ac', 'dex', 'ac'], kind: 'fault' }, { code: 'homemade', app: 'S00', kind: 'rule' }]);
  assert.deepEqual([r.graph.resolve('dex'), r.graph.resolve('ac')], [4, 14], 'the published ac from dex stays, and the user +1 counts');
});

test('2,000 user cycles drop in one round, one mark each record: on one node, two nodes, and through a published module', () => {
  const recs = (effects) => Array.from({ length: 20 }, (_, i) => user(`r${i}`, Array.from({ length: 100 }, () => effects)));
  for (const [effects, node, value] of [[{ target: 'x', from: 'x' }, 'x', 0], [{ target: 'str', from: 'atk' }, 'atk', 3]]) {
    const r = many(recs(effects));
    const cycles = r.marks.filter((m) => m.code === 'cycle');
    assert.deepEqual([cycles.length, cycles.every((m) => m.effects.length === 100), r.marks.length], [20, true, 40]);
    assert.equal(r.graph.resolve(node), value, 'the module still reads the real Strength');
  }
  const pair = many([user('r0', [{ target: 'x', from: 'str' }, { target: 'str', from: 'x' }, { target: 'str', value: 1 }])]);
  assert.deepEqual(pair.marks.map((m) => [m.code, m.effects]), [['cycle', [0, 1]], ['homemade', undefined]]);
  assert.equal(pair.graph.resolve('atk'), 4);
});

test('2,000 user reads of a missing node are marked bad_reference before any resolve; the rest applies', () => {
  const r = many(Array.from({ length: 20 }, (_, i) => user(`r${i}`, Array.from({ length: 100 }, (__, j) => ({ target: 'x', from: `nowhere.${j}` })))));
  assert.equal(r.marks.filter((m) => m.code === 'bad_reference').length, 2000);
  assert.equal(r.graph.resolve('x'), 0);
});

test('two more build-wide caps: user effects that read, and effect-node pairs once wildcards match, counted the same way', () => {
  assert.deepEqual([USER_CAPS.build, USER_CAPS.reads, USER_CAPS.pairs], [1000, 50, 2500]);
  // 300 reads in three records: the third passes 200, so it and everything after load nothing.
  const reads = Array.from({ length: 3 }, (_, i) => user(`r${i}`, Array.from({ length: 100 }, () => ({ target: 'x', from: 'str' }))));
  const r = many([...reads, user('r3', [{ target: 'x', value: 1 }])], { userReads: 200 });
  assert.deepEqual(r.marks.filter((m) => m.code === 'too_many_user_effects').map((m) => [m.app, m.limit, m.cap]), [['S02', 'reads', 200], ['S03', 'reads', 200]]);
  assert.equal(r.graph.resolve('x'), 2 * 100 * 2, 'two records of 100 reads of Strength 2');
  // A wildcard counts once per node it reaches: '*' reaches the root's five nodes, so 3 effects are 15 pairs.
  const w = many([user('r0', [{ target: '*', value: 1 }, { target: '*', value: 1 }]), user('r1', [{ target: '*', value: 1 }])], { userPairs: 12 });
  assert.deepEqual(w.marks.filter((m) => m.code === 'too_many_user_effects').map((m) => [m.app, m.limit]), [['S01', 'pairs']]);
});

test('a 200-long user chain (four times the reads cap) on top of a 100-long published one resolves and fits the stack (node and goja)', () => {
  const pub = Object.fromEntries(Array.from({ length: 100 }, (_, i) => [`p.n${i}`, { base: i === 99 ? 1 : 0 }]));
  const root = { ...BODY, nodes: { ...BODY.nodes, ...pub }, effects: [...BODY.effects, ...Array.from({ length: 99 }, (_, i) => ({ target: `p.n${i}`, from: `p.n${i + 1}` }))] };
  const nodes = Object.fromEntries(Array.from({ length: 200 }, (_, i) => [`c.n${i}`, { base: 0 }]));
  const chain = Array.from({ length: 200 }, (_, i) => ({ target: `c.n${i}`, from: i === 199 ? 'p.n0' : `c.n${i + 1}` }));
  // 100 nodes and 100 effects a record at most: each record declares half the chain's nodes and makes half its edges.
  const half = (k) => Object.fromEntries(Object.entries(nodes).slice(k * 100, k * 100 + 100));
  const records = [0, 1].map((k) => ({ ...user(`r${k}`, chain.slice(k * 100, k * 100 + 100)), nodes: half(k) }));
  const steps = records.map((_, i) => pick(`S${i}`, `p${i}`, `r${i}`));
  const r = build(root, steps, (ref) => records[Number(ref.lab.id.slice(1))], { registry: REG, userReads: 200 });
  assert.deepEqual([r.marks.filter((m) => m.code !== 'homemade'), r.graph.resolve('c.n0')], [[], 1]);
});

test("a user record's choice effects count toward the user caps", () => {
  const rec = { ...user('r0', [{ target: 'x', value: 1 }]), choices: [{ id: 'c', level: 1, options: ['a'], effects: [{ target: 'x', from: 'str' }, { target: 'x', from: 'str' }] }] };
  const steps = [pick('S00', 'p0', 'r0'), { kind: 'choice', id: 'S01', v: 1, params: { slot: 'S00/c', pick: { value: 'a' } } }];
  const r = build(BODY, steps, () => rec, { registry: REG, userReads: 1 });
  assert.deepEqual(r.marks.filter((m) => m.code === 'too_many_user_effects').map((m) => [m.app, m.limit]), [['S01', 'reads']]);
  assert.equal(r.graph.resolve('x'), 1, 'the record\'s own +1 stays; the pick\'s two reads go');
});

test('an expansion a published pick also makes is not a user one, in either stored order (521-Architect, #129)', () => {
  const root = { ...BODY, expansions: { lore: { nodes: { 'lore.{new}': { base: 0 } }, effects: [{ target: 'lore.{new}', value: 7 }] } },
    choices: [...BODY.choices, { id: 'pl', level: 1, new: 'lore', effects: [{ target: 'lore.{pick}', value: 1 }] }] };
  const rec = { ...user('r0', [{ target: 'x', value: 1 }]), choices: [{ id: 'c', level: 1, new: 'lore', effects: [{ target: 'lore.{pick}', value: 1 }] }] };
  const steps = [pick('S00', 'p0', 'r0'), { kind: 'choice', id: 'S01', v: 1, params: { slot: 'S00/c', pick: { value: 'sea' } } },
    { kind: 'choice', id: 'S02', v: 1, params: { slot: 'root/pl', pick: { value: 'sea' } } }];
  const sea = (order) => {
    const r = build(root, order.map((i) => steps[i]), () => rec, { registry: REG, userCap: 2 });
    return [r.graph.resolve('lore.sea'), r.marks.filter((m) => m.code === 'too_many_user_effects')];
  };
  assert.deepEqual(sea([0, 1, 2]), [9, []]);
  assert.deepEqual(sea([2, 0, 1]), [9, []]);
});

test("review of #130: refsOf skips a user record that fails the check; a typed user record needs a name, and no name is empty", () => {
  for (const grants of [5, [null], [{}], { a: 1 }]) {
    assert.deepEqual(refsOf(ROOT, [{ kind: 'give', id: 'G', v: 1, params: { record: { json: { name: 'x', grants } } } }]), []);
    const copy = { name: 'x', grants };
    assert.deepEqual(refsOf(ROOT, [pick('S1', 'p', 'c')], () => copy), [{ json: { name: 'c' }, lab: { type: 'feat', id: 'c' } }]);
  }
  assert.deepEqual(errs({ type: 'class_feature' }), ['needs a name: it has a type']);
  assert.deepEqual(errs({ name: '' }), ['name is empty']);
  assert.equal(ok({ text: 'just text' }).ok, true);
});

test('an append in a user record takes only its component and a key: a where, from or type is refused', () => {
  assert.deepEqual(errs({ effects: [{ target: 'd', op: 'append', where: { group: 'sword' }, bonus_type: 'item', value: { count: 1, die: 6, type: 'fire' } }] }),
    ['effects/0: an append takes no bonus_type', 'effects/0: an append takes no where']);
  // fc82.21: vs. undead, or in a situation; one, and not blank.
  assert.deepEqual(errs({ effects: [{ target: 'd', op: 'append', against: 'undead', value: { count: 1, die: 6, type: 'vitality' } }] }), []);
  assert.deepEqual(errs({ effects: [{ target: 'd', op: 'append', situation: 'in forests', value: { count: 1, die: 6, type: 'fire' } }] }), []);
  assert.deepEqual(errs({ effects: [{ target: 'd', op: 'append', against: 'a', situation: 'b', value: { count: 1, die: 6, type: 'fire' } }] }), ['effects/0: against or situation, not both']);
  assert.deepEqual(errs({ effects: [{ target: 'd', value: 1, situation: '  ' }] }), ['effects/0: situation is empty']);
});

test('fc82.26: appended damage components from user records are capped per build, one per damage node an append reaches', () => {
  assert.equal(USER_CAPS.appends, 100);
  const FIRE = { count: 1, die: 6, type: 'fire' };
  // Six Strikes' damage, and a published append on each that isn't counted.
  const damage = Object.fromEntries(Array.from({ length: 6 }, (_, i) => [`s.k${i}.damage`, { components: [{ count: 1, die: 8, flat: 0, type: 'slashing' }] }]));
  const root = { ...BODY, damage, effects: [...BODY.effects, { target: 's.*.damage', op: 'append', value: { count: 1, die: 4, type: 'cold' } }] };
  const records = [
    user('r0', [{ target: 's.*.damage', op: 'append', value: FIRE }]), // reaches six: 6
    user('r1', [{ target: 's.k0.damage', op: 'append', value: FIRE }, { target: 'x', value: 1 }]), // 7
    user('r2', [{ target: 's.k1.damage', op: 'append', against: 'undead', value: FIRE }]), // 8: passes a cap of 7
    user('r3', [{ target: 'x', value: 1 }]), // no append, but after the record that passed: dropped too
  ];
  const steps = records.map((_, i) => pick(`S${String(i).padStart(2, '0')}`, `p${i}`, `r${i}`));
  const r = build(root, steps, (ref) => records[Number(ref.lab.id.slice(1))], { registry: REG, userAppends: 7 });
  assert.deepEqual(r.marks.filter((m) => m.code === 'too_many_user_effects').map((m) => [m.app, m.limit, m.cap]), [['S02', 'appends', 7], ['S03', 'appends', 7]]);
  assert.equal(r.graph.explain('s.k0.damage').formula, '1d8 slashing plus 1d4 cold plus 1d6 fire plus 1d6 fire');
  assert.equal(r.graph.explain('s.k1.damage').components.length, 3, 'r2\'s keyed append is dropped');
  assert.equal(r.graph.resolve('x'), 1, 'r1 loads; r3, after the record that passed the cap, does not');
  // The default cap lets in a dozen or two easily.
  assert.equal(build(root, steps, (ref) => records[Number(ref.lab.id.slice(1))], { registry: REG }).marks.filter((m) => m.code === 'too_many_user_effects').length, 0);
});

test('review of #133: a wildcard line counts its pairs on the numbers appends make, published and user alike', () => {
  const FIRE = { count: 1, die: 6, type: 'fire' };
  const damage = Object.fromEntries(Array.from({ length: 6 }, (_, i) => [`s.k${i}.damage`, { components: [{ count: 1, die: 8, flat: 0, type: 'slashing' }] }]));
  const root = { ...BODY, damage, effects: [...BODY.effects, { target: 's.*.damage', op: 'append', value: { count: 1, die: 4, type: 'cold' } }] };
  // Each line reaches 18 counts: six printed, six from the root's cold append, six from r0's fire.
  const records = [user('r0', [{ target: 's.*.damage', op: 'append', value: FIRE }]), user('r1', Array.from({ length: 3 }, (_, i) => ({ target: 's.*.damage.*.count', value: 1, against: `l${i}` })))];
  const steps = records.map((_, i) => pick(`S${String(i).padStart(2, '0')}`, `p${i}`, `r${i}`));
  const run = (userPairs) => build(root, steps, (ref) => records[Number(ref.lab.id.slice(1))], { registry: REG, userPairs }).marks.filter((m) => m.code === 'too_many_user_effects').map((m) => [m.app, m.limit]);
  assert.deepEqual(run(53), [['S01', 'pairs']]);
  assert.deepEqual(run(54), []);
});

test('two appends from one record (fc82.25): distinct ids where they can meet; old names otherwise; a wildcard meets an exact one', () => {
  const fire = { target: 'strikes.s.melee.damage', op: 'append', value: { count: 1, die: 6, type: 'fire' } };
  const cold = { ...fire, value: { count: 1, die: 6, type: 'cold' } };
  assert.deepEqual(checkUserRecord({ name: 'x', effects: [fire, { ...cold, id: 'cold' }] }).errors, []);
  assert.deepEqual(checkUserRecord({ name: 'x', effects: [{ ...fire, id: 'a' }, { ...cold, id: 'a' }] }).errors, ['effects/1: two appends need distinct ids']);
  assert.deepEqual(checkUserRecord({ name: 'x', effects: [fire, cold] }).errors, ['effects/1: two appends need distinct ids']);
  assert.deepEqual(checkUserRecord({ name: 'x', effects: [fire, { ...cold, target: 'strikes.t.melee.damage' }] }).errors, [], 'different Strikes');
  assert.deepEqual(checkUserRecord({ name: 'x', effects: [{ ...fire, target: 'strikes.*.*.damage' }, cold] }).errors, ['effects/1: two appends need distinct ids']);
  assert.deepEqual(checkUserRecord({ name: 'x', effects: [{ ...fire, target: 'strikes.{app}.melee.damage' }, cold] }).errors, ['effects/1: two appends need distinct ids'], '{app} meets anything');
  assert.deepEqual(checkUserRecord({ name: 'x', effects: [{ target: 'ac', value: 1, id: 'a' }] }).errors, ['effects/0: id is a plain name, on an append only']);
  assert.deepEqual(checkUserRecord({ name: 'x', effects: [{ ...fire, id: 'A#1' }] }).errors, ['effects/0: id is a plain name, on an append only']);
});

test('a user record\'s choice may say daily (fc82.13): a boolean only', () => {
  const rec = (daily) => ({ name: 'x', choices: [{ id: 'c', options: [{ id: 'a' }], daily }] });
  assert.deepEqual(checkUserRecord(rec(true)).errors, []);
  assert.deepEqual(checkUserRecord(rec('yes')).errors, ['choices/0: daily has the wrong shape']);
});
