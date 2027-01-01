// Lists every printed sentence of a class's records that our texts don't have: node tools/unsaid.mjs <pfsrd2-data> <class> [max feat level]
// A sentence here may be a number, a switch or a choice instead, or text read from print when a sheet is built (a cause, an instinct's parts,
// the Monk's text()). Feats in review/no_rules.js are only counted. A person reads the list.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { NO_RULES, OVERLAYS } from '../pf2e/records/index.js';
import { mergeOverlay, overlayFor } from '../pf2e/records.js';

const [data, cls, max = '4'] = process.argv.slice(2);
const files = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? files(p) : p.endsWith('.json') ? [p] : []; });
const load = (kind) => files(join(data, kind)).map((p) => JSON.parse(readFileSync(p, 'utf8'))).filter((r) => r.edition !== 'legacy');
const lower = (x) => String(x ?? '').toLowerCase();
// Every string a record of ours has, whatever field it's in.
const strings = (x) => (typeof x === 'string' ? [x] : x && typeof x === 'object' ? Object.entries(x).flatMap(([k, v]) => (k === 'json' ? [] : strings(v))) : []);
const plain = (s) => lower(s).replace(/[^a-z0-9+]/g, '');
// The printed texts of a body: its own, its sections' and its abilities', never its traits' or links'.
const printed = (x) => (x && typeof x === 'object' ? Object.entries(x).flatMap(([k, v]) => (['traits', 'links', 'sources'].includes(k) ? [] : typeof v === 'string' ? (['text', 'effect', 'trigger', 'requirement', 'frequency'].includes(k) ? [v] : []) : printed(v))) : []);
const sentences = (text) => text.replace(/\s+/g, ' ').split(/(?<=[.!?:])\s+(?:\* )?/).filter((s) => /[a-z]/i.test(s) && !s.startsWith('|'));
let count = 0;
const report = (title, body, ours) => {
  const have = plain(strings(ours).join(' '));
  const left = [...new Set(printed(body).flatMap(sentences))].filter((s) => !have.includes(plain(s)));
  count += left.length;
  if (left.length) console.log(`\n## ${title}\n${left.map((s) => `- ${s}`).join('\n')}`);
};
const klass = load('classes').find((c) => lower(c.name) === cls);
if (!klass) throw new Error(`no class ${cls}`);
for (const f of klass.class.features ?? []) report(`${f.name} (${f.level})`, f, OVERLAYS.filter((o) => o.type === 'class_feature' && lower(o.class?.name) === cls && lower(o.name) === lower(f.name)));
for (const r of load('subclasses').filter((s) => lower(s.subclass?.class) === cls)) report(r.name, r.subclass, mergeOverlay(r, overlayFor({ entry_id: r['entry-id'] })));
let skipped = 0;
for (const r of load('feats').filter((f) => f.feat?.level <= Number(max) && f.feat.traits?.some((t) => lower(t.name) === cls))) {
  if (NO_RULES.some((n) => n.entry_id === r['entry-id'])) { skipped += 1; continue; }
  report(`${r.name} (feat ${r.feat.level}, ${r.sources?.[0]?.name})`, { ...r.feat, prerequisite: undefined }, mergeOverlay(r, overlayFor({ entry_id: r['entry-id'] })));
}
console.log(`\n${count} sentences; ${skipped} feats reviewed as needing nothing aren't listed`);
