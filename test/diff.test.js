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
