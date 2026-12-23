import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diff } from '../src/diff.js';

test('identical documents give no operations', () => {
  assert.deepEqual(diff({ a: [1, { b: 2 }] }, { a: [1, { b: 2 }] }), []);
});

test('changed scalars are replaced at their JSON Pointer', () => {
  assert.deepEqual(diff({ defense: { ac: { value: 16 } } }, { defense: { ac: { value: 18 } } }), [
    { op: 'replace', path: '/defense/ac/value', value: 18 },
  ]);
});

test('added and removed keys', () => {
  assert.deepEqual(diff({ a: 1, b: 2 }, { a: 1, c: 3 }), [
    { op: 'remove', path: '/b' },
    { op: 'add', path: '/c', value: 3 },
  ]);
});

test('arrays compare by index; removals run from the end so paths stay valid', () => {
  assert.deepEqual(diff({ t: ['a', 'b', 'c'] }, { t: ['a', 'x'] }), [
    { op: 'replace', path: '/t/1', value: 'x' },
    { op: 'remove', path: '/t/2' },
  ]);
  assert.deepEqual(diff({ t: ['a'] }, { t: ['a', 'b'] }), [{ op: 'add', path: '/t/1', value: 'b' }]);
});

test('a type change (object to array) is a single replace', () => {
  assert.deepEqual(diff({ a: { x: 1 } }, { a: [1] }), [{ op: 'replace', path: '/a', value: [1] }]);
});

test('keys are escaped per RFC 6901', () => {
  assert.deepEqual(diff({ 'a/b': 1, 'c~d': 1 }, { 'a/b': 2, 'c~d': 2 }), [
    { op: 'replace', path: '/a~1b', value: 2 },
    { op: 'replace', path: '/c~0d', value: 2 },
  ]);
});

test('keys named like Object.prototype members are ordinary keys', () => {
  assert.deepEqual(diff({ toString: 1 }, {}), [{ op: 'remove', path: '/toString' }]);
  assert.deepEqual(diff({}, { constructor: 1 }), [{ op: 'add', path: '/constructor', value: 1 }]);
});

test('null is a scalar: null against an object or a missing key', () => {
  assert.deepEqual(diff({ a: null }, { a: {} }), [{ op: 'replace', path: '/a', value: {} }]);
  assert.deepEqual(diff({ a: {} }, { a: null }), [{ op: 'replace', path: '/a', value: null }]);
  assert.deepEqual(diff({ a: null }, {}), [{ op: 'remove', path: '/a' }]);
  assert.deepEqual(diff(1, 2), [{ op: 'replace', path: '', value: 2 }]);
});

test('several trailing array elements are removed last first', () => {
  assert.deepEqual(diff([1, 2, 3, 4], [1]), [
    { op: 'remove', path: '/3' },
    { op: 'remove', path: '/2' },
    { op: 'remove', path: '/1' },
  ]);
});

// Minimal strict RFC 6902 applier (add/remove/replace only): replace and remove need an
// existing target, and an array add must land at or before the end, as the RFC requires.
function apply(doc, ops) {
  let root = JSON.parse(JSON.stringify(doc));
  for (const { op, path, value } of ops) {
    if (path === '') { root = value; continue; }
    const keys = path.split('/').slice(1).map((k) => k.replaceAll('~1', '/').replaceAll('~0', '~'));
    const last = keys.pop();
    const parent = keys.reduce((o, k) => o[k], root);
    const i = Number(last);
    const exists = Array.isArray(parent) ? i < parent.length : Object.hasOwn(parent, last);
    if (op !== 'add' && !exists) throw new Error(`${op} ${path}: no such target`);
    if (Array.isArray(parent)) {
      if (op === 'add' && i > parent.length) throw new Error(`add ${path}: past the end`);
      parent.splice(i, op === 'add' ? 0 : 1, ...(op === 'remove' ? [] : [value]));
    } else if (op === 'remove') delete parent[last];
    else parent[last] = value;
  }
  return root;
}

test('applying the patch to before gives after', () => {
  const cases = [
    [{ t: ['a', 'b', 'c'] }, { t: ['x'] }],
    [{ t: ['a'] }, { t: ['a', 'b', 'c'], u: 1 }],
    [{ a: [[1, 2], [3]] }, { a: [[1], [3, 4], [5]] }],
    [{ a: null, b: { c: 1 } }, { a: { x: 1 }, b: null }],
    [{ 'a/b': 1, 'c~d': [1] }, { 'c~d': [] }],
    [{ toString: 1 }, { constructor: 2 }],
    [[1, 2], { a: 1 }],
    ['x', 'y'],
  ];
  for (const [before, after] of cases) assert.deepEqual(apply(before, diff(before, after)), after);
});

// Applies RFC 6902 add, remove and replace in order, to check a diff is a valid patch.
const clone = (v) => JSON.parse(JSON.stringify(v));
const patch = (doc, ops) => {
  const root = { v: clone(doc) };
  for (const { op, path, value } of ops) {
    const keys = ['v', ...path.split('/').slice(1).map((k) => k.replaceAll('~1', '/').replaceAll('~0', '~'))];
    const parent = keys.slice(0, -1).reduce((o, k) => o[k], root);
    const key = keys.at(-1);
    if (Array.isArray(parent) && op === 'add') parent.splice(Number(key), 0, clone(value));
    else if (Array.isArray(parent) && op === 'remove') parent.splice(Number(key), 1);
    else if (op === 'remove') delete parent[key];
    else parent[key] = clone(value);
  }
  return root.v;
};

test('an item list tagged with lab_ids pairs by lab_id: an insert and a removal are one op each', () => {
  const s = (id, bonus) => ({ lab_id: id, weapon: id, bonus });
  const before = { actions: [s('jaws', 9), s('claw', 7), s('tail', 5), s('horn', 4)] };
  const after = { actions: [s('jaws', 9), { weapon: 'longsword', bonus: 8 }, s('claw', 7), s('horn', 6)] };
  assert.deepEqual(diff(before, after), [
    { op: 'remove', path: '/actions/2' },
    { op: 'add', path: '/actions/1', value: { weapon: 'longsword', bonus: 8 } },
    { op: 'replace', path: '/actions/3/bonus', value: 6 },
  ]);
  assert.deepEqual(patch(before, diff(before, after)), after);
});

test('lists go by index when not every item is tagged, ids repeat, or kept items are reordered', () => {
  const cases = [
    [{ t: [{ lab_id: 'a', v: 1 }, { v: 2 }] }, { t: [{ v: 0 }, { lab_id: 'a', v: 1 }, { v: 2 }] }],
    [{ t: [{ lab_id: 'a', v: 1 }, { lab_id: 'a', v: 2 }] }, { t: [{ lab_id: 'b' }, { lab_id: 'a', v: 1 }, { lab_id: 'a', v: 2 }] }],
    [{ t: [{ lab_id: 'a', v: 1 }, { lab_id: 'b', v: 2 }] }, { t: [{ lab_id: 'b', v: 2 }, { lab_id: 'a', v: 1 }] }],
    // A repeated id in before alone: pairing would lose the second item's change.
    [{ t: [{ lab_id: 'a', v: 1 }, { lab_id: 'a', v: 2 }] }, { t: [{ lab_id: 'a', v: 2 }] }],
  ];
  for (const [before, after] of cases) {
    assert.match(diff(before, after)[0].path, /^\/t\/0(\/|$)/, JSON.stringify(after));
    assert.deepEqual(patch(before, diff(before, after)), after);
  }
});

test('diffs are valid patches: tagged lists with inserts, removals, nesting and an all-new list', () => {
  const tag = (id, extra = {}) => ({ lab_id: id, ...extra });
  const cases = [
    [[tag('a'), tag('b'), tag('c')], [tag('x'), tag('y')]],
    [[tag('a'), tag('b')], [tag('n1'), tag('a', { d: [tag('d1', { f: 1 })] }), tag('n2'), tag('b'), 'plain']],
    [[tag('a', { d: [tag('d1', { f: 1 }), tag('d2')] })], [tag('a', { d: [tag('d0'), tag('d2', { g: 2 })] })]],
    [[], [tag('a')]],
    [[1, 2, 3], [2, 3]],
    [[tag('a')], [null, tag('a'), 7, 'x']],
  ];
  for (const [before, after] of cases) assert.deepEqual(patch({ l: before }, diff({ l: before }, { l: after })), { l: after }, JSON.stringify(after));
});
