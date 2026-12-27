#!/usr/bin/env node
// Template parity harness (Phase 5, hgv6.1): runs creature × template through 521-engine and through
// pfsrd2-data-api's Go template engine (the oracle, frozen for Phase 5), and reports a structured diff per pair.
//
//   node tools/template-parity.mjs check                       every recorded pair (what CI runs)
//   node tools/template-parity.mjs check --pair <id>           one recorded pair, with its full diff
//   node tools/template-parity.mjs check --live --template <path> [--creatures all]
//                                                              one template on the five sample creatures, or on
//                                                              every creature, with Go run now
//   node tools/template-parity.mjs check --live --all          every template × every creature (slow)
//   node tools/template-parity.mjs record [--golden] [--template <path>]... [--creature <path>]... [--repin]
//                                                              record Go's output as fixtures: each template on
//                                                              each --creature, or on the five samples
//
// Paths are relative to pfsrd2-data (PFSRD2_DATA, default ../pfsrd2-data), e.g.
// monster_templates/monster_core/elite.json. Recording and --live need Go and a pfsrd2-data-api checkout
// (PFSRD2_DATA_API, default ../pfsrd2-data-api): its service/ is copied at the checkout's HEAD into
// ~/.cache/template-parity with tools/template-parity/recorder.go as cmd/parity, so nothing needs S3, a DB or a
// running server. A live run keeps Go's results there too, by data-api and pfsrd2-data commit, so the next run
// over the same corpus only runs the engine.
//
// Fixtures (test/fixtures/template-parity): index.json lists the pairs and go_commit, the data-api commit they
// were recorded at; data/ holds the creatures and templates they use, at their pfsrd2-data paths; go/ holds Go's
// result for each pair, as RFC 6902 ops from the base creature or an error. known.json lists, by template, diffs
// that are Go bugs (expected). If service/internal/template has changed since go_commit, check warns and record
// refuses unless given --repin: the oracle is frozen, so a change has to be noticed, not quietly re-recorded.
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';
import { applyOps, diff } from '../src/diff.js';

export { applyOps };

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, '..');
export const FIXTURES = join(REPO, 'test/fixtures/template-parity');
const DATA = process.env.PFSRD2_DATA ?? join(REPO, '../pfsrd2-data');
const API = process.env.PFSRD2_DATA_API ?? join(REPO, '../pfsrd2-data-api');
const CACHE = join(homedir(), '.cache/template-parity');
const RECORDER = join(HERE, 'template-parity/recorder.go');
// The sweep's sample creatures (pfsrd2-data-api corpus_sweep_test.go).
const SAMPLE = ['goblin_warrior', 'adult_red_dragon', 'skeleton_guard', 'lich', 'grizzly_bear'].map((n) => `monsters/bestiary/${n}.json`);

const readJSON = (path) => JSON.parse(readFileSync(path, 'utf8'));
const clone = (v) => JSON.parse(JSON.stringify(v));
export const fileOf = (id) => `${id.replaceAll('/', '~').replaceAll('@', '+')}.json`;
const git = (dir, ...args) => execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8' }).trim();

// One pair's verdict. go and engine are each { creature } or { error }; known is the template's entries from
// known.json ({ path, creature?, reason }): a diff op at or under a known path, for that creature or any, is expected.
export function compare(go, engine, known = [], creature = '') {
  if (go.error || engine.error) {
    if (go.error && engine.error) return { status: 'both-error', go: go.error, engine: engine.error };
    return { status: go.error ? 'go-error' : 'engine-error', go: go.error, engine: engine.error };
  }
  const expected = (op) => known.some((k) => (k.creature === undefined || k.creature === creature)
    && (op.path === k.path || op.path.startsWith(`${k.path}/`)));
  const ops = diff(go.creature, engine.creature);
  const unexpected = ops.filter((op) => !expected(op));
  if (unexpected.length) return { status: 'differs', ops: unexpected, known: ops.length - unexpected.length };
  // Go's patch document must come out the same, op for op, unless the creatures differ (known diffs): then its
  // patches differ too.
  if (!ops.length && go.patch_doc !== undefined) {
    // a2cw: pairs recorded before Go had missing_removals lack the key; the engine's null there is the same answer.
    // ponytail: drop this once every pair is re-recorded from a Go with a2cw (pfsrd2-data-api, after #93).
    const mine = engine.patch_doc?.missing_removals === null && !Object.hasOwn(go.patch_doc ?? {}, 'missing_removals')
      ? (({ missing_removals, ...rest }) => rest)(engine.patch_doc) : engine.patch_doc;
    const patchOps = diff(go.patch_doc, mine ?? null);
    if (patchOps.length) return { status: 'differs', ops: [], patch_ops: patchOps, known: 0 };
  }
  return { status: ops.length ? 'known-only' : 'match', known: ops.length };
}

// The engine side: (creature, template, selections) → { creature } | { error }. Phase 5 builds pf2e/templates.js
// (hgv6.2); until then every pair is an engine error.
export async function engineApply() {
  const mod = await import('../pf2e/templates.js').catch(() => null);
  return mod?.applyTemplateResult ? wrap(mod.applyTemplateResult) : () => ({ error: 'pf2e/templates.js has no applyTemplateResult' });
}
// A swapped-in spell by entry-id or game-id, from pfsrd2-data's spells, as the recorder finds it.
let spellIndex;
function resolveSpell(id) {
  if (!spellIndex) {
    spellIndex = new Map();
    const walk = (dir) => {
      for (const e of existsSync(dir) ? readdirSync(dir, { withFileTypes: true }) : []) {
        const path = join(dir, e.name);
        if (e.isDirectory()) walk(path);
        else if (e.name.endsWith('.json')) {
          try {
            const spell = JSON.parse(readFileSync(path, 'utf8'));
            for (const id of [spell['game-id'], spell['entry-id']]) if (id) spellIndex.set(id, path);
          } catch { /* not a spell */ }
        }
      }
    };
    walk(join(DATA, 'spells'));
  }
  const path = spellIndex.get(id);
  return path ? JSON.parse(readFileSync(path, 'utf8')) : undefined;
}
// apply returns a creature, or { creature, patch_doc } (applyTemplateResult).
export const wrap = (apply) => (creature, template, selections) => {
  try {
    const out = apply(clone(creature), template, selections, { resolveSpell });
    return out?.patch_doc !== undefined ? { creature: out.creature, patch_doc: out.patch_doc } : { creature: out };
  } catch (e) {
    return { error: e.message };
  }
};

// The files under service/internal/template that differ between commit and the data-api checkout's HEAD.
export function oracleChanges(commit) {
  if (!commit || !existsSync(API)) return [];
  const out = git(API, 'diff', '--name-only', commit, 'HEAD', '--', 'service/internal/template');
  return out ? out.split('\n') : [];
}
const warnChanges = (commit) => {
  const changed = oracleChanges(commit);
  if (changed.length) console.error(`warning: the Go oracle has changed since ${commit.slice(0, 12)}: ${changed.join(', ')}`);
};

// Builds the Go recorder from the data-api checkout's HEAD (named by that commit and recorder.go's hash, so an
// edit to either rebuilds it); returns [run, commit]. run takes pairs [{ id, creature, template, selections }]
// and resolves to Map id → { creature } | { error }.
function goRecorder() {
  const commit = git(API, 'rev-parse', 'HEAD');
  const source = readFileSync(RECORDER);
  const bin = join(CACHE, `recorder-${commit.slice(0, 12)}-${createHash('sha256').update(source).digest('hex').slice(0, 12)}`);
  if (!existsSync(bin)) {
    const src = join(CACHE, 'api');
    rmSync(src, { recursive: true, force: true });
    mkdirSync(src, { recursive: true });
    execFileSync('bash', ['-c', 'git -C "$0" archive "$1" service | tar -x -C "$2"', API, commit, src]);
    mkdirSync(join(src, 'service/cmd/parity'), { recursive: true });
    writeFileSync(join(src, 'service/cmd/parity/main.go'), source);
    execFileSync('go', ['build', '-o', bin, './cmd/parity'], { cwd: join(src, 'service'), stdio: 'inherit' });
    rmSync(src, { recursive: true, force: true });
  }
  // onResult(id, result), if given, takes each result as it comes, and nothing is kept.
  const run = (pairs, onResult) => new Promise((resolve, reject) => {
    const child = spawn(bin, [], { env: { ...process.env, PFSRD2_DATA: DATA }, stdio: ['pipe', 'pipe', 'inherit'] });
    const out = new Map();
    let buf = '';
    const fail = (e) => { child.kill(); reject(e); };
    child.stdout.setEncoding('utf8'); // a character split across two chunks stays whole
    child.stdout.on('data', (chunk) => {
      buf += chunk;
      let nl;
      while ((nl = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, nl);
        buf = buf.slice(nl + 1);
        try {
          const { id, ...r } = JSON.parse(line);
          if (onResult) onResult(id, r);
          else out.set(id, r);
        } catch (e) {
          fail(new Error(`recorder result ${line.slice(0, 120)}: ${e.message}`));
          return;
        }
      }
    });
    child.stdin.on('error', reject); // the recorder died mid-input; close reports why
    child.on('error', reject);
    child.on('close', (code) => (code === 0 ? resolve(out) : reject(new Error(`recorder exited ${code}`))));
    // pairs may be a lazy iterable: each is made only when the recorder can take it.
    (async () => {
      for (const p of pairs) if (!child.stdin.write(`${JSON.stringify(p)}\n`)) await once(child.stdin, 'drain');
      child.stdin.end();
    })().catch(fail);
  });
  return [run, commit];
}

// The data-api's golden cases: a base creature, a template and selections, by pfsrd2-data path.
function goldenPairs() {
  const dir = join(API, 'service/internal/template/testdata/golden');
  return readdirSync(dir).sort().map((name) => {
    const c = readJSON(join(dir, name, 'case.json'));
    return { id: `golden/${name}`, creature: c.source.base, template: c.source.template, selections: c.selections ?? [] };
  });
}

const pairId = (template, creature) => `${template.replace(/\.json$/, '')}@${creature.replace(/\.json$/, '')}`;
const listJSON = (dir) => readdirSync(join(DATA, dir), { recursive: true }).filter((f) => f.endsWith('.json')).map((f) => join(dir, f)).sort();
const allCreatures = () => [...listJSON('monsters'), ...listJSON('npcs')];
const allTemplates = () => [...listJSON('monster_templates'), ...listJSON('monster_families')];

// A pair's creature, template and selections, read from root (pfsrd2-data, or the fixtures' data/).
function load(root, p) {
  return { creature: readJSON(join(root, p.creature)), template: readJSON(join(root, p.template)), selections: p.selections ?? [] };
}
// Go's result stored as ops from the base creature, or an error, and back.
const withPatchDoc = (out, r) => (r.patch_doc === undefined ? out : { ...out, patch_doc: r.patch_doc });
const toStored = (base, r) => (r.error ? { error: r.error } : withPatchDoc({ ops: diff(base, r.creature) }, r));
const fromStored = (base, s) => (s.error ? { error: s.error } : withPatchDoc({ creature: applyOps(base, s.ops) }, s));

async function record(args) {
  const index = existsSync(join(FIXTURES, 'index.json')) ? readJSON(join(FIXTURES, 'index.json')) : { pairs: [] };
  const changed = oracleChanges(index.go_commit);
  if (changed.length && !args.repin) {
    throw new Error(`the Go oracle has changed since ${index.go_commit.slice(0, 12)} (${changed.join(', ')}); `
      + 'record with --repin to re-record every pair at the new commit');
  }
  const fresh = [
    ...(args.golden ? goldenPairs() : []),
    ...args.template.flatMap((t) => (args.creature.length ? args.creature : SAMPLE).map((c) => ({ id: pairId(t, c), creature: c, template: t, selections: [] }))),
  ];
  const ids = new Set(fresh.map((p) => p.id));
  // A new pin re-records every pair, so no fixture is left from the old commit.
  if (args.repin) fresh.push(...index.pairs.filter((p) => !ids.has(p.id)));
  if (!fresh.length) throw new Error('record needs --golden, --template <path> or --repin');
  if (args.creature.length && !args.template.length) throw new Error('--creature goes with --template');
  const [run, commit] = goRecorder();
  const results = await run(fresh.map((p) => ({ id: p.id, ...load(DATA, p) })));
  const missing = fresh.filter((p) => !results.has(p.id));
  if (missing.length) throw new Error(`Go gave no result for ${missing.length} pairs (first ${missing[0].id}); nothing recorded`);
  mkdirSync(join(FIXTURES, 'go'), { recursive: true });
  for (const p of fresh) {
    for (const path of [p.creature, p.template]) {
      mkdirSync(dirname(join(FIXTURES, 'data', path)), { recursive: true });
      writeFileSync(join(FIXTURES, 'data', path), readFileSync(join(DATA, path)));
    }
    writeFileSync(join(FIXTURES, 'go', fileOf(p.id)), `${JSON.stringify(toStored(readJSON(join(DATA, p.creature)), results.get(p.id)))}\n`);
  }
  for (const p of fresh) ids.add(p.id);
  index.go_commit = commit;
  index.pairs = [...index.pairs.filter((p) => !ids.has(p.id)), ...fresh].sort((a, b) => a.id.localeCompare(b.id));
  writeFileSync(join(FIXTURES, 'index.json'), `${JSON.stringify(index, null, 2)}\n`);
  console.log(`recorded ${fresh.length} pairs at pfsrd2-data-api ${commit.slice(0, 12)}`);
}

// Go's results for one template's pairs in a live run, from the cache file or run now and cached, each stored as
// ops from its base creature (baseOf(pair)): a whole corpus of Go documents is never held at once (hgv6.5). Only a
// run with a result for every pair is cached, written whole or not at all; a cache file that doesn't read is made
// again.
export async function liveGo(run, file, pairs, baseOf, template) {
  if (existsSync(file)) {
    try { return JSON.parse(gunzipSync(readFileSync(file))); } catch { rmSync(file); }
  }
  const byId = new Map(pairs.map((p) => [p.id, p]));
  const stored = {};
  const inputs = function* () { for (const p of pairs) yield { id: p.id, creature: baseOf(p), template, selections: [] }; };
  await run(inputs(), (id, r) => {
    if (!byId.has(id)) throw new Error(`Go gave a result for ${id}, which was not asked for`);
    stored[id] = toStored(baseOf(byId.get(id)), r);
  });
  const missing = pairs.filter((p) => !Object.hasOwn(stored, p.id));
  if (missing.length) throw new Error(`Go gave no result for ${missing.length} of ${pairs.length} pairs (first ${missing[0].id}); nothing cached`);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(`${file}.tmp`, gzipSync(JSON.stringify(stored)));
  renameSync(`${file}.tmp`, file);
  return stored;
}

// Runs the recorded pairs (or, with live, the given templates through Go) and returns [{ id, template, ...verdict }].
// engine, known and fixtures can be swapped (tests do). Live runs one template at a time, so Go's results for the
// whole corpus are never held at once.
export async function check({ pair, live = false, template = [], all = false, creatures = 'sample', fixtures = FIXTURES, engine, known } = {}) {
  known ??= readJSON(join(fixtures, 'known.json'));
  engine ??= await engineApply();
  const verdict = (root, p, go) => {
    const { creature, template: tmpl, selections } = load(root, p);
    return { id: p.id, template: p.template, ...compare(go, engine(creature, tmpl, selections), known[p.template], p.creature) };
  };
  if (live) {
    const templates = all ? allTemplates() : template;
    if (!templates.length) throw new Error('--live needs --template <path> or --all');
    const label = all || creatures === 'all' ? 'all' : 'sample';
    const bases = label === 'all' ? allCreatures() : SAMPLE;
    const [run, commit] = goRecorder();
    const verdicts = [];
    for (const t of templates) {
      const pairs = bases.map((c) => ({ id: pairId(t, c), creature: c, template: t, selections: [] }));
      const dir = join(CACHE, `go2-${commit.slice(0, 12)}-${git(DATA, 'rev-parse', 'HEAD').slice(0, 12)}`);
      const stored = await liveGo(run, join(dir, `${fileOf(`${t}@${label}`)}.gz`), pairs, (p) => readJSON(join(DATA, p.creature)), readJSON(join(DATA, t)));
      for (const p of pairs) verdicts.push(verdict(DATA, p, fromStored(readJSON(join(DATA, p.creature)), stored[p.id])));
    }
    return verdicts;
  }
  const index = readJSON(join(fixtures, 'index.json'));
  if (fixtures === FIXTURES) warnChanges(index.go_commit);
  const root = join(fixtures, 'data');
  const pairs = index.pairs.filter((p) => pair === undefined || p.id === pair);
  if (pair !== undefined && !pairs.length) throw new Error(`no recorded pair ${pair}`);
  return pairs.map((p) => verdict(root, p, fromStored(readJSON(join(root, p.creature)), readJSON(join(fixtures, 'go', fileOf(p.id))))));
}

export function parseArgs(argv) {
  const args = { template: [], creature: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const value = () => {
      if (i + 1 >= argv.length) throw new Error(`${a} needs a value`);
      return argv[++i];
    };
    if (a === '--template') args.template.push(value());
    else if (a === '--creature') args.creature.push(value());
    else if (a === '--pair') args.pair = value();
    else if (a === '--creatures') args.creatures = value();
    else if (['--live', '--all', '--golden', '--repin'].includes(a)) args[a.slice(2)] = true;
    else throw new Error(`unknown argument ${a}`);
  }
  return args;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [command, ...rest] = process.argv.slice(2);
  const args = parseArgs(rest);
  if (command === 'record') await record(args);
  else if (command === 'check') {
    const verdicts = await check(args);
    const counts = {};
    for (const v of verdicts) {
      counts[v.status] = (counts[v.status] ?? 0) + 1;
      if (v.status !== 'match' && v.status !== 'known-only') {
        const ops = v.patch_ops ?? v.ops;
        const what = v.patch_ops ? 'patch_doc ops' : 'ops';
        const detail = ops ? (args.pair ? JSON.stringify(ops, null, 2) : `${ops.length} ${what}, first ${ops[0].op} ${ops[0].path}`) : (v.engine ?? v.go);
        console.log(`${v.status.padEnd(12)} ${v.id}: ${detail}`);
      }
    }
    console.log(`${verdicts.length} pairs: ${Object.entries(counts).map(([s, n]) => `${s} ${n}`).join(', ')}`);
  } else {
    console.error('usage: template-parity.mjs check|record [options]; see the header comment');
    process.exit(2);
  }
}
