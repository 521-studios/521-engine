import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { diff } from '../src/index.js';
import { FIXTURES, applyOps, check, compare, fileOf, parseArgs, wrap } from '../tools/template-parity.mjs';

const readJSON = (path) => JSON.parse(readFileSync(path, 'utf8'));
const index = readJSON(join(FIXTURES, 'index.json'));
const goOf = (id) => readJSON(join(FIXTURES, 'go', fileOf(id)));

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
  assert.equal(compare({ creature: a }, { creature: c }, [{ path: '/y', creature: 'this.json', reason: 'r' }], 'this.json').status, 'known-only', 'a known diff for this creature');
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
  assert.deepEqual(applyOps({ a: [1] }, [{ op: 'add', path: '/a/-', value: 2 }]), { a: [1, 2] }, '- appends');
  const whole = { x: 1 };
  assert.deepEqual(applyOps({ old: true }, [{ op: 'replace', path: '', value: whole }]), whole, 'path "" replaces the document');
});

// Templates the engine builds so far: each recorded pair of theirs must match Go. Every other pair must fail on an
// operation or feature not built yet; one that starts to match fails the test until its template is added here.
const BUILT = ['monster_templates/monster_core/elite.json', 'monster_templates/monster_core/weak.json',
  'monster_templates/bestiary/elite.json', 'monster_templates/bestiary/weak.json',
  'monster_templates/book_of_the_dead/zombie.json', 'monster_templates/book_of_the_dead/ghost.json',
  'monster_templates/book_of_the_dead/mummy.json', 'monster_templates/war_of_immortals/mythic_ambusher.json',
  'monster_templates/war_of_immortals/mythic_striker.json', 'monster_templates/war_of_immortals/mythic_brute.json'];

test('check runs every recorded pair: built templates match Go, the rest wait on what is not built yet', async () => {
  const verdicts = await check();
  assert.equal(verdicts.length, index.pairs.length);
  for (const v of verdicts) {
    if (BUILT.includes(v.template)) assert.equal(v.status, 'match', `${v.id}: ${JSON.stringify(v.ops ?? v.engine)}`);
    else assert.match(`${v.status} ${v.engine}`, /^engine-error .*not supported yet/, `${v.id}: add its template to BUILT once it matches`);
  }
  assert.ok(verdicts.filter((v) => BUILT.includes(v.template)).length >= 20, 'Elite and Weak on the five sample creatures, both editions');
  const [one] = await check({ pair: index.pairs[0].id });
  assert.equal(one.id, index.pairs[0].id);
  await assert.rejects(check({ pair: 'no/such@pair' }), /no recorded pair/);
});

// A two-pair fixture set: Go applied T to A (raising /n by 1), and failed on B.
function tinyFixtures() {
  const dir = mkdtempSync(join(tmpdir(), 'parity-'));
  const put = (path, v) => { mkdirSync(dirname(join(dir, path)), { recursive: true }); writeFileSync(join(dir, path), JSON.stringify(v)); };
  put('data/c/a.json', { n: 1, tag: 'a' });
  put('data/c/b.json', { n: 5 });
  put('data/t/t.json', { add: 1 });
  put('index.json', { go_commit: '0'.repeat(40), pairs: [{ id: 't/t@c/a', creature: 'c/a.json', template: 't/t.json' }, { id: 't/t@c/b', creature: 'c/b.json', template: 't/t.json' }] });
  put(`go/${fileOf('t/t@c/a')}`, { ops: [{ op: 'replace', path: '/n', value: 2 }] });
  put(`go/${fileOf('t/t@c/b')}`, { error: 'Go failed' });
  return dir;
}

test('check wires the engine, Go errors and known.json through each pair', async () => {
  const fixtures = tinyFixtures();
  try {
    const right = wrap((c, t) => ({ ...c, n: c.n + t.add }));
    assert.deepEqual((await check({ fixtures, engine: right, known: {} })).map((v) => v.status), ['match', 'go-error']);
    const both = await check({ fixtures, engine: wrap(() => { throw new Error('engine failed'); }), known: {} });
    assert.deepEqual(both.map((v) => [v.status, v.engine]), [['engine-error', 'engine failed'], ['both-error', 'engine failed']]);
    const wrong = wrap((c) => ({ ...c, n: c.n + 2, extra: true }));
    const [differs] = await check({ fixtures, pair: 't/t@c/a', engine: wrong, known: {} });
    assert.deepEqual(differs.ops, [{ op: 'replace', path: '/n', value: 3 }, { op: 'add', path: '/extra', value: true }]);
    const known = { 't/t.json': [{ path: '/n', creature: 'c/a.json', reason: 'Go bug' }, { path: '/extra', reason: 'Go bug' }] };
    assert.equal((await check({ fixtures, pair: 't/t@c/a', engine: wrong, known }))[0].status, 'known-only');
    const otherCreature = { 't/t.json': [{ path: '/n', creature: 'c/b.json', reason: 'r' }, { path: '/extra', reason: 'r' }] };
    assert.equal((await check({ fixtures, pair: 't/t@c/a', engine: wrong, known: otherCreature }))[0].status, 'differs');
  } finally {
    rmSync(fixtures, { recursive: true, force: true });
  }
});

test('parseArgs reads the modes and refuses what it does not know', () => {
  assert.deepEqual(parseArgs(['--live', '--template', 'a.json', '--template', 'b.json', '--creatures', 'all']), { template: ['a.json', 'b.json'], live: true, creatures: 'all' });
  assert.deepEqual(parseArgs(['--pair', 'x@y']), { template: [], pair: 'x@y' });
  assert.deepEqual(parseArgs(['--golden', '--repin', '--all']), { template: [], golden: true, repin: true, all: true });
  assert.throws(() => parseArgs(['--template']), /--template needs a value/);
  assert.throws(() => parseArgs(['--nope']), /unknown argument --nope/);
});
