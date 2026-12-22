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
