import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { diff } from '../src/index.js';
import { FIXTURES, applyOps, check, compare } from '../tools/template-parity.mjs';

const readJSON = (path) => JSON.parse(readFileSync(path, 'utf8'));
const index = readJSON(join(FIXTURES, 'index.json'));
const goOf = (id) => readJSON(join(FIXTURES, 'go', `${id.replaceAll('/', '~').replaceAll('@', '+')}.json`));

test('every recorded pair has its creature, template and a Go result that rebuilds from its ops', () => {
  assert.ok(index.pairs.length > 0);
  assert.match(index.go_commit, /^[0-9a-f]{40}$/);
  for (const p of index.pairs) {
    const base = readJSON(join(FIXTURES, 'data', p.creature));
    readJSON(join(FIXTURES, 'data', p.template));
    const go = goOf(p.id);
    assert.equal(go.error, undefined, `${p.id}: Go failed when recorded`);
    const rebuilt = applyOps(structuredClone(base), go.ops);
    assert.deepEqual(diff(base, rebuilt), go.ops, `${p.id}: ops round-trip`);
  }
});

test('Elite on the Goblin Warrior, as Go recorded it: +2 AC, and level -1 goes up 2 to 1', () => {
  const p = index.pairs.find((x) => x.id === 'monster_templates/monster_core/elite@monsters/bestiary/goblin_warrior');
  const go = applyOps(readJSON(join(FIXTURES, 'data', p.creature)), goOf(p.id).ops);
  assert.equal(go.stat_block.defense.ac.value, 18);
  assert.equal(go.stat_block.creature_type.level, 1);
});

test('compare: match, a diff, a known diff, and errors', () => {
  const a = { x: 1, list: [{ n: 1 }], y: { z: 2 } };
  assert.deepEqual(compare({ creature: a }, { creature: structuredClone(a) }), { status: 'match', known: 0 });
  const b = { ...structuredClone(a), x: 2 };
  assert.deepEqual(compare({ creature: a }, { creature: b }), { status: 'differs', ops: [{ op: 'replace', path: '/x', value: 2 }], known: 0 });
  const c = { ...structuredClone(a), y: { z: 3 } };
  assert.deepEqual(compare({ creature: a }, { creature: c }, [{ path: '/y', reason: 'Go bug' }]), { status: 'known-only', known: 1 });
  assert.equal(compare({ creature: a }, { creature: c }, [{ path: '/y', creature: 'other.json', reason: 'r' }], 'this.json').status, 'differs', 'a known diff for another creature');
  assert.equal(compare({ creature: a }, { creature: c }, [{ path: '/y/z/deeper', reason: 'r' }]).status, 'differs', 'a known path under the diff is not it');
  assert.equal(compare({ creature: a }, { creature: { ...a, yy: 1 } }, [{ path: '/y', reason: 'r' }]).status, 'differs', '/yy is not under /y');
  assert.equal(compare({ error: 'x' }, { error: 'y' }).status, 'both-error');
  assert.equal(compare({ error: 'x' }, { creature: a }).status, 'go-error');
  assert.equal(compare({ creature: a }, { error: 'y' }).status, 'engine-error');
});

test('applyOps: add, remove and replace in objects and arrays', () => {
  const doc = { a: [1, 2, 3], o: { k: 1 } };
  applyOps(doc, [{ op: 'remove', path: '/a/1' }, { op: 'add', path: '/a/0', value: 0 }, { op: 'replace', path: '/o/k', value: { 'x/y': 2 } }, { op: 'add', path: '/o/new', value: [] }, { op: 'remove', path: '/o/k' }]);
  assert.deepEqual(doc, { a: [0, 1, 3], o: { new: [] } });
  assert.deepEqual(applyOps({}, [{ op: 'add', path: '/a~1b', value: 1 }, { op: 'add', path: '/t~0', value: 2 }]), { 'a/b': 1, 't~': 2 });
});

test('check runs every recorded pair; until pf2e/templates.js exists, each is an engine error', async () => {
  const verdicts = await check();
  assert.equal(verdicts.length, index.pairs.length);
  for (const v of verdicts) assert.equal(v.status, 'engine-error', v.id);
  const [one] = await check({ pair: index.pairs[0].id });
  assert.equal(one.id, index.pairs[0].id);
  await assert.rejects(check({ pair: 'no/such@pair' }), /no recorded pair/);
});
