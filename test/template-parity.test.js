import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { diff } from '../src/index.js';
import { FIXTURES, applyOps, check, compare, fileOf, liveGo, parseArgs, wrap } from '../tools/template-parity.mjs';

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

test('every recorded pair is recorded by parts: no step reaches a part of the stat block its units leave out', async () => {
  const { applyTemplateResult } = await import('../pf2e/templates.js');
  for (const p of index.pairs) {
    const heard = [];
    try {
      applyTemplateResult(readJSON(join(FIXTURES, 'data', p.creature)), readJSON(join(FIXTURES, 'data', p.template)), [], { warn: (m) => heard.push(m) });
    } catch {
      continue; // a pair the engine refuses, as Go does
    }
    assert.deepEqual(heard.filter((m) => m.startsWith('patch document')), [], p.id);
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
  const pd = { applied_patches: [{ change_category: 'c', description: '', operations: [] }], selections: [], applied_selections: [] };
  assert.equal(compare({ creature: a, patch_doc: pd }, { creature: a, patch_doc: structuredClone(pd) }).status, 'match');
  const otherPd = { ...structuredClone(pd), applied_selections: ['c0/e0'] };
  assert.deepEqual(compare({ creature: a, patch_doc: pd }, { creature: a, patch_doc: otherPd }), { status: 'differs', ops: [], patch_ops: [{ op: 'add', path: '/applied_selections/0', value: 'c0/e0' }], known: 0 }, 'the patch document is compared too');
  assert.equal(compare({ creature: a, patch_doc: pd }, { creature: a }).status, 'differs', 'an engine with no patch document');
  // a2cw: every pair is recorded from a Go with missing_removals, so a missing key is a difference again.
  assert.equal(compare({ creature: a, patch_doc: pd }, { creature: a, patch_doc: { ...structuredClone(pd), missing_removals: null } }).status, 'differs');
  assert.equal(compare({ creature: a, patch_doc: { ...structuredClone(pd), missing_removals: [{ name: 'X' }] } }, { creature: a, patch_doc: { ...structuredClone(pd), missing_removals: null } }).status, 'differs', 'a recorded list against null');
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

// Every operation is built (hgv6.4): every recorded pair, golden selections included, must match Go.
test('check runs every recorded pair, and each matches Go', async () => {
  const verdicts = await check();
  assert.equal(verdicts.length, index.pairs.length);
  // Where the engine is right and Go isn't, known.json says why: an AC note moves with AC (gsyso).
  // Recall Knowledge follows the creature's types (b7db9) until Go does the same: then its entries go, and these pairs are recorded again.
  const known = readJSON(join(FIXTURES, 'known.json'));
  const knowledge = index.pairs.filter((p) => known[p.template]?.some((k) => k.creature === p.creature && k.path === '/stat_block/creature_type/knowledge')).map((p) => p.id);
  const ahead = new Set(['monster_families/bestiary_2/worm_that_walks@monsters/claws_of_the_tyrant/garrholdion', ...knowledge]);
  for (const v of verdicts) assert.equal(v.status, ahead.has(v.id) ? 'known-only' : 'match', `${v.id}: ${JSON.stringify(v.ops ?? v.engine)}`);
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
  assert.deepEqual(parseArgs(['--live', '--template', 'a.json', '--template', 'b.json', '--creatures', 'all']), { template: ['a.json', 'b.json'], creature: [], live: true, creatures: 'all' });
  assert.deepEqual(parseArgs(['--template', 'a.json', '--creature', 'm/x.json']), { template: ['a.json'], creature: ['m/x.json'] });
  assert.deepEqual(parseArgs(['--pair', 'x@y']), { template: [], creature: [], pair: 'x@y' });
  assert.deepEqual(parseArgs(['--golden', '--repin', '--all']), { template: [], creature: [], golden: true, repin: true, all: true });
  assert.throws(() => parseArgs(['--template']), /--template needs a value/);
  assert.throws(() => parseArgs(['--nope']), /unknown argument --nope/);
});

test('liveGo caches a complete Go run whole, refuses a short one, and makes a bad cache file again', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'live-'));
  const file = join(dir, 'c', 't.gz');
  const pairs = [{ id: 'a' }, { id: 'b' }];
  const baseOf = (p) => ({ name: p.id });
  const go = (skip) => async (inputs, onResult) => {
    for (const i of inputs) if (i.id !== skip) onResult(i.id, { creature: { ...i.creature, elite: true } });
  };
  try {
    await assert.rejects(liveGo(go('b'), file, pairs, baseOf, {}), /no result for 1 of 2 pairs \(first b\)/);
    assert.equal(existsSync(file), false, 'a short run is not cached');
    const stored = await liveGo(go(), file, pairs, baseOf, {});
    assert.deepEqual(stored.a, { ops: [{ op: 'add', path: '/elite', value: true }] });
    const never = async () => { throw new Error('Go ran again'); };
    assert.deepEqual(await liveGo(never, file, pairs, baseOf, {}), stored, 'the next run reads the cache');
    writeFileSync(file, 'not gzip');
    assert.deepEqual(await liveGo(go(), file, pairs, baseOf, {}), stored, 'a cache file that does not read is made again');
    await assert.rejects(liveGo(async (inputs, onResult) => onResult('z', { creature: {} }), join(dir, 'x.gz'), pairs, baseOf, {}), /z, which was not asked for/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('every known.json entry names its creature file, a path and a reason', () => {
  for (const [template, entries] of Object.entries(readJSON(join(FIXTURES, 'known.json')))) {
    assert.match(template, /\.json$/);
    for (const k of entries) {
      assert.match(k.path, /^\/stat_block\//, template);
      assert.ok(k.reason, `${template} ${k.path}`);
      if (k.creature !== undefined) assert.match(k.creature, /^(monsters|npcs)\/.+\.json$/, template);
    }
  }
});
