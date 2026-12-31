// The Bard: its features, muses, repertoire, signature spells and compositions (Player Core pp. 94-98, fc82.42 PR 5), on the
// real root from copies of the published records. Made-up spells fill a repertoire.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Registry, build } from '../src/index.js';
import { MODULES } from '../pf2e/modules.js';
import { mergeOverlay, overlayFor, ownRecord, printedRules, spellId } from '../pf2e/records.js';
import { characterDocument, play } from '../pf2e/character.js';
import { validate } from './helpers/json-schema.js';
import { COMMON_LANGUAGES, SKILL_ATTRIBUTES } from '../pf2e/rules.js';

const read = (p) => JSON.parse(readFileSync(new URL(`./fixtures/character/published/${p}.json`, import.meta.url), 'utf8'));
const schema = JSON.parse(readFileSync(new URL('../schemas/lab-record-0.1.schema.json', import.meta.url), 'utf8'));
const BARD = read('classes/player_core/bard');
const FIST = read('weapons/player_core/fist');
const MUSES = { ...Object.fromEntries(['enigma', 'maestro', 'polymath', 'warrior'].map((n) => [n, read(`subclasses/player_core/${n}`)])), zoophonia: read('subclasses/howl_of_the_wild/zoophonia') };
const LEGACY = read('subclasses/core_rulebook/enigma');
const [FEAR, SOOTHE, COUNTER, ANTHEM, FIREBALL, SHIELD, VEIL] = ['fear', 'soothe', 'counter_performance', 'courageous_anthem', 'fireball', 'shield', 'veil_of_privacy'].map((n) => read(`spells/player_core/${n}`));
const EXPANSION = read('feats/player_core/cantrip_expansion');
let aonid = 90000;
const made = (name, rank, type = 'spell') => ({ name, type: 'spell', 'entry-id': `00000000-0000-4000-8000-${String(aonid).padStart(12, '0')}`, 'game-id': '0'.repeat(32), aonid: aonid++, sources: [{ name: 'Player Core', page: 1 }],
  spell: { name, rank, spell_type: type, traits: type === 'cantrip' ? [{ name: 'Cantrip' }] : [], spell_access: [{ access_type: 'tradition', name: 'occult' }] } });
const CANTRIPS = Array.from({ length: 8 }, (_, i) => made(`Cantrip ${i}`, 1, 'cantrip'));
const SPELLS = Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((r) => [r, Array.from({ length: 4 }, (_, i) => made(`Rank ${r} Spell ${i}`, r))]));
const published = new Map([BARD, FIST, ...Object.values(MUSES), LEGACY, FEAR, SOOTHE, COUNTER, ANTHEM, FIREBALL, SHIELD, VEIL, EXPANSION, ...CANTRIPS, ...Object.values(SPELLS).flat()].map((p) => [p['entry-id'], p]));

const REGISTRY = new Registry();
for (const [hash, fn] of Object.entries(MODULES)) REGISTRY.addModule(hash, fn);
const LISTS = { skills: Object.keys(SKILL_ATTRIBUTES), languages: COMMON_LANGUAGES };
const ROOT = overlayFor({ id: 'pf2e:rules:character' });
const refOf = (p) => ({ name: p.name, entry_id: p['entry-id'], game_id: p['game-id'], version: '1.0', book: p.sources[0].name, page: p.sources[0].page });
// A muse's feat isn't a fixture: its name and level are enough.
let odd; // a record of any shape, for the last test
const recordFor = (ref) => (ref.id === ROOT.id ? ROOT : ref.name === 'Odd' ? odd : published.has(ref.entry_id) ? mergeOverlay(published.get(ref.entry_id), overlayFor(ref)) : ref.entry_id
  ? mergeOverlay({ name: ref.name, type: 'feat', 'entry-id': ref.entry_id, feat: { level: 1, text: '', traits: [{ name: 'Bard' }] } }, overlayFor(ref)) : ownRecord(ref));
const id = (n) => `01JG4ZH000000000000000${String(n).padStart(4, '0')}`;
const at = (feature) => `${id(2)}/${feature}`;
const [REP, SIG, MUSE] = [at('spell-repertoire'), at('signature-spells'), id(3)];
const OPUS = at('magnum-opus');

function bard({ level = 1, muse = MUSES.warrior, more = [], steps = [] } = {}) {
  const picks = [['root/level', { number: level }], ['root/class', BARD], [`${at('muse')}/muse`, muse], ...more];
  const r = build(ROOT, [...picks.map(([slot, p], i) => ({ kind: 'choice', id: id(i + 1), v: 1, params: { slot, pick: p.sources ? refOf(p) : p } })), ...steps], recordFor, { registry: REGISTRY, lists: LISTS });
  return Object.assign(r, { n: (x) => r.graph.resolve(x), doc: () => characterDocument(r, { name: 'X' }) });
}
const marks = (r) => r.marks.map((m) => [m.code, m.kind, m.reason].filter((x) => x !== undefined).join(' '));
const learned = (r) => r.held['spellcasting.bard.learned'].map((e) => e.id).sort();
const rows = (r) => r.doc().json.character.spellcasting[0].learned;
const block = (r, name = 'Occult Spontaneous Spells') => r.doc().json.stat_block.offense.offensive_actions.find((a) => a.name === name)?.spells;
const sign = (rank, p, at = rank) => [`${SIG}/signature-${rank}`, { value: `${spellId(p.name)}_${at}` }];
const slotFor = (l) => (l === 19 ? `${OPUS}/repertoire-level-19` : `${REP}/repertoire-level-${l}`);

test('every named feature is granted at its printed level, and print leaves no line unread', () => {
  const rules = printedRules(BARD);
  const { grants, encodes } = overlayFor({ entry_id: BARD['entry-id'] });
  assert.deepEqual(grants.map((g) => [g.feature, g.level]).sort(), rules.features.map((f) => [f.name.toLowerCase(), f.level]).sort());
  for (const g of grants) assert.ok(BARD.class.features.some((f) => f.name === ownRecord(g.ref).feature && f.level === g.level), g.id);
  assert.deepEqual(rules.not_encoded, encodes);
  for (const level of [1, 20]) assert.deepEqual([bard({ level }).marks, bard({ level }).doc().skipped], [[], undefined]);
});

test('ranks at each level that raises one, and the spell attack and DC with them', () => {
  const NODES = ['perception', 'saves.fortitude', 'saves.reflex', 'saves.will', 'weapons.simple', 'weapons.martial', 'weapons.unarmed', 'weapons.advanced', 'armor.light', 'armor.unarmored', 'armor.medium', 'spellcasting.bard'];
  assert.deepEqual(Object.fromEntries([1, 3, 7, 9, 11, 13, 15, 17, 19].map((level) => { const r = bard({ level }); return [level, NODES.map((x) => r.n(`rank.${x}`)).join('')]; })),
    { 1: '211211101101', 3: '212211101101', 7: '212211101102', 9: '222311101102', 11: '322322201102', 13: '322322202202', 15: '322322202203', 17: '322422202203', 19: '322422202204' });
  const r = bard();
  assert.deepEqual([r.n('spellcasting.bard.attack'), r.n('spellcasting.bard.dc')], [r.n('attributes.cha') + 3, r.n('attributes.cha') + 13]);
  // The critical specialization switch, on a weapon or unarmed attack that isn't advanced.
  const spec = (x) => { const node = Object.keys(x.graph.resolveAll()).find((n) => n.endsWith('.critical_specialization')); return x.graph.view([{ situation: 'while one of your compositions is active' }]).resolve(node) - x.graph.resolve(node); };
  assert.deepEqual([spec(bard({ level: 10 })), spec(bard({ level: 11 }))], [0, 1]);
});

// A whole repertoire at a level, and a signature spell of each rank.
function full(level) {
  const next = Object.fromEntries(Object.entries(SPELLS).map(([r, l]) => [r, [...l]]));
  const more = CANTRIPS.slice(0, 5).map((s) => [`${REP}/repertoire-cantrips`, s]);
  for (let l = 1; l <= Math.min(19, level); l++) for (let i = 0; i < (l % 2 ? 2 : 1); i++) more.push([slotFor(l), next[Math.ceil(l / 2)].shift()]);
  if (level >= 3) for (let r = 1; r <= Math.min(10, Math.ceil(level / 2)); r++) more.push(sign(r, SPELLS[r][0]));
  return more;
}

test('a full repertoire at every level: no marks, nothing open, and as many spells of each rank as the printed table has slots', () => {
  for (let level = 1; level <= 20; level++) {
    const r = bard({ level, more: full(level) });
    assert.deepEqual([marks(r), r.open.filter((x) => x.startsWith(REP) || x.startsWith(SIG) || x.startsWith(OPUS))], [[], []], `level ${level}`);
    const { slots, cantrips } = BARD.class.spell_slots.rows.find((x) => x.level === level);
    const have = rows(r).filter((s) => s.name !== 'Fear');
    assert.equal(have.filter((s) => s.cantrip).length, Number(cantrips));
    // Magnum Opus: two spells for its one slot.
    for (let k = 1; k <= 10; k++) assert.equal(have.filter((s) => !s.cantrip && s.rank === k).length, k === 10 && level >= 19 ? 2 : parseInt(slots[k], 10) || 0, `level ${level}, rank ${k}`);
    assert.deepEqual(validate(schema.$defs.pf2e_character_section, r.doc().json.character, schema), [], `level ${level}`);
  }
});

test('repertoire picks: a slot given elsewhere opens none, Cantrip Expansion opens two, and an uncommon spell asks', () => {
  const slot = bard({ steps: [{ kind: 'give', id: id(40), v: 1, params: { record: { json: { name: 'Mine', effects: [{ target: 'spellcasting.bard.slots.1', value: 1 }] } } } }], more: [[slotFor(1), SPELLS[1][0]], [slotFor(1), SPELLS[1][1]]] });
  assert.deepEqual([slot.n('spellcasting.bard.slots.1'), slot.open.includes(slotFor(1))], [3, false]);
  const seven = CANTRIPS.slice(0, 7).map((s) => [`${REP}/repertoire-cantrips`, s]);
  assert.deepEqual(marks(bard({ level: 2, more: seven })), ['over_count rule', 'over_count rule']);
  assert.deepEqual(marks(bard({ level: 2, more: [...seven, [`${id(2)}/bard-feat-2`, EXPANSION]] })), []);
  const one = (l, s) => marks(bard({ level: 5, more: [[slotFor(l), s]] }));
  assert.deepEqual([one(5, VEIL), one(5, FIREBALL), one(3, VEIL), one(1, SHIELD)].map((m) => m[0].slice(0, 22)), ['off_list ask needs acc', 'off_list rule lacks tr', 'off_list rule level 3 ', 'off_list rule has trai']);
  assert.ok(marks(bard({ more: [[`${REP}/repertoire-cantrips`, ANTHEM]] })).length, 'a composition cantrip isn\'t one of the five');
});

test('a spell at two ranks is two entries; twice at one rank is repeated', () => {
  const r = bard({ level: 5, muse: MUSES.enigma, more: [[slotFor(1), FEAR], [slotFor(5), FEAR], [slotFor(5), FEAR]] });
  assert.deepEqual([learned(r), r.marks.map((m) => [m.code, m.app, m.first])], [['spell_fear_1', 'spell_fear_3', 'spell_sure_strike_1'], [['repeated', id(6), id(5)]]]);
  assert.deepEqual(rows(r).filter((s) => s.name === 'Fear').map((s) => [s.rank, s.own_rank, s.ref.entry_id]), [[1, undefined, FEAR['entry-id']], [3, 1, FEAR['entry-id']]]);
});

test('muses: each gives print\'s feat and spell; a legacy one says it isn\'t read', () => {
  for (const [k, m] of Object.entries(MUSES)) {
    const r = bard({ muse: m });
    const part = (n) => m.subclass.sections.find((x) => x.name === n);
    const [spell, link] = [part('Muse Spell').text.replaceAll('*', ''), part('Muse Spell').links[0].aonid];
    assert.deepEqual(r.held['spellcasting.bard.learned'].map((e) => [e.id, e.name.toLowerCase(), e.aonid]), [[`${spellId(spell)}_1`, spell, link]], k);
    // Its row has something to open.
    assert.deepEqual(rows(r).map((s) => [s.rank, s.aonid, s.ref]), [[1, link, undefined]], k);
    assert.deepEqual(r.doc().json.character.feats.map((f) => [f.kind, f.feat.name]), [['class', part('Muse Feat').text]], k);
    assert.deepEqual(r.marks, [], k);
  }
  const legacy = bard({ muse: LEGACY });
  assert.ok(legacy.not_encoded.some((x) => x.rules.includes("Enigma: its rules aren't read yet")));
  assert.deepEqual(learned(legacy), []);
});

test('the muse\'s spell: picked too is repeated, at another rank isn\'t; swapped out, it can be picked', () => {
  const pick = (more, level = 5) => { const r = bard({ level, more }); return [marks(r), learned(r)]; };
  assert.deepEqual(pick([[slotFor(1), FEAR]]), [['repeated rule'], ['spell_fear_1']]);
  assert.deepEqual(pick([[slotFor(5), FEAR]]), [[], ['spell_fear_1', 'spell_fear_3']]);
  assert.deepEqual(pick([[`${MUSE}/swap-spell`, SOOTHE]]), [[], ['spell_soothe_1']]);
  assert.deepEqual(pick([[`${MUSE}/swap-spell`, SOOTHE], [slotFor(1), FEAR]]), [[], ['spell_fear_1', 'spell_soothe_1']]);
  assert.deepEqual(pick([[slotFor(1), FEAR], [`${MUSE}/swap-spell`, SOOTHE]]), [[], ['spell_fear_1', 'spell_soothe_1']], 'whichever came first');
  // Never open, not there at 1st level, and only for a spell of its rank.
  assert.ok(!bard({ level: 5 }).open.some((x) => x.includes('swap-spell')));
  assert.equal(bard({ more: [[`${MUSE}/swap-spell`, SOOTHE]] }).steps.at(-1).status, 'waiting');
  assert.deepEqual(pick([[`${MUSE}/swap-spell`, SPELLS[2][0]]])[0], ['off_list rule level 2 is outside {"min":1,"max":1}']);
  // A swap crossed out leaves the muse's own.
  const crossed = bard({ level: 5, more: [[`${MUSE}/swap-spell`, SOOTHE]], steps: [{ kind: 'cross', id: id(30), v: 1, params: { on: { app: id(4) } } }] });
  assert.deepEqual(learned(crossed), ['spell_fear_1']);
});

test('signature spells: one a rank from 3rd level, of a spell learned at that rank, shown on its row', () => {
  const more = [[slotFor(1), SPELLS[1][0]], [slotFor(3), FEAR], [`${REP}/repertoire-cantrips`, CANTRIPS[0]]];
  const r = (...signs) => bard({ level: 3, more: [...more, ...signs] });
  assert.deepEqual(bard({ level: 5 }).open.filter((x) => x.startsWith(SIG)).map((x) => x.slice(SIG.length + 1)), ['signature-1', 'signature-2', 'signature-3']);
  assert.ok(!bard({ level: 2 }).open.some((x) => x.startsWith(SIG)));
  const good = r(sign(1, SPELLS[1][0]), sign(2, FEAR));
  assert.deepEqual(marks(good), []);
  assert.deepEqual(rows(good).filter((s) => s.signature).map((s) => [s.name, s.rank, s.own_rank]), [['Rank 1 Spell 0', 1, undefined], ['Fear', 2, 1]]);
  assert.deepEqual(marks(r(sign(1, FEAR))), [], 'the muse\'s spell');
  assert.deepEqual(marks(r(sign(1, FEAR, 2))), ['off_list rule level 2 is outside {"min":1,"max":1}']);
  assert.deepEqual(marks(r([`${SIG}/signature-1`, { value: 'spell_cantrip_0' }])), ['off_list rule has traits cantrip']);
  // Its spell swapped for another: off the list, so it's chosen again.
  assert.deepEqual(marks(r(sign(1, SPELLS[1][1]))), ['off_list rule not on list spellcasting.bard.learned']);
});

test('the document: compositions, the repertoire with each rank\'s slots on its last spell, and a rank with no spells yet', () => {
  const r = bard({ level: 5, more: [[slotFor(1), SPELLS[1][0]], [slotFor(5), FEAR], [`${REP}/repertoire-cantrips`, CANTRIPS[0]]] });
  const s = block(r);
  const own = r.doc().json.character.spellcasting[0];
  assert.deepEqual([s.spell_type, s.spell_tradition, s.spell_attack, s.saving_throw.text, own.type], ['Spontaneous Spells', 'Occult', own.attack, `DC ${own.dc}`, 'spontaneous']);
  // No 2nd-rank spell yet: its slots are in character.spellcasting.
  assert.deepEqual(s.spell_list.map((l) => [l.level_text, l.spells.map((x) => [x.name, x.count, x.count_text])]),
    [['3rd', [['fear', undefined, '2 slots']]], ['1st', [['fear', 1, undefined], ['rank 1 spell 0', undefined, '3 slots']]], ['(3rd)', [['cantrip 0', 1, undefined]]]]);
  assert.deepEqual(own.slots, { 1: 3, 2: 3, 3: 2 });
  assert.equal(block(bard({ level: 20, more: full(20) })).spell_list[0].spells.at(-1).count_text, '1 slot');
  const focus = block(r, 'Bard Composition Spells');
  assert.deepEqual([focus.focus_points, focus.spell_list.map((l) => l.spells.map((x) => [x.name, x.links[0].aonid]))], [1, [[['counter performance', COUNTER.aonid]], [['courageous anthem', ANTHEM.aonid]]]]);
  // A legacy muse and no picks: no spell learned, and nothing throws.
  assert.equal(block(bard({ level: 5, muse: LEGACY })), undefined);
  assert.ok(play(r, { conditions: [{ name: 'stupefied', value: 2 }] }));
});

test('odd shapes never throw or break the document: an adds, a rank, an unless, and a homemade spell under 1st rank', () => {
  // A record's own load, since a person's own record may not have adds or unless.
  const list = 'spellcasting.bard.learned';
  const ODD = { ...refOf(FEAR), name: 'Odd' };
  for (const adds of [null, 7, [], {}, { list: null, rank: 1 }, { list, rank: 'x' }, { list, rank: null }, { list, rank: -1 }, { list: 'nowhere', rank: 1 }, { list, rank: 1 }]) for (const unless of [null, {}, 'mine']) {
    odd = { id: 'odd', name: 'Odd', type: 'feat', effects: [{ target: list, op: 'add', unless, entry: { id: 'spell_odd', name: 'X', level: 1 } }], choices: [{ id: 'mine', level: 1, adds, from: { type: 'spell' } }] };
    const r = bard({ steps: [{ kind: 'give', id: id(40), v: 1, params: { record: ODD } }, { kind: 'choice', id: id(41), v: 1, params: { slot: `${id(40)}/mine`, pick: refOf(FEAR) } }] });
    const why = JSON.stringify({ adds, unless });
    assert.deepEqual(r.steps.slice(-2).map((s) => s.status), ['applied', 'applied'], why);
    assert.equal(learned(r).includes('spell_odd'), unless !== 'mine', why);
    assert.deepEqual(validate(schema.$defs.pf2e_character_section, r.doc().json.character, schema), [], why);
  }
  odd = { id: 'odd', name: 'Odd', type: 'spell', level: -3, traits: ['occult'] };
  const r = bard({ more: [[slotFor(1), ODD]] });
  assert.deepEqual([rows(r).find((s) => s.name === 'Odd').own_rank, validate(schema.$defs.pf2e_character_section, r.doc().json.character, schema)], [undefined, []]);
});
