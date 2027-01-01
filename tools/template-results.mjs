#!/usr/bin/env node
// The engine's own recorded results (qn7m4): every template and family file on a few creatures, and each option once.
//
//   node tools/template-results.mjs diff [commit]   what this tree's engine changes against commit's (default origin/main),
//                                                   by field and kind, with a few whole values: put it in the PR
//   node tools/template-results.mjs record          writes results.json from this tree's engine
//   node tools/template-results.mjs corpus          re-reads the data from pfsrd2-data's origin/main (PFSRD2_DATA), then
//                                                   records. Its own PR, never with a rule change
//
// test/fixtures/template-results: index.json has the data's commit, the creatures, the answers that take more than an
// option's number, and why an option changes nothing (unchanged); corpus.ndjson.gz the documents; results.json a hash per
// apply. A hash says a result changed, never that it was right: a new rule needs a result worked by hand from the book.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';
import { applyTemplateResult } from '../pf2e/templates.js';
import { templateResults } from '../test/helpers/template-results.js';

const REPO = fileURLToPath(new URL('..', import.meta.url));
const DIR = join(REPO, 'test/fixtures/template-results');
const DATA = process.env.PFSRD2_DATA ?? join(REPO, '../pfsrd2-data');
const readJSON = (name) => JSON.parse(readFileSync(join(DIR, name), 'utf8'));
const writeJSON = (name, v) => writeFileSync(join(DIR, name), `${JSON.stringify(v, null, 1)}\n`);

export function run(apply = applyTemplateResult, onResult) {
  return templateResults({ corpus: gunzipSync(readFileSync(join(DIR, 'corpus.ndjson.gz'))).toString(), index: readJSON('index.json'), apply, onResult,
    hash: (s) => createHash('sha256').update(s).digest('hex').slice(0, 16) });
}

function record() {
  const { results, idle } = run();
  writeJSON('results.json', results);
  const { unchanged } = readJSON('index.json');
  console.log(`${Object.keys(results).length} results recorded`);
  for (const k of idle.filter((x) => !unchanged[x])) console.log(`changes nothing, so give it a creature or a reason in index.json: ${k}`);
}

function corpus() {
  const git = (...args) => execFileSync('git', ['-C', DATA, ...args], { maxBuffer: 1e9 });
  const index = readJSON('index.json');
  const commit = git('rev-parse', 'origin/main').toString().trim();
  const paths = [...new Set([...index.creatures, ...index.more_creatures, ...index.answers.map((a) => a.creature), ...index.spells,
    ...git('ls-tree', '-r', '--name-only', commit, 'monster_templates', 'monster_families').toString().split('\n').filter((p) => p.endsWith('.json')).sort()])];
  const lines = paths.map((path) => JSON.stringify({ path: index.spells.includes(path) ? `records/${path}` : path, doc: JSON.parse(git('show', `${commit}:${path}`)) }));
  // The deities and domains are the ones choose-deity.json has, with our alignments.
  const { records } = JSON.parse(readFileSync(join(REPO, 'test/fixtures/choose-deity.json'), 'utf8'));
  lines.push(...records.map((doc) => JSON.stringify({ path: `records/${doc['entry-id']}`, doc })));
  writeFileSync(join(DIR, 'corpus.ndjson.gz'), gzipSync(`${lines.join('\n')}\n`, { level: 9 }));
  writeJSON('index.json', { ...index, data_commit: commit });
}

// What differs, as [path, kind, before, after]. A list's entries go by name where each has its own, so one taken out is
// "removed" and not a change to every entry after it.
const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const byName = (v) => Array.isArray(v) && v.every((x) => typeof x?.name === 'string') && new Set(v.map((x) => x.name)).size === v.length;
export function changes(a, b, path = '') {
  if (JSON.stringify(a) === JSON.stringify(b)) return [];
  if (a === undefined) return [[path, 'added', a, b]];
  if (b === undefined) return [[path, 'removed', a, b]];
  const named = byName(a) && byName(b);
  if (!named && !(Array.isArray(a) && Array.isArray(b)) && !(isObject(a) && isObject(b))) return [[path, typeof b === 'number' ? 'number' : typeof b === 'string' ? 'text' : 'changed', a, b]];
  const [x, y] = [a, b].map((l) => new Map(named ? l.map((e) => [e.name, e]) : Object.entries(l)));
  const shared = (m, other) => JSON.stringify([...m.keys()].filter((k) => other.has(k)));
  return [...new Set([...x.keys(), ...y.keys()])].flatMap((k) => changes(x.get(k), y.get(k), `${path}/${Array.isArray(a) ? '*' : k}`))
    .concat(shared(x, y) === shared(y, x) ? [] : [[path, 'order', a, b]]);
}

async function compare(rev = 'origin/main') {
  const cache = join(homedir(), '.cache/template-results');
  mkdirSync(cache, { recursive: true });
  const dir = mkdtempSync(join(cache, 'rev-'));
  try {
    execFileSync('bash', ['-c', 'git -C "$0" archive "$1" src pf2e package.json | tar -x -C "$2"', REPO, rev, dir]);
    const { applyTemplateResult: before } = await import(pathToFileURL(join(dir, 'pf2e/templates.js')));
    const [was, now] = [run(before), run()];
    const keys = [...new Set([...Object.keys(was.results), ...Object.keys(now.results)])].filter((k) => was.results[k] !== now.results[k]);
    const changed = new Set(keys);
    const docs = [{}, {}];
    run(before, (k, r) => { if (changed.has(k)) docs[0][k] = r; });
    run(undefined, (k, r) => { if (changed.has(k)) docs[1][k] = r; });
    const groups = new Map();
    const alone = { 'no longer do anything': [], 'now do something': [] };
    for (const k of keys) {
      if (!docs[0][k] || !docs[1][k]) { alone[docs[0][k] ? 'no longer do anything' : 'now do something'].push(k); continue; }
      // The patches only where nothing else differs: otherwise they say the same change again.
      const own = changes(docs[0][k].creature, docs[1][k].creature, '/creature').concat(changes(docs[0][k].warnings, docs[1][k].warnings, '/warnings'));
      for (const [path, kind, from, to] of own.length ? own : changes(docs[0][k].patch_doc, docs[1][k].patch_doc, '/patch_doc')) {
        const name = `${path} (${kind})`;
        if (!groups.has(name)) groups.set(name, { applies: new Set(), examples: [] });
        const g = groups.get(name);
        if (!g.applies.has(k) && g.examples.length < 3) g.examples.push(`${k}\n      before ${JSON.stringify(from) ?? 'nothing'}\n      after  ${JSON.stringify(to) ?? 'nothing'}`);
        g.applies.add(k);
      }
    }
    console.log(`${keys.length} of ${Object.keys(now.results).length} results differ from ${rev}`);
    for (const [what, list] of Object.entries(alone)) if (list.length) console.log(`\n${what}: ${list.length} applies\n    ${list.slice(0, 10).join('\n    ')}`);
    for (const [name, g] of [...groups].sort((a, b) => b[1].applies.size - a[1].applies.size)) console.log(`\n${name}: ${g.applies.size} applies\n    ${g.examples.join('\n    ')}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [cmd, rev] = process.argv.slice(2);
  if (cmd === 'diff') await compare(rev);
  else if (cmd === 'record') record();
  else if (cmd === 'corpus') { corpus(); record(); }
  else { console.error('usage: node tools/template-results.mjs diff [commit] | record | corpus'); process.exit(2); }
}
