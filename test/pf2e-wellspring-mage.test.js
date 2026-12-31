// The Wellspring Mage (Secrets of Magic p. 248, bd_521Studios-fc82.66), a legacy class archetype for a class with a spell repertoire: the Bard.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Registry, build } from '../src/index.js';
import { MODULES } from '../pf2e/modules.js';
import { mergeOverlay, overlayFor, ownRecord } from '../pf2e/records.js';
import { characterDocument } from '../pf2e/character.js';
import { withPrerequisites } from '../pf2e/prerequisites.js';
import { COMMON_LANGUAGES, SKILL_ATTRIBUTES } from '../pf2e/rules.js';
import { validate } from './helpers/json-schema.js';

const read = (p) => JSON.parse(readFileSync(new URL(`./fixtures/character/published/${p}.json`, import.meta.url), 'utf8'));
const schema = JSON.parse(readFileSync(new URL('../schemas/lab-record-0.1.schema.json', import.meta.url), 'utf8'));
const P = Object.fromEntries(Object.entries({
  bard: 'classes/player_core/bard', wizard: 'classes/player_core/wizard', fist: 'weapons/player_core/fist', wellspring: 'archetypes/secrets_of_magic/wellspring_mage',
  dedication: 'feats/secrets_of_magic/wellspring_mage_dedication', control: 'feats/secrets_of_magic/wellspring_control',
}).map(([k, p]) => [k, read(p)]));
const published = new Map(Object.values(P).map((p) => [p['entry-id'], p]));
const REGISTRY = new Registry();
for (const [hash, fn] of Object.entries(MODULES)) REGISTRY.addModule(hash, fn);
const LISTS = { skills: Object.keys(SKILL_ATTRIBUTES), languages: COMMON_LANGUAGES };
const ROOT = overlayFor({ id: 'pf2e:rules:character' });
const refOf = (p) => ({ name: p.name, entry_id: p['entry-id'], game_id: p['game-id'], version: '1.0', book: p.sources[0].name, page: p.sources[0].page });
const recordFor = (ref) => (ref.id === ROOT.id ? ROOT : published.has(ref.entry_id) ? mergeOverlay(published.get(ref.entry_id), overlayFor(ref)) : ownRecord(ref));
const id = (n) => `01JG4ZH000000000000000${String(n).padStart(4, '0')}`;
const [CLASS, ARCH] = [id(2), id(3)];
const choice = (n, slot, p) => ({ kind: 'choice', id: id(n), v: 1, params: { slot, pick: p.sources ? refOf(p) : p } });
const cross = (app) => ({ kind: 'cross', id: id(99), v: 1, params: { on: { app } } });
const make = (level, more = [], { cls = 'bard', archetype = true } = {}) => {
  const r = withPrerequisites(build(ROOT, [choice(1, 'root/level', { number: level }), choice(2, 'root/class', P[cls]), ...(archetype ? [choice(3, `${CLASS}/class-archetype`, P.wellspring)] : []), ...more], recordFor, { registry: REGISTRY, lists: LISTS }));
  const { json: doc, skipped } = characterDocument(r, { name: 'X' });
  assert.deepEqual([validate(schema.$defs.pf2e_character_section, doc.character, schema), (skipped ?? []).filter((x) => x.list === 'abilities.automatic')], [[], []]);
  const lines = Object.fromEntries((doc.stat_block.defense.automatic_abilities ?? []).map((a) => [a.name, a]));
  return { r, doc, lines, open: r.open, said: r.marks.map((m) => [m.code, m.kind]), casts: doc.character.spellcasting?.[0] };
};

test('at every level: one slot fewer of each rank and one cantrip fewer, and the repertoire as the class learns it', () => {
  for (let level = 1; level <= 20; level++) {
    const [a, b] = [make(level), make(level, [], { archetype: false })];
    const { slots } = P.bard.class.spell_slots.rows.find((x) => x.level === level);
    const less = Object.fromEntries(Object.entries(slots).map(([r, n]) => [r, (parseInt(n, 10) || 0) - 1]).filter(([, n]) => n > 0));
    assert.deepEqual([a.casts.slots, a.casts.cantrips, a.said], [less, b.casts.cantrips - 1, []], `level ${level}`);
    for (let r = 1; r <= 10; r++) assert.ok(!a.r.graph.names().includes(`spellcasting.bard.slots.${r}`) || a.r.graph.resolve(`spellcasting.bard.slots.${r}`) >= 0, `level ${level}, rank ${r}`);
    const learns = ({ open }) => open.filter((s) => /repertoire-level/.test(s));
    assert.deepEqual(learns(a), learns(b));
  }
});

test('the record and the sheet say it is legacy, and the surges are print\'s', () => {
  const { doc, lines } = make(4, [choice(10, `${CLASS}/bard-feat-4`, P.control)]);
  assert.equal(doc.character.class_archetype.legacy, true);
  assert.deepEqual(doc.character.feats.filter((f) => f.kind === 'class').map((f) => [f.feat.name, f.legacy, f.slot]), [['Wellspring Mage Dedication', true, `${CLASS}/bard-feat-2`], ['Wellspring Control', true, `${CLASS}/bard-feat-4`]]);
  for (const p of [P.wellspring, P.dedication, P.control]) assert.ok(mergeOverlay(p, overlayFor(refOf(p))).legacy === true && p.edition === 'legacy' && p.alternate_link === undefined, p.name);
  const { sections, adjustments: [adjusted] } = P.wellspring.archetype;
  for (const name of ['Wellspring Surges', 'Table 5-2: Wellspring Surges']) assert.equal(lines[name].text, sections.find((s) => s.name === name).text);
  assert.equal(lines['Table 5-2: Wellspring Surges'].text.split('\n').filter((l) => /^\| \d/.test(l)).length, 20);
  // Every sentence of the wellspring's own lines is print's.
  const flat = (s) => s.replace(/\*\*[^*]+\*\*/g, '').replace(/\s+/g, ' ').trim();
  const print = flat([adjusted.text, adjusted.critical_success, adjusted.success, adjusted.failure].join(' '));
  for (const part of lines['Wellspring Magic'].text.split('\n\n')) assert.ok(print.includes(flat(part)), part);
  assert.equal(lines['Wellspring Mage Dedication'].text, P.dedication.feat.text);
  assert.equal(lines['Wellspring Control'].text, P.control.feat.text);
});

test('two temporary slots a day, until the dedication', () => {
  const limited = (...a) => 'Wellspring Magic Limit' in make(...a).lines;
  assert.ok(P.wellspring.archetype.adjustments[0].text.includes(make(1).lines['Wellspring Magic Limit'].text));
  assert.deepEqual([limited(1), limited(2), limited(20), limited(2, [cross(`${ARCH}/dedication`)])], [true, false, false, true]);
});

test('a class with no repertoire asks the GM; crossed out, the class is as before', () => {
  assert.deepEqual(make(1, [], { cls: 'wizard' }).said, [['off_list', 'ask']]);
  const see = ({ doc, open, said }) => [doc.character.feats, doc.character.spellcasting, doc.stat_block.defense, open, said.filter(([c]) => c !== 'crossed_out')];
  for (const level of [1, 19]) assert.deepEqual(see(make(level, [cross(ARCH)])), see(make(level, [], { archetype: false })));
});

test('the class crossed out takes the archetype with it', () => {
  assert.deepEqual([[], [cross(CLASS)]].map((more) => 'Wellspring Magic' in make(5, more).lines), [true, false]);
});

test('the 10th-rank slot is gone, the sheet says print does it, and a GM can give it back', () => {
  const NOTE = 'Wellspring Magic (10th Rank)';
  const [before, at] = [make(18), make(19)];
  assert.deepEqual([NOTE in before.lines, NOTE in at.lines, at.casts.slots[10]], [false, true, undefined]);
  assert.ok(P.wellspring.archetype.adjustments[0].text.includes('Reduce your number of spell slots of each spell level by 1.'));
  const back = make(19, [{ kind: 'give', id: id(40), v: 1, params: { record: { json: { name: 'The GM allows it', effects: [{ target: 'spellcasting.bard.slots.10', value: 1 }] } } } }]);
  assert.deepEqual(back.casts.slots, { ...at.casts.slots, 10: 1 });
  assert.deepEqual(back.r.marks.filter((m) => m.kind === 'fault'), []);
});
