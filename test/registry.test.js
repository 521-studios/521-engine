import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Registry } from '../src/index.js';

const obj = (id, extra = {}) => ({ id, name: id, type: 'rule', ...extra });

test('register and get by id; unknown id throws', () => {
  const r = new Registry();
  r.register(obj('pf2e:rules:a', { tags: ['x'] }));
  assert.deepEqual(r.get('pf2e:rules:a'), obj('pf2e:rules:a', { tags: ['x'] }));
  assert.equal(r.has('pf2e:rules:a'), true);
  assert.equal(r.has('nope'), false);
  assert.throws(() => r.get('nope'), /unknown game object: nope/);
});

test('register needs string id, name and type, and a new id', () => {
  const r = new Registry();
  for (const bad of [{}, null, undefined, { id: 'a', name: 'a' }, { id: 1, name: 'a', type: 'rule' }, { id: '', name: 'a', type: 'rule' }]) {
    assert.throws(() => r.register(bad), /game object needs non-empty string id, name and type/);
  }
  r.register(obj('a'));
  assert.throws(() => r.register(obj('a')), /duplicate game object: a/);
});

test('the registry keeps its own copy: callers cannot change what it holds', () => {
  const r = new Registry();
  const o = obj('a', { tags: ['x'] });
  r.register(o);
  o.tags.push('y');
  r.get('a').tags.push('z');
  r.find({ type: 'rule' })[0].tags.push('f');
  r.withRequires('a')[0].tags.push('w');
  assert.deepEqual(r.get('a').tags, ['x']);
});

test('register validates the copy it keeps, not the caller\'s object', () => {
  const r = new Registry();
  let reads = 0;
  const tricky = { id: 'a', name: 'a', type: 'rule', get effects() { reads += 1; return reads === 1 ? [] : [{ target: 'x', compute: 'cmp:ff' }]; } };
  r.register(tricky);
  assert.deepEqual(r.get('a').effects, []);
});

test('tags, requires and effects must have the right shape', () => {
  const r = new Registry();
  for (const [extra, msg] of [
    [{ tags: 'undead' }, /a: tags must be an array of strings/],
    [{ requires: 'bc' }, /a: requires must be an array of strings/],
    [{ requires: [5] }, /a: requires must be an array of strings/],
    [{ effects: {} }, /a: effects must be an array of objects/],
    [{ effects: [null] }, /a: effects must be an array of objects/],
    [{ effects: [[]] }, /a: effects must be an array of objects/],
    [{ tags: null }, /a: tags must be an array of strings/],
    [{ requires: null }, /a: requires must be an array of strings/],
  ]) {
    assert.throws(() => r.register(obj('a', extra)), msg);
  }
  assert.equal(r.has('a'), false);
  assert.throws(() => r.find({ tags: 'ab' }), /find: tags must be an array/);
});

test('find by type, name and tags (all given tags), sorted by id', () => {
  const r = new Registry();
  r.register(obj('c', { type: 'condition', tags: ['mental', 'fear'] }));
  r.register(obj('b', { type: 'condition', tags: ['mental'] }));
  r.register(obj('a', { type: 'template', tags: ['mental'] }));
  assert.deepEqual(r.find({ type: 'condition' }).map((o) => o.id), ['b', 'c']);
  assert.deepEqual(r.find({ tags: ['mental'] }).map((o) => o.id), ['a', 'b', 'c']);
  assert.deepEqual(r.find({ tags: ['mental', 'fear'] }).map((o) => o.id), ['c']);
  assert.deepEqual(r.find({ name: 'a' }).map((o) => o.id), ['a']);
  assert.deepEqual(r.find({ type: 'spell' }), []);
  assert.deepEqual(r.find().map((o) => o.id), ['a', 'b', 'c']);
  assert.deepEqual(r.find({ type: 'condition', name: 'c' }).map((o) => o.id), ['c']);
});

test('compute and condition ids must name a registered module', () => {
  const r = new Registry();
  r.addModule('cmp:9f2c41d07a3b', () => 2);
  r.register(obj('a', { effects: [{ target: 'x', compute: 'cmp:9f2c41d07a3b' }] }));
  assert.equal(r.module('cmp:9f2c41d07a3b')(), 2);
  assert.throws(() => r.module('cmp:000000000000'), /unknown module: cmp:000000000000/);
  assert.throws(() => r.register(obj('b', { effects: [{ target: 'x', condition: 'cmp:000000000000' }] })), /unknown module: cmp:000000000000 in b/);
  assert.throws(() => r.register(obj('c', { effects: [{ target: 'x', compute: 'cmp:000000000000' }] })), /unknown module: cmp:000000000000 in c/);
  assert.equal(r.has('b'), false);
});

test('module ids are cmp:<hex hash> and functions', () => {
  const r = new Registry();
  for (const id of ['9f2c41d07a3b', 'cmp:', 'cmp:XYZ', "cmp:() => 1"]) {
    assert.throws(() => r.addModule(id, () => 1), /module id must be cmp:<hex>/);
  }
  assert.throws(() => r.addModule('cmp:abc', '() => 1'), /module cmp:abc must be a function/);
  r.addModule('cmp:abc', () => 1);
  assert.throws(() => r.addModule('cmp:abc', () => 2), /duplicate module: cmp:abc/);
});

test('withRequires lists dependencies first, each once', () => {
  const r = new Registry();
  r.register(obj('base'));
  r.register(obj('mid', { requires: ['base'] }));
  r.register(obj('top', { requires: ['mid', 'base'] }));
  assert.deepEqual(r.withRequires('top').map((o) => o.id), ['base', 'mid', 'top']);
});

test('withRequires: missing and circular requires throw', () => {
  const r = new Registry();
  r.register(obj('a', { requires: ['ghost'] }));
  assert.throws(() => r.withRequires('a'), /missing dependency: ghost \(required by a\)/);
  r.register(obj('x', { requires: ['y'] }));
  r.register(obj('y', { requires: ['x'] }));
  assert.throws(() => r.withRequires('x'), /circular requires: x -> y -> x/);
  assert.throws(() => r.withRequires('nope'), /unknown game object: nope/);
});
