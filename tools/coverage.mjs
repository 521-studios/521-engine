// Write docs/coverage.md: how much of what's published the character rules read, by book and level (asked for by the PM,
// 2027-01-01). Run it in every PR that reads more records.
// Usage: node tools/coverage.mjs <pfsrd2-data> [git ref, origin/main] > docs/coverage.md
// An option's state: unread ("its rules aren't read yet", or an item that gives nothing), lines (only not_encoded lines), part (something on the
// sheet, and lines), whole, or none (NO_RULES: it needs nothing there). Read is part, whole or none. A class is unread while a feature of its own is a line.
import { execFileSync } from 'node:child_process';
import { mergeOverlay, overlayFor } from '../pf2e/records.js';
import { NO_RULES } from '../pf2e/records/index.js';
import { UNBURDENED_IRON } from '../pf2e/armor.js';
import { BURN_IT } from '../pf2e/strikes.js';

const [data, ref = 'origin/main'] = process.argv.slice(2);
if (!data) { console.error('usage: node tools/coverage.mjs <pfsrd2-data> [git ref]'); process.exit(1); }
const git = (args, input) => execFileSync('git', ['-C', data, ...args], { input, maxBuffer: 2 ** 31 });
const load = (...dirs) => {
  const files = git(['ls-tree', '-r', '--name-only', ref, '--', ...dirs]).toString().split('\n').filter((f) => f.endsWith('.json'));
  const out = git(['cat-file', '--batch'], files.map((f) => `${ref}:${f}\n`).join(''));
  let at = 0;
  return files.map((f) => {
    const end = out.indexOf(10, at);
    const size = Number(out.subarray(at, end).toString().split(' ')[2]);
    at = end + size + 2;
    return [f.split('/')[0], JSON.parse(out.subarray(end + 1, end + 1 + size))];
  });
};
const ELSEWHERE = [UNBURDENED_IRON, BURN_IT]; // what they give is in the armor's or the Strike's rules
const none = new Set(NO_RULES.map((o) => o.entry_id));
const state = (type, json) => {
  if (none.has(json['entry-id'])) return 'none';
  // A bomb is read at a grade, so an item is looked at in its first version.
  const variant = type === 'equipment' ? json.stat_block?.variants?.[0]?.name : undefined;
  const r = mergeOverlay(json, overlayFor({ entry_id: json['entry-id'] }), { variant });
  const lines = r.not_encoded ?? [];
  const gives = ELSEWHERE.includes(json['entry-id']) || Boolean(r.effects?.length || r.choices?.length || r.grants?.length || r.damage || r.companion || Object.keys(r.nodes ?? {}).length);
  if (lines.some((l) => /its rules aren't read yet$/.test(l) || (type === 'classes' && / \(level \d+\)$/.test(l))) || (type === 'equipment' && !gives && !lines.length)) return 'unread';
  return !lines.length ? 'whole' : gives ? 'part' : 'lines';
};
// Some entries are in two books' folders with one entry id: each counts once.
const once = (files) => { const seen = new Set(); return files.filter(([, j]) => !j['entry-id'] || (!seen.has(j['entry-id']) && seen.add(j['entry-id']))); };

const BANDS = [[5, '1-5'], [10, '6-10'], [20, '11-20']];
const band = (level) => BANDS.find(([top]) => level <= top)[1];
const COLUMNS = ['Classes', 'Subclasses', 'Class archetypes', 'Heritages', ...BANDS.map(([, b]) => `Feats ${b}`)];
const column = { classes: 'Classes', subclasses: 'Subclasses', archetypes: 'Class archetypes', heritages: 'Heritages' };
const tally = new Map(); // row -> column -> { all, and each state's count }
const add = (map, row, col, ok) => {
  if (!map.has(row)) map.set(row, {});
  const cell = (map.get(row)[col] ??= { all: 0, unread: 0, lines: 0, part: 0, whole: 0, none: 0 });
  cell[ok] += 1;
  cell.all += 1;
};
const CLASSES = { 'Player Core': ['Bard', 'Cleric', 'Druid', 'Fighter', 'Ranger', 'Rogue', 'Witch', 'Wizard'],
  'Player Core 2': ['Alchemist', 'Barbarian', 'Champion', 'Investigator', 'Monk', 'Oracle', 'Sorcerer', 'Swashbuckler'] };
const kinds = new Map();
const books = { remastered: new Map(), legacy: new Map() };
for (const [type, json] of once(load(...Object.keys(column), 'feats'))) {
  const ok = state(type, json);
  const book = json.sources?.[0]?.name ?? 'No book';
  const edition = json.edition === 'legacy' ? 'legacy' : 'remastered';
  const col = column[type] ?? `Feats ${band(json.feat.level)}`;
  add(books[edition], book, col, ok);
  add(tally, edition === 'legacy' ? 'All legacy books' : 'All remastered books', col, ok);
  if (type !== 'feats' || !CLASSES[book]) continue;
  const traits = (json.feat.traits ?? []).map((t) => t.name);
  const own = Object.values(CLASSES).flat().filter((c) => traits.includes(c));
  const kind = json.feat.archetype?.length || traits.includes('Archetype') ? ['Archetype'] : own.length ? own : [traits.includes('General') || traits.includes('Skill') ? 'General and skill' : 'Ancestry, heritage and lineage'];
  for (const k of kind) add(kinds, `${book}: ${k}`, col, ok);
}
const gear = new Map();
const HANDLED = ['Runes', 'Materials']; // they go on another item
for (const [, json] of once(load('equipment'))) {
  const category = json.stat_block?.item_category ?? 'Other';
  if (HANDLED.includes(category) || !/item bonus/i.test(JSON.stringify(json.stat_block))) continue;
  const ok = state('equipment', json);
  add(gear, category, 'Read', ok);
  add(gear, 'Total', 'Read', ok);
}
const cell = (c) => (c ? `${c.part + c.whole + c.none} of ${c.all}${c.lines ? ` (+${c.lines})` : ''}` : '');
const table = (first, columns, rows, show = cell) => [`| ${[first, ...columns].join(' | ')} |`, `|${'---|'.repeat(columns.length + 1)}`,
  ...rows.map(([name, row]) => `| ${[name, ...columns.map((c) => show(row[c]))].join(' | ')} |`)].join('\n');
const byName = (map) => [...map].sort(([a], [b]) => (a < b ? -1 : 1));
const feats = COLUMNS.slice(-BANDS.length);
console.log(`# What the character rules read

Written by \`tools/coverage.mjs\` from pfsrd2-data ${git(['rev-parse', '--short=10', ref]).toString().trim()}; don't edit it by hand. Run it in every PR that reads more records.

"12 of 40 (+3)" means that 12 of the 40 published are read: what they do is on the sheet, or part of it is and the rest has its own line, or they need nothing there. The 3 more have only lines saying what isn't on the sheet, so they give no number. The rest say "its rules aren't read yet". Every ancestry and background is read from print, so they have no column. A class is read once none of its own features, at any level, is left as a line. Spells are listed by name and link, so there is nothing to count. An entry in two books' folders counts once.

## In total

${table('', COLUMNS, byName(tally).reverse())}

What that hides, in the remastered books:

${table('', COLUMNS, [['All on the sheet', 'whole'], ['Partly, with lines for the rest', 'part'], ['Needs nothing on the sheet', 'none'], ['Only lines', 'lines'], ['Not read yet', 'unread']]
    .map(([name, k]) => [name, Object.fromEntries(COLUMNS.map((c) => [c, tally.get('All remastered books')[c][k]]))]), String)}

## Player Core and Player Core 2 feats

A feat of two classes counts in both.

${table('Feats', feats, byName(kinds))}

## Equipment that prints an item bonus, every book

Basic weapons, armor and shields have records of their own, which are read from print, and runes and materials go on another item, so none of those are counted here. Magic items, specific armor and weapons (Victory Plate) and the general entries (Magic Armor) are. A bomb is counted with its first grade chosen. The rest say "its rules aren't read yet".

${table('', ['Read'], [...gear].sort(([a, x], [b, y]) => (b === 'Total') - (a === 'Total') || y.Read.all - x.Read.all || (a < b ? -1 : 1)))}

## Remastered books

${table('Book', COLUMNS, byName(books.remastered))}

## Legacy books

${table('Book', COLUMNS, byName(books.legacy))}`);
