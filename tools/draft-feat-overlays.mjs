#!/usr/bin/env node
// Drafts feat overlays for a person to review (fc82.39, labs.md §13 step 5). Nothing it writes is loaded: a reviewed
// draft is moved into pf2e/records/feat/ by hand, or the feat goes on pf2e/records/review/no_rules.js.
//   node tools/draft-feat-overlays.mjs <pfsrd2-data> <out dir> [--book player_core] [--traits General,Fighter,Human,Elf] [--max-level 5]
// It prints how many feats in scope, and in the whole book, are read in full, read in part, need nothing, or aren't read.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { overlayFor } from '../pf2e/records.js';
import { NO_RULES } from '../pf2e/records/index.js';

const args = process.argv.slice(2);
const opt = (name, dflt) => { const i = args.indexOf(`--${name}`); return i < 0 ? dflt : args.splice(i, 2)[1]; };
const book = opt('book', 'player_core');
const traits = opt('traits', 'General,Fighter,Human,Elf').split(',').map((t) => t.trim().toLowerCase());
const maxLevel = Number(opt('max-level', '5'));
const [data, out] = args;
if (!data || !out) { console.error('usage: draft-feat-overlays.mjs <pfsrd2-data> <out dir> [--book b] [--traits a,b] [--max-level n]'); process.exit(2); }
const repo = resolve(fileURLToPath(new URL('..', import.meta.url)));
const rel = relative(repo, resolve(out));
if (rel === '' || (!rel.startsWith('..') && !isAbsolute(rel))) {
  console.error(`refusing to write inside the repo (${resolve(out)}): drafts are reviewed by hand, never loaded`); process.exit(2);
}

// What a sentence does, by its words. The first family that matches wins; a person reads every one.
const FAMILIES = [
  ['grows', /\b(?:at \d+(?:st|nd|rd|th) level|when you (?:become|reach|are) (?:an? )?(?:expert|master|legendary)|if you(?:'re| are) (?:an? )?(?:expert|master|legendary)|your level|half your level)\b/i],
  ['situational', /\+\d+ (?:circumstance|status|item) bonus\b[^.]*\b(?:to|on|against|when|while|if)\b|\bpenalty\b/i],
  ['number', /\bincrease (?:your )?(?:maximum hit points|speed)|\bspeeds? (?:increases?|by)\b|\+\d+ (?:circumstance|status|item) bonus\b|\breduce the dc\b|\bresistance \d+/i],
  ['trains', /\b(?:become|becomes|you're|you are|are now) (?:trained|an expert|a master|legendary)\b|\bproficiency rank\b|\bgain (?:the )?trained proficiency\b/i],
  ['feat', /\bgain (?:the|a|an|one|two) [^.]*\bfeats?\b/i],
  ['spell', /\b(?:innate spells?|cantrips?|cast [^.]* as an? (?:innate|divine|arcane|occult|primal) spell)\b/i],
  ['choice', /\b(?:choose|of your choice|select)\b/i],
];
const REPEATS = /\byou can (?:select|take|choose) this feat (?:more than once|multiple times|again)\b/i;
const sentences = (t) => String(t ?? '').split(/(?<=[.!?])\s+(?=[A-Z])/).map((s) => s.trim()).filter(Boolean);
const kindOf = (s) => FAMILIES.find(([, re]) => re.test(s))?.[0];
const id = (name) => String(name).toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
const status = (entry) => (NO_RULES.some((r) => r.entry_id === entry) ? 'needs nothing'
  : ((o) => (!o ? 'not read' : o.not_encoded?.length ? 'read in part' : 'read in full'))(overlayFor({ entry_id: entry })));

const dir = join(data, 'feats', book);
const feats = readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')));
const inScope = (j) => (j.feat?.level ?? 99) <= maxLevel && (j.feat?.traits ?? []).some((t) => traits.includes(String(t?.name).toLowerCase()));
const counts = (list) => list.reduce((c, j) => ({ ...c, [status(j['entry-id'])]: (c[status(j['entry-id'])] ?? 0) + 1 }), {});

mkdirSync(out, { recursive: true });
const kinds = {};
let drafted = 0;
for (const j of feats.filter(inScope)) {
  const hits = sentences(j.feat.text).map((s) => [kindOf(s), s]).filter(([k]) => k);
  for (const [k] of hits) kinds[k] = (kinds[k] ?? 0) + 1;
  if (!hits.length || status(j['entry-id']) !== 'not read') continue;
  const src = j.sources?.[0];
  const action = j.feat.action_type?.name;
  const lines = [
    `// ${j.name} (${src?.name ?? book} p. ${src?.page ?? '?'})${action ? `, ${action}` : ''}. DRAFT: review every line against print.`,
    ...(action ? ['// An action: what stays inside it needs nothing; a number it raises for a while is a switch, off by default.'] : []),
    ...(REPEATS.test(JSON.stringify(j.feat)) ? ['// Repeatable: mergeOverlay reads that from print.'] : []),
    'export default {',
    `  entry_id: '${j['entry-id']}',`,
    ...hits.map(([k, s]) => `  // TODO ${k}: "${s.replace(/\*\//g, '* /')}"`),
    ...(/increase your maximum hit points by your level/i.test(j.feat.text) ? ["  effects: [{ target: 'hp_max', from: 'level' }],"] : []),
    '};',
    '',
  ];
  writeFileSync(join(out, `${id(j.name)}.js`), lines.join('\n'));
  drafted++;
}
console.log(JSON.stringify({ book, traits, max_level: maxLevel, drafted, sentences: kinds, scope: { feats: feats.filter(inScope).length, ...counts(feats.filter(inScope)) }, book_total: { feats: feats.length, ...counts(feats) } }, null, 1));
