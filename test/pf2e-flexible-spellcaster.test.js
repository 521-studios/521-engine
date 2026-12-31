// The flexible spellcaster (Secrets of Magic p. 209, bd_521Studios-fc82.66), a legacy class archetype of the Cleric, the Druid, the Witch and the Wizard.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Registry, build } from '../src/index.js';
import { MODULES } from '../pf2e/modules.js';
import { mergeOverlay, overlayFor, ownRecord, spellId } from '../pf2e/records.js';
import { characterDocument } from '../pf2e/character.js';
import { withPrerequisites } from '../pf2e/prerequisites.js';
import { COMMON_LANGUAGES, SKILL_ATTRIBUTES } from '../pf2e/rules.js';
import { validate } from './helpers/json-schema.js';

const read = (p) => JSON.parse(readFileSync(new URL(`./fixtures/character/published/${p}.json`, import.meta.url), 'utf8'));
const schema = JSON.parse(readFileSync(new URL('../schemas/lab-record-0.1.schema.json', import.meta.url), 'utf8'));
const P = Object.fromEntries(Object.entries({
  wizard: 'classes/player_core/wizard', druid: 'classes/player_core/druid', witch: 'classes/player_core/witch', cleric: 'classes/player_core/cleric', fist: 'weapons/player_core/fist',
  shield: 'feats/player_core/shield_block', flexible: 'archetypes/secrets_of_magic/flexible_spellcaster', dedication: 'feats/secrets_of_magic/flexible_spellcaster_dedication',
  battle: 'subclasses/player_core/school_of_battle_magic', blending: 'subclasses/player_core/spell_blending',
}).map(([k, p]) => [k, read(p)]));
const FEATS = Object.fromEntries([['core_rulebook', 'call_of_the_wild clever_counterspell infinite_possibilities reprepare_spell spell_combination'],
  ['advanced_players_guide', 'elemental_summons miraculous_possibility rites_of_convocation rites_of_transfiguration']].flatMap(([book, names]) => names.split(' ').map((n) => [n, [read(`feats/${book}/${n}`), read(`feats/player_core/${n}`)]])));
let aonid = 92000;
const made = (name, rank, traits = []) => ({ name, type: 'spell', 'entry-id': `00000000-0000-4000-8000-0000000${aonid}`, 'game-id': '0'.repeat(32), aonid: aonid++, sources: [{ name: 'Player Core', page: 1 }],
  spell: { name, rank, spell_type: 'spell', traits: traits.map((t) => ({ name: t })), spell_access: ['arcane', 'divine', 'primal'].map((t) => ({ access_type: 'tradition', name: t })) } });
const S = { one: made('One', 1), two: made('Two', 1), three: made('Three', 2), nine: made('Nine', 9), ten: made('Ten', 10) };
const published = new Map([...Object.values(P), ...Object.values(S), ...Object.values(FEATS).flat()].map((p) => [p['entry-id'], p]));
const REGISTRY = new Registry();
for (const [hash, fn] of Object.entries(MODULES)) REGISTRY.addModule(hash, fn);
const LISTS = { skills: Object.keys(SKILL_ATTRIBUTES), languages: COMMON_LANGUAGES };
const ROOT = overlayFor({ id: 'pf2e:rules:character' });
const refOf = (p) => ({ name: p.name, entry_id: p['entry-id'], game_id: p['game-id'], version: '1.0', book: p.sources[0].name, page: p.sources[0].page });
const recordFor = (ref) => (ref.id === ROOT.id ? ROOT : published.has(ref.entry_id) ? mergeOverlay(published.get(ref.entry_id), overlayFor(ref)) : ownRecord(ref));
const id = (n) => `01JG4ZH000000000000000${String(n).padStart(4, '0')}`;
const [CLASS, ARCH] = [id(2), id(3)];
const choice = (n, slot, p) => ({ kind: 'choice', id: id(n), v: 1, params: { slot, pick: p.sources ? refOf(p) : p } });
const cross = (app, n = 99) => ({ kind: 'cross', id: id(n), v: 1, params: { on: { app } } });
const make = (cls, level, more = [], archetype = true) => {
  const r = withPrerequisites(build(ROOT, [choice(1, 'root/level', { number: level }), choice(2, 'root/class', P[cls]), ...(archetype ? [choice(3, `${CLASS}/class-archetype`, P.flexible)] : []), ...more], recordFor, { registry: REGISTRY, lists: LISTS }));
  const { json: doc, paths } = characterDocument(r, { name: 'X' });
  assert.deepEqual(validate(schema.$defs.pf2e_character_section, doc.character, schema), []);
  const blocks = Object.fromEntries((doc.stat_block.offense.offensive_actions ?? []).filter((x) => x.spells).map((x) => [x.name, x.spells.spell_list.map((l) => [l.level, l.spells.map((s) => [s.name, s.count_text ?? s.count])])]));
  return { r, doc, paths, blocks, open: r.open, said: r.marks.map((m) => [m.code, m.kind, m.text ?? m.reason]), casts: doc.character.spellcasting?.[0] };
};
const CLASSES = ['cleric', 'druid', 'witch', 'wizard'];
const prepare = (cls) => `${CLASS}/${cls}-spellcasting`;

test('Table 5-1, at every level, for each class', () => {
  const rows = P.flexible.archetype.sections.find((s) => /^Table/.test(s.name)).text.split('\n').filter((l) => /^\| \d/.test(l)).map((l) => l.split('|').slice(1, -1).map((c) => c.trim()));
  assert.equal(rows.length, 20);
  for (const cls of CLASSES) for (const [level, cantrips, ...rest] of rows) {
    const { casts, said, open } = make(cls, Number(level));
    const collection = Number(rest.pop());
    const slots = Object.fromEntries(rest.slice(0, 9).flatMap((c, i) => (c === '—' ? [] : [[i + 1, Number(c)]])));
    const tenth = rest[9] === '—' ? {} : { 10: 1 };
    assert.deepEqual([casts.cantrips, casts.slots, casts.collection, said], [Number(cantrips), { ...slots, ...tenth }, collection, []], `${cls} ${level}`);
    // The day is a collection, and the slots print leaves as they were.
    const day = open.filter((s) => s.startsWith(prepare(cls)) && /collection|prepare/.test(s)).map((s) => s.split('/').at(-1)).sort();
    assert.deepEqual(day, ['collection', 'collection-1', 'prepare-cantrips', ...(tenth[10] ? ['prepare-10'] : [])].sort(), `${cls} ${level}`);
  }
});

test('the record and the sheet say it is legacy', () => {
  for (const cls of CLASSES) {
    const { doc } = make(cls, 2);
    assert.equal(doc.character.class_archetype.legacy, true);
    assert.deepEqual(doc.character.class_archetype.replaced, ['Spells prepared in each slot']);
    assert.deepEqual(doc.character.feats.filter((f) => f.kind === 'class').map((f) => [f.feat.name, f.legacy, f.slot]), [['Flexible Spellcaster Dedication', true, `${CLASS}/${cls}-feat-2`]]);
  }
  assert.ok([P.flexible, P.dedication].every((p) => mergeOverlay(p, overlayFor(refOf(p))).legacy === true && p.edition === 'legacy' && p.alternate_link === undefined));
});

test('a wizard\'s collection: spells from the book, each at every rank it can be cast, with the rank\'s slots', () => {
  const book = ['one', 'two', 'three', 'ten'].map((s, i) => choice(10 + i, `${prepare('wizard')}/learned`, S[s]));
  const day = (level, ...picks) => make('wizard', level, [...book, ...picks.map(([slot, s], i) => choice(20 + i, `${prepare('wizard')}/${slot}`, { value: spellId(S[s].name) }))]);
  const a = day(3, ['collection-1', 'one'], ['collection', 'three'], ['collection', 'two']);
  assert.deepEqual([a.said, a.open.filter((s) => /collection/.test(s)).length, a.casts.collection], [[], 1, 4]);
  assert.deepEqual(a.blocks, { 'Arcane Spell Collection': [[2, [['one', 1], ['three', 1], ['two', '2 slots']]], [1, [['one', 1], ['two', '2 slots']]]] });
  // One 1st-rank spell at least, none above what you can cast, and no more than the number.
  const why = (...p) => day(...p).said;
  assert.deepEqual([why(3, ['collection-1', 'three']), why(1, ['collection', 'three'])], [[['off_list', 'rule', 'level 2 is outside {"max":1}']], [['off_list', 'rule', 'level 2 is outside {"max":1}']]]);
  assert.deepEqual(why(1, ['collection', 'one'], ['collection', 'two']).map(([c]) => c), ['over_count']);
  assert.deepEqual([why(19, ['collection', 'ten']), why(19, ['prepare-10', 'ten'])], [[['off_list', 'rule', 'level 10 is outside {"max":9}']], []]);
  assert.deepEqual(day(19, ['collection', 'three'], ['prepare-10', 'ten']).blocks['Arcane Prepared Spells'], [[10, [['ten', 1]]]]);
  // A spell twice in the collection would be one fewer.
  for (const p of [[['collection-1', 'one'], ['collection', 'one']], [['collection', 'two'], ['collection', 'two']]]) assert.deepEqual(why(3, ...p).map(([c, k]) => [c, k]), [['not_distinct', 'rule']]);
  assert.deepEqual(a.paths['/character/spellcasting/0/collection'], { node: 'spellcasting.wizard.collection' });
  // A spell still prepared in a slot is marked, since the collection takes its place.
  assert.deepEqual(why(1, ['prepare-1', 'one']), [['off_list', 'rule', 'Flexible Spellcaster replaces Spells prepared in each slot']]);
});

test('a druid\'s and a cleric\'s collection come from the whole list; a school\'s slots are apart, and Spell Blending\'s trades count', () => {
  for (const [cls, name] of [['druid', 'Primal'], ['cleric', 'Divine']]) {
    const { said, blocks } = make(cls, 1, [choice(20, `${prepare(cls)}/collection-1`, S.one), choice(21, `${prepare(cls)}/collection`, S.two)]);
    const twice = make(cls, 1, [choice(20, `${prepare(cls)}/collection-1`, S.one), choice(21, `${prepare(cls)}/collection`, S.one)]).said;
    assert.deepEqual(twice.map(([c, k]) => [c, k]), [['not_distinct', 'rule']]);
    assert.deepEqual([said, blocks], [[], { [`${name} Spell Collection`]: [[1, [['one', 1], ['two', '2 slots']]]] }]);
  }
  const school = make('wizard', 5, [choice(20, `${CLASS}/arcane-school/school`, P.battle)]);
  assert.deepEqual([school.casts.collection, school.open.filter((s) => /prepare-curriculum-\d$/.test(s)).length], [6, 3]);
  const blend = make('wizard', 5, [choice(20, `${CLASS}/arcane-thesis/thesis`, P.blending), choice(21, `${id(20)}/blend-3`, { value: 'rank_1' })]);
  assert.deepEqual([blend.said, blend.casts.slots, blend.casts.collection], [[], { 2: 2, 3: 3 }, 5]);
});

test('the feats print disallows are marked, in both editions, and no other', () => {
  assert.equal(Object.keys(FEATS).length, 9);
  for (const [name, both] of Object.entries(FEATS)) for (const feat of both) {
    assert.ok(both.some((o) => o !== feat && o.aonid === feat.alternate_link.aonid && o.name === feat.name), name);
    const cls = feat.feat.traits.map((t) => t.name.toLowerCase()).find((t) => CLASSES.includes(t));
    const slot = `${CLASS}/${cls}-feat-20`;
    const off = ({ said }) => said.filter(([c]) => c === 'off_list');
    assert.deepEqual(off(make(cls, 20, [choice(20, slot, feat)])), [['off_list', 'rule', 'not available with your class archetype']], `${name} ${feat.edition}`);
    assert.deepEqual(off(make(cls, 20, [choice(20, slot, feat)], false)), [], name);
  }
  const printed = P.flexible.archetype.sections.find((s) => s.name === 'Disallowed Feats').text;
  assert.ok(Object.values(FEATS).every(([o]) => printed.includes(o.name)));
});

test('crossed out, the class is as before; and the dedication alone gives its cantrips back', () => {
  const see = ({ doc, open, said }) => [doc.character.feats, doc.character.spellcasting, open, said.filter(([c]) => c !== 'crossed_out')];
  for (const cls of CLASSES) assert.deepEqual(see(make(cls, 19, [cross(ARCH)])), see(make(cls, 19, [], false)), cls);
  // The class crossed out takes the archetype with it.
  const has = (more) => JSON.stringify(make('wizard', 5, more).doc.stat_block).includes('Flexible Spell Preparation');
  assert.deepEqual([has([]), has([cross(CLASS)])], [true, false]);
  assert.equal(make('wizard', 5, [cross(`${ARCH}/dedication`)]).casts.cantrips, 3);
});
