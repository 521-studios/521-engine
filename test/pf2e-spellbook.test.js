// The Wizard's spellbook, curriculum and prepared spells (Player Core pp. 192-198, fc82.42 PR 3), on the real root. Published
// spells where a rule reads one; a full book is made-up spells of the same shape, since print's would be 64 files.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Registry, build } from '../src/index.js';
import { MODULES } from '../pf2e/modules.js';
import { mergeOverlay, overlayFor, ownRecord, spellId } from '../pf2e/records.js';
import { characterDocument } from '../pf2e/character.js';
import { validate } from './helpers/json-schema.js';
import { COMMON_LANGUAGES, SKILL_ATTRIBUTES } from '../pf2e/rules.js';

const read = (p) => JSON.parse(readFileSync(new URL(`./fixtures/character/published/${p}.json`, import.meta.url), 'utf8'));
const [WIZARD, FIST, BLENDING, BATTLE, UNIFIED, ROOTED] = ['classes/player_core/wizard', 'weapons/player_core/fist', 'subclasses/player_core/spell_blending', 'subclasses/player_core/school_of_battle_magic', 'subclasses/player_core/school_of_unified_magical_theory',
  'subclasses/rival_academies/school_of_rooted_wisdom'].map(read);
const [DETECT, SHIELD, FIREBALL, BARRAGE, MIST, ARMOR, HEAL, VEIL] = ['detect_magic', 'shield', 'fireball', 'force_barrage', 'mist', 'mystic_armor', 'heal', 'veil_of_privacy'].map((n) => read(`spells/player_core/${n}`));
const OLD_FIREBALL = read('spells/core_rulebook/fireball');
const TOADS = read('spells/npc_core/500_toads');
// A made-up spell in print's shape.
let aonid = 90000;
const made = (name, rank, { type = 'spell', traits = [], traditions = ['arcane'] } = {}) => ({ name, type: 'spell', 'entry-id': `spell:${name}`, 'game-id': '0'.repeat(32), aonid: aonid++, sources: [{ name: 'Player Core', page: 1 }],
  spell: { name, rank, spell_type: type, traits: [...(type === 'cantrip' ? ['Cantrip'] : []), ...traits].map((t) => ({ name: t })), spell_access: traditions.map((t) => ({ access_type: 'tradition', name: t })) } });
const linked = BATTLE.subclass.sections.find((x) => x.name === 'Curriculum');
const taught = (label) => [...new RegExp(`^${label}: (.*)$`, 'm').exec(linked.text)[1].matchAll(/\*([^*]+)\*/g)].map((m) => m[1]);
const CANTRIPS = Array.from({ length: 12 }, (_, i) => made(`Cantrip ${i}`, 1, { type: 'cantrip' }));
const SPELLS = Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((r) => [r, Array.from({ length: 8 }, (_, i) => made(`Rank ${r} Spell ${i}`, r))]));
const TAUGHT = { 0: taught('cantrips').map((n) => made(n, 1, { type: 'cantrip' })), ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9].map((r) => [r, taught(`${r}(?:st|nd|rd|th)`).map((n) => made(n, r))])) };
const FOCUS = Object.fromEntries(['learned', 'book-1', 'book-level-5'].map((k) => [k, made(`Focus ${k}`, 1, { type: 'focus', traits: ['Arcane'], traditions: [] })]));
const published = new Map([...Object.values(FOCUS), WIZARD, FIST, BLENDING, BATTLE, UNIFIED, ROOTED, DETECT, SHIELD, FIREBALL, BARRAGE, MIST, ARMOR, HEAL, VEIL, OLD_FIREBALL, TOADS, ...CANTRIPS, ...Object.values(SPELLS).flat(), ...Object.values(TAUGHT).flat()].map((p) => [p['entry-id'], p]));

const REGISTRY = new Registry();
for (const [hash, fn] of Object.entries(MODULES)) REGISTRY.addModule(hash, fn);
const LISTS = { skills: Object.keys(SKILL_ATTRIBUTES), languages: COMMON_LANGUAGES };
const ROOT = overlayFor({ id: 'pf2e:rules:character' });
const refOf = (p) => ({ name: p.name, entry_id: p['entry-id'], game_id: p['game-id'], version: '1.0', book: p.sources[0].name, page: p.sources[0].page });
const mine = new Map(); // a person's own records, by lab id
const recordFor = (ref) => (ref.id === ROOT.id ? ROOT : ref.lab ? mine.get(ref.lab) : published.has(ref.entry_id) ? mergeOverlay(published.get(ref.entry_id), overlayFor(ref)) : ownRecord(ref));
const id = (n) => `01JG4ZH000000000000000${String(n).padStart(4, '0')}`;
const [BOOK, SCHOOL] = [`${id(2)}/wizard-spellcasting`, id(3)];

// more: [slot, a spell or { value }] each, in step order.
function wizard({ level = 1, school = BATTLE, more = [], steps = [], load = recordFor } = {}) {
  const picks = [['root/level', { number: level }], ['root/class', WIZARD], [`${id(2)}/arcane-school/school`, school], ...more];
  const r = build(ROOT, [...picks.map(([slot, p], i) => ({ kind: 'choice', id: id(i + 1), v: 1, params: { slot, pick: p.sources ? refOf(p) : p } })), ...steps], load, { registry: REGISTRY, lists: LISTS });
  return Object.assign(r, { doc: () => characterDocument(r, { name: 'X' }) });
}
const marks = (r) => r.marks.map((m) => [m.code, m.kind, m.reason].filter((x) => x !== undefined).join(' '));
const learned = (r) => r.held['spellcasting.wizard.learned'];
const block = (r) => r.doc().json.stat_block.offense.offensive_actions.find((a) => a.name === 'Arcane Prepared Spells')?.spells;
const prep = (slot, p) => [slot, { value: spellId(p.name) }];

// The whole book and a day's spells at a level, as print gives them.
function full(level) {
  const top = Math.ceil(level / 2);
  const next = Object.fromEntries(Object.entries(SPELLS).map(([r, l]) => [r, [...l]]));
  const take = (max) => { for (let r = max; r > 0; r--) if (next[r].length) return next[r].shift(); };
  const more = [...CANTRIPS.slice(0, 10).map((s) => [`${BOOK}/book-cantrips`, s]), ...[1, 2, 3, 4, 5].map(() => [`${BOOK}/book-1`, take(1)]), [`${SCHOOL}/curriculum-cantrip`, TAUGHT[0][0]],
    ...TAUGHT[1].slice(0, 2).map((s) => [`${SCHOOL}/curriculum-1`, s])];
  for (let l = 2; l <= level; l++) more.push(...[1, 2].map(() => [`${BOOK}/book-level-${l}`, take(Math.ceil(l / 2))]));
  for (let r = 2; r <= Math.min(9, top); r++) more.push([`${SCHOOL}/curriculum-${r}`, TAUGHT[r][0]]);
  const books = more.length;
  const slots = WIZARD.class.spell_slots.rows.find((x) => x.level === level).slots;
  for (let i = 0; i < 5; i++) more.push(prep(`${BOOK}/prepare-cantrips`, CANTRIPS[i]));
  more.push(prep(`${SCHOOL}/prepare-curriculum-cantrip`, TAUGHT[0][0]));
  for (let r = 1; r <= top; r++) {
    for (let i = 0; i < (parseInt(slots[r], 10) || 0); i++) more.push(prep(`${BOOK}/prepare-${r}`, i < 2 ? SPELLS[1][0] : SPELLS[1][1]));
    if (r < 10) more.push(prep(`${SCHOOL}/prepare-curriculum-${r}`, TAUGHT[r][0]));
  }
  return { more, books };
}

test('a full book and a full day at every level: no marks, nothing left open, and the counts print gives', () => {
  for (let level = 1; level <= 20; level++) {
    const { more, books } = full(level);
    const r = wizard({ level, more });
    assert.deepEqual([marks(r), r.open.filter((x) => x.startsWith(BOOK) || x.startsWith(SCHOOL))], [[], []], `level ${level}`);
    // 10 cantrips and five spells, the school's three, two a level and one more of each new rank up to 9th.
    assert.equal(books, 18 + 2 * (level - 1) + Math.min(9, Math.ceil(level / 2)) - 1, `level ${level}`);
    assert.equal(learned(r).length, books, `level ${level}`);
    assert.equal(r.doc().skipped, undefined);
  }
  const r = wizard({ level: 5 });
  assert.deepEqual(r.open.filter((x) => x.startsWith(BOOK) && !x.includes('prepare')).map((x) => x.slice(BOOK.length + 1)), ['book-cantrips', 'book-1', 'book-level-2', 'book-level-3', 'book-level-4', 'book-level-5']);
  assert.ok(r.open.filter((x) => x.includes('prepare')).every((x) => r.daily.includes(x)) && !r.daily.some((x) => !x.includes('prepare')));
});

test('a book spell: its own tradition, rank and kind, and an uncommon one asks the GM', () => {
  const at = (slot, s, level = 5) => marks(wizard({ level, more: [[`${BOOK}/${slot}`, s]] }));
  assert.deepEqual(at('book-level-5', FIREBALL), []);
  assert.deepEqual(at('book-level-4', FIREBALL), ['off_list rule level 3 is outside {"min":1,"max":2}']);
  assert.deepEqual(at('book-1', HEAL), ['off_list rule lacks traits arcane']);
  assert.deepEqual(at('book-1', SHIELD), ['off_list rule has traits cantrip']);
  assert.deepEqual(at('book-cantrips', BARRAGE), ['off_list rule lacks traits cantrip']);
  assert.deepEqual(at('book-level-5', VEIL), ['off_list ask needs access, ask your GM: uncommon']);
  assert.deepEqual(at('book-level-4', VEIL), ['off_list rule level 3 is outside {"min":1,"max":2}'], 'the rank is the book\'s, whatever the GM says of access');
  assert.deepEqual(marks(wizard({ level: 5, more: [[`${SCHOOL}/curriculum-3`, FIREBALL], [`${SCHOOL}/curriculum-2`, VEIL], [`${SCHOOL}/curriculum-cantrip`, DETECT]] })).sort(),
    ["off_list ask not in your school's curriculum, ask your GM", 'off_list rule level 3 is outside {"min":2,"max":2}']);
});

test('Learn a Spell: as many as you like, never open and never over, and no ask for an uncommon one; never a focus spell', () => {
  assert.deepEqual(marks(wizard({ more: [[`${BOOK}/learned`, VEIL]] })), []);
  assert.deepEqual(marks(wizard({ level: 5, more: ['learned', 'book-1', 'book-level-5'].map((slot) => [`${BOOK}/${slot}`, FOCUS[slot]]) })), Array(3).fill('off_list rule has traits focus'));
  const all = Object.values(SPELLS).flat();
  const r = wizard({ level: 1, more: all.map((s) => [`${BOOK}/learned`, s]) });
  assert.deepEqual([marks(r), learned(r).length, r.open.includes(`${BOOK}/learned`)], [[], all.length, false]);
});

test('one spell twice, another printing included, is marked repeated and stays as the first pick has it', () => {
  const r = wizard({ level: 5, more: [[`${BOOK}/book-level-5`, FIREBALL], [`${BOOK}/book-level-5`, OLD_FIREBALL], [`${BOOK}/book-1`, BARRAGE], [`${BOOK}/book-1`, BARRAGE]] });
  assert.deepEqual(marks(r), ['repeated rule', 'repeated rule']);
  assert.deepEqual(r.marks.map((m) => [m.app, m.first]).sort(), [[id(5), id(4)], [id(7), id(6)]]);
  assert.deepEqual(learned(r).map((e) => [e.id, e.aonid, e.sources.length]).sort(), [['spell_fireball', FIREBALL.aonid, 1], ['spell_force_barrage', BARRAGE.aonid, 1]]);
  // With the first crossed out whole, the second is the one in the book.
  const crossed = wizard({ level: 5, more: [[`${BOOK}/book-level-5`, FIREBALL], [`${BOOK}/book-level-5`, OLD_FIREBALL]], steps: [{ kind: 'cross', id: id(9), v: 1, params: { on: { app: id(4) } } }] });
  assert.deepEqual([learned(crossed).map((e) => e.aonid), crossed.marks.map((m) => m.code)], [[OLD_FIREBALL.aonid], ['crossed_out']]);
});

test('ids: a name that starts with a number is a pick, and a homemade spell has one from its own record', () => {
  assert.equal(spellId('500 Toads'), 'spell_500_toads');
  const toads = wizard({ level: 20, more: [[`${BOOK}/learned`, TOADS], prep(`${BOOK}/prepare-10`, TOADS)] });
  assert.ok(toads.steps.every((s) => s.status === 'applied'));
  assert.equal(block(toads).spell_list[0].spells[0].name, '500 toads');
  for (const [lab, name] of [['mine-1', 'Огонь'], ['mine-2', '火'], ['mine-3', 'Fireball']]) mine.set(lab, { id: `user:${lab}`, name, type: 'spell', level: 1, traits: ['arcane'] });
  const r = wizard({ level: 5, more: [...['mine-1', 'mine-2', 'mine-3'].map((lab) => [`${BOOK}/learned`, { lab, name: mine.get(lab).name }]), [`${BOOK}/learned`, FIREBALL], [`${BOOK}/prepare-1`, { value: 'own_user_3a_mine_2d_1' }]] });
  assert.deepEqual(marks(r), ['homemade rule', 'homemade rule', 'homemade rule']);
  assert.equal(learned(r).length, 4);
  assert.deepEqual(block(r).spell_list.map((l) => l.spells.map((s) => [s.name, s.links])), [[['Огонь', undefined]]]);
});

test('a prepared spell comes from the book, at its rank or higher; the school\'s slot takes only its curriculum', () => {
  const books = [[`${BOOK}/book-level-5`, FIREBALL], [`${BOOK}/book-1`, BARRAGE], [`${BOOK}/book-1`, ARMOR], [`${BOOK}/book-cantrips`, DETECT], [`${BOOK}/book-cantrips`, SHIELD], [`${BOOK}/book-level-3`, SPELLS[2][0]]];
  const at = (slot, s) => marks(wizard({ level: 5, more: [...books, prep(slot, s)] }));
  assert.deepEqual(at(`${BOOK}/prepare-3`, BARRAGE), [], 'heightened');
  assert.deepEqual(at(`${BOOK}/prepare-2`, FIREBALL), ['off_list rule level 3 is outside {"max":2}']);
  assert.deepEqual(at(`${BOOK}/prepare-1`, MIST), ['off_list rule not on list spellcasting.wizard.learned']);
  assert.deepEqual(at(`${BOOK}/prepare-1`, SHIELD), ['off_list rule has traits cantrip']);
  assert.deepEqual(at(`${BOOK}/prepare-cantrips`, BARRAGE), ['off_list rule lacks traits cantrip']);
  // Any curriculum spell of a suitable rank, however it got into the book.
  assert.deepEqual(at(`${SCHOOL}/prepare-curriculum-2`, ARMOR), []);
  assert.deepEqual(at(`${SCHOOL}/prepare-curriculum-cantrip`, SHIELD), []);
  assert.deepEqual(at(`${SCHOOL}/prepare-curriculum-cantrip`, DETECT), ["off_list ask not in your school's curriculum, ask your GM"]);
  assert.deepEqual(at(`${SCHOOL}/prepare-curriculum-2`, SPELLS[2][0]), ["off_list ask not in your school's curriculum, ask your GM"]);
  // A spell a person's own effect puts in the book can be prepared as well.
  const given = wizard({ level: 5, more: [prep(`${BOOK}/prepare-1`, MIST)], steps: [{ kind: 'give', id: id(20), v: 1, params: { record: { json: { name: 'Mine', effects: [{ target: 'spellcasting.wizard.learned', op: 'add', entry: { id: 'spell_mist', name: 'Mist', level: 1, traits: ['arcane'] } }] } } } }] });
  assert.ok(!marks(given).some((m) => m.startsWith('off_list')));
});

test('schools: Unified Magical Theory has no curriculum slots; a Rooted Wisdom branch\'s spells are its curriculum once it\'s chosen', () => {
  assert.deepEqual(wizard({ level: 20, school: UNIFIED }).open.filter((x) => x.startsWith(SCHOOL) && x.includes('curriculum')), []);
  assert.deepEqual(marks(wizard({ school: UNIFIED, more: [[`${SCHOOL}/book-1`, BARRAGE]] })), []);
  assert.deepEqual(marks(wizard({ school: UNIFIED, more: [[`${SCHOOL}/book-1`, SHIELD]] })), ['off_list rule has traits cantrip']);
  // Force Barrage and Mystic Armor are the Cascade Bearers' 1st-rank spells.
  const branch = (value) => marks(wizard({ school: ROOTED, more: [[`${SCHOOL}/curriculum-1`, BARRAGE], [`${SCHOOL}/curriculum-1`, ARMOR], ...(value ? [[`${SCHOOL}/branch`, { value }]] : [])] }));
  assert.deepEqual(branch('cascade_bearers'), []);
  for (const other of [undefined, 'uzunjati']) assert.deepEqual(branch(other), Array(2).fill("off_list ask not in your school's curriculum, ask your GM"));
});

test('the document: the book, and the day\'s spells as a creature\'s prepared block', () => {
  const r = wizard({ level: 5, more: [[`${BOOK}/book-level-5`, FIREBALL], [`${BOOK}/book-1`, BARRAGE], [`${BOOK}/book-cantrips`, SHIELD], [`${BOOK}/book-cantrips`, DETECT],
    prep(`${BOOK}/prepare-cantrips`, SHIELD), prep(`${BOOK}/prepare-3`, FIREBALL), prep(`${BOOK}/prepare-3`, BARRAGE), prep(`${SCHOOL}/prepare-curriculum-3`, FIREBALL), prep(`${BOOK}/prepare-1`, BARRAGE), prep(`${BOOK}/prepare-1`, MIST)] });
  const { json, paths, skipped } = r.doc();
  const [own] = json.character.spellcasting;
  assert.deepEqual(own.learned.map((s) => [s.name, s.rank, s.cantrip, s.ref.entry_id]), [['Detect Magic', 1, true, DETECT['entry-id']], ['Shield', 1, true, SHIELD['entry-id']], ['Force Barrage', 1, undefined, BARRAGE['entry-id']], ['Fireball', 3, undefined, FIREBALL['entry-id']]]);
  assert.equal(paths['/character/spellcasting/0/learned/3'].app, id(4));
  const s = block(r);
  assert.deepEqual([s.spell_type, s.spell_tradition, s.spell_attack, s.saving_throw.text], ['Prepared Spells', 'Arcane', own.attack, `DC ${own.dc}`]);
  assert.deepEqual(s.spell_list.map((l) => [l.level, l.level_text, l.cantrips, l.spells.map((x) => [x.name, x.count, x.count_text, x.links[0].aonid])]), [
    [3, '3rd', undefined, [['fireball', 2, '×2', FIREBALL.aonid], ['force barrage', 1, undefined, BARRAGE.aonid]]],
    [1, '1st', undefined, [['force barrage', 1, undefined, BARRAGE.aonid]]],
    [3, '(3rd)', true, [['shield', 1, undefined, SHIELD.aonid]]]]);
  assert.deepEqual(skipped, [{ list: 'spellcasting.wizard.learned', id: 'spell_mist', why: 'prepared, but not learned' }]);
  assert.equal(json.character.subclasses[0].picks, undefined);
  const schema = JSON.parse(readFileSync(new URL('../schemas/lab-record-0.1.schema.json', import.meta.url), 'utf8'));
  assert.deepEqual(validate(schema.$defs.pf2e_character_section, json.character, schema), []);
});

test('a build never changes a merged record, so a host may keep them: twice from the same frozen ones gives the same', () => {
  const freeze = (o) => { if (o !== null && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o).forEach(freeze); } return o; };
  const kept = new Map();
  const load = (ref) => { const k = ref.entry_id ?? ref.id; if (!kept.has(k)) kept.set(k, freeze(recordFor(ref))); return kept.get(k); };
  const { more } = full(20);
  const [a, b] = [1, 2].map(() => { const r = wizard({ level: 20, more, load }); return JSON.stringify([r.doc(), r.marks, r.held, r.not_encoded]); });
  assert.equal(a, b);
  assert.equal(a, (() => { const r = wizard({ level: 20, more }); return JSON.stringify([r.doc(), r.marks, r.held, r.not_encoded]); })());
});

test('homemade shapes never throw or break the document: a filter of plain strings, an entry with odd fields, ids that differ by a character', () => {
  const give = (json) => ({ kind: 'give', id: id(30), v: 1, params: { record: { json: { name: 'Mine', ...json } } } });
  for (const from of [{ not_traits: 'cantrip' }, { not_traits: null }, { access: 'uncommon' }, { access: null }, { on_list: 5 }]) {
    const r = wizard({ more: [[`${id(30)}/c`, BARRAGE]], steps: [give({ choices: [{ id: 'c', level: 1, from: { type: 'spell', ...from } }] })] });
    assert.ok(r.doc(), JSON.stringify(from));
  }
  const schema = JSON.parse(readFileSync(new URL('../schemas/lab-record-0.1.schema.json', import.meta.url), 'utf8'));
  const valid = (x) => validate(schema.$defs.pf2e_character_section, x, schema);
  for (const [entry, listed] of [[{ traits: 5 }, 1], [{ traits: { a: 1 } }, 1], [{ traits: 'noncantrip' }, 1], [{ ref: { x: 1 } }, 1], [{ level: -1 }, 0], [{ level: 99 }, 0], [{ level: '1' }, 0]]) {
    const r = wizard({ more: [[`${BOOK}/prepare-1`, { value: 'spell_a' }]], steps: [give({ effects: [{ target: 'spellcasting.wizard.learned', op: 'add', entry: { id: 'spell_a', name: 'A', level: 1, ...entry } }] })] });
    const { json, skipped } = r.doc();
    const got = json.character.spellcasting[0].learned ?? [];
    assert.deepEqual([got, got.length + (skipped?.[0]?.list === 'spellcasting.wizard.learned' ? 1 : 0)], [listed ? [{ name: 'A', rank: 1 }] : [], 1], JSON.stringify(entry));
    assert.deepEqual(valid(json.character), []);
  }
  const labs = ['m1', 'M1', 'm-1', 'm_1'];
  for (const lab of labs) mine.set(lab, { id: `user:${lab}`, name: 'Same', type: 'spell', level: 1, traits: ['arcane'] });
  assert.equal(learned(wizard({ more: labs.map((lab) => [`${BOOK}/learned`, { lab, name: 'Same' }]) })).length, 4);
});

test('Spell Blending: two slots of a rank for one up to two ranks higher, one bonus slot a rank, and one slot for two cantrips', () => {
  const THESIS = id(4);
  // level 5: three slots of 1st and 2nd rank, two of 3rd, and the school's one of each.
  const at = (trades, { level = 5, school } = {}) => wizard({ level, ...(school ? { school } : {}), more: [[`${id(2)}/arcane-thesis/thesis`, BLENDING], ...trades.map(([slot, value]) => [`${THESIS}/${slot}`, { value }])] });
  const own = (r) => [1, 2, 3].map((k) => r.graph.resolve(`spellcasting.wizard.slots.${k}`)).join('');
  const extra = (r) => [1, 2, 3].map((k) => r.graph.resolve(`spellcasting.wizard.curriculum_slots.${k}`)).join('');
  const show = (r) => [marks(r), own(r), extra(r), r.graph.resolve('spellcasting.wizard.cantrips')];
  assert.deepEqual(show(at([])), [[], '332', '111', 5]);
  assert.deepEqual(show(at([['blend-3', 'rank_1']])), [[], '133', '111', 5]);
  assert.deepEqual(show(at([['blend-3', 'rank_2'], ['blend-2', 'rank_1_curriculum'], ['blend-cantrips', 'rank_1']])), [[], '123', '011', 7]);
  // Both pairs of a rank's four slots, the school's one of them.
  assert.deepEqual(show(at([['blend-2', 'rank_1'], ['blend-3', 'rank_1_curriculum']])), [[], '043', '011', 5]);
  // Slots you don't have, a second bonus slot of a rank, and a rank not one or two below.
  assert.deepEqual(marks(at([['blend-2', 'rank_1'], ['blend-3', 'rank_1']])), ['off_list rule you don\'t have enough rank 1 slots to trade', 'off_list rule you don\'t have enough rank 1 slots to trade']);
  assert.deepEqual(marks(at([['blend-2', 'rank_1_curriculum'], ['blend-3', 'rank_1_curriculum']])), ['off_list rule you don\'t have an extra rank 1 slot from your school to trade', 'off_list rule you don\'t have an extra rank 1 slot from your school to trade']);
  assert.deepEqual(marks(at([['blend-3', 'rank_1'], ['blend-3', 'rank_2']])), ['over_count rule']);
  assert.deepEqual(marks(at([['blend-cantrips', 'rank_4']])), ['off_list rule you don\'t have enough rank 4 slots to trade']);
  assert.deepEqual(marks(at([['blend-4', 'rank_1']], { level: 7 })), ['off_list rule not in options; it changes nothing']);
  // A rank you can't cast has no slot for it, none makes a 10th-rank slot or trades one, and no trade is ever left open.
  assert.equal(at([['blend-4', 'rank_2']]).steps.at(-1).status, 'waiting');
  assert.deepEqual([at([]).open.some((x) => x.includes('blend')), recordFor(refOf(BLENDING)).choices.some((c) => c.id === 'blend-10' || c.options.some((o) => o.id.startsWith('rank_10')))], [false, false]);
  // The bonus slot is one to fill, and the school's traded one isn't.
  const full = at([['blend-3', 'rank_1_curriculum']]);
  assert.ok(!full.open.includes(`${SCHOOL}/prepare-curriculum-1`) && full.open.includes(`${SCHOOL}/prepare-curriculum-2`));
  assert.equal(full.doc().json.character.spellcasting[0].slots[3], 3);
  // With no curriculum there is no such slot to trade: a rule mark, with nothing missing, waiting or left to prepare.
  const unified = at([['blend-3', 'rank_1_curriculum']], { school: UNIFIED });
  assert.deepEqual([marks(unified), unified.steps.at(-1).status], [['off_list rule you don\'t have an extra rank 1 slot from your school to trade'], 'applied']);
  assert.deepEqual(marks(at([['blend-3', 'rank_1']], { school: UNIFIED })), []);
  // A bonus slot can go into the next trade: print neither allows nor forbids it.
  assert.deepEqual(show(at([['blend-2', 'rank_1'], ['blend-3', 'rank_2'], ['blend-cantrips', 'rank_3']])), [[], '122', '111', 7]);
});
