// The Bard's feats up to 10th level (Player Core pp. 100-105, Howl of the Wild p. 65, fc82.42 PR 6), as pf2e-bard.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Registry, build } from '../src/index.js';
import { MODULES } from '../pf2e/modules.js';
import { mergeOverlay, overlayFor, ownRecord, spellId } from '../pf2e/records.js';
import { characterDocument, play } from '../pf2e/character.js';
import { withPrerequisites } from '../pf2e/prerequisites.js';
import { validate } from './helpers/json-schema.js';
import { COMMON_LANGUAGES, SKILL_ATTRIBUTES } from '../pf2e/rules.js';

const read = (p) => JSON.parse(readFileSync(new URL(`./fixtures/character/published/${p}.json`, import.meta.url), 'utf8'));
const schema = JSON.parse(readFileSync(new URL('../schemas/lab-record-0.1.schema.json', import.meta.url), 'utf8'));
const BARD = read('classes/player_core/bard');
const FIST = read('weapons/player_core/fist');
const MUSES = { ...Object.fromEntries(['enigma', 'maestro', 'polymath', 'warrior'].map((n) => [n, read(`subclasses/player_core/${n}`)])), zoophonia: read('subclasses/howl_of_the_wild/zoophonia') };
const [FEAR, SOOTHE, COUNTER, ANTHEM, FIREBALL, SHIELD, VEIL] = ['fear', 'soothe', 'counter_performance', 'courageous_anthem', 'fireball', 'shield', 'veil_of_privacy'].map((n) => read(`spells/player_core/${n}`));
const PC = 'bardic_lore combat_reading courageous_advance directed_audience emotional_push esoteric_polymath hymn_of_healing in_tune lingering_composition loremasters_etude martial_performance melodious_spell multifarious_muse rallying_anthem ritual_researcher song_of_strength triple_time uplifting_overture versatile_performance versatile_signature well-versed'.split(' ');
const FEATS = Object.fromEntries([...PC.map((n) => [n, read(`feats/player_core/${n}`)]), ...['bestial_snarling', 'zoophonic_communication', 'zoophonic_composition'].map((n) => [n, read(`feats/howl_of_the_wild/${n}`)])]);
let aonid = 90000;
const made = (name, rank, type = 'spell') => ({ name, type: 'spell', 'entry-id': `00000000-0000-4000-8000-${String(aonid).padStart(12, '0')}`, 'game-id': '0'.repeat(32), aonid: aonid++, sources: [{ name: 'Player Core', page: 1 }],
  spell: { name, rank, spell_type: type, traits: type === 'cantrip' ? [{ name: 'Cantrip' }] : [], spell_access: [{ access_type: 'tradition', name: 'occult' }] } });
const CANTRIPS = Array.from({ length: 8 }, (_, i) => made(`Cantrip ${i}`, 1, 'cantrip'));
const SPELLS = Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((r) => [r, Array.from({ length: 4 }, (_, i) => made(`Rank ${r} Spell ${i}`, r))]));
const published = new Map([BARD, FIST, ...Object.values(MUSES), FEAR, SOOTHE, COUNTER, ANTHEM, FIREBALL, SHIELD, VEIL, ...Object.values(FEATS), ...CANTRIPS, ...Object.values(SPELLS).flat()].map((p) => [p['entry-id'], p]));

const REGISTRY = new Registry();
for (const [hash, fn] of Object.entries(MODULES)) REGISTRY.addModule(hash, fn);
const LISTS = { skills: Object.keys(SKILL_ATTRIBUTES), languages: COMMON_LANGUAGES };
const ROOT = overlayFor({ id: 'pf2e:rules:character' });
const refOf = (p) => ({ name: p.name, entry_id: p['entry-id'], game_id: p['game-id'], version: '1.0', book: p.sources[0].name, page: p.sources[0].page });
// A muse's feat isn't a fixture: its name and level are enough.
const recordFor = (ref) => (ref.id === ROOT.id ? ROOT : published.has(ref.entry_id) ? mergeOverlay(published.get(ref.entry_id), overlayFor(ref)) : ref.entry_id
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

const LATER = Object.fromEntries('dirge_of_doom song_of_marching fortissimo_composition house_of_imaginary_walls ode_to_ouroboros symphony_of_the_unfettered_heart assured_knowledge educate_allies eclectic_skill soulsight harmonize'.split(' ').map((n) => [n, read(`feats/player_core/${n}`)]));
for (const f of Object.values(LATER)) published.set(f['entry-id'], f);
const F2 = `${id(2)}/bard-feat-2`;
const F4 = `${id(2)}/bard-feat-4`;
const slotOf = (f) => (f.feat.level > 2 ? F4 : F2);
const lines = (r) => r.not_encoded.flatMap((x) => x.rules);
const blockOf = (r) => r.doc().json.stat_block.offense.offensive_actions.find((a) => a.name === 'Bard Composition Spells').spells;

test('the 24 Bard feats up to 5th level: each is read, in its slot with no mark, and what is quoted is print\'s', () => {
  assert.equal(Object.keys(FEATS).length, 24);
  for (const [k, f] of Object.entries(FEATS)) {
    // The muse whose own feat it isn't: a muse gives its feat already.
    const muse = k === 'martial_performance' ? MUSES.enigma : MUSES.warrior;
    const r = bard({ level: 5, muse, more: [[slotOf(f), f]] });
    assert.deepEqual([marks(r), lines(r).filter((l) => l.includes("rules aren't read yet"))], [[], []], k);
    assert.ok(r.steps.every((x) => x.status === 'applied'), k);
    for (const q of lines(r).filter((l) => l.startsWith(`${f.name}: `)).flatMap((l) => [...l.matchAll(/"([^"]+)"/g)].map((m) => m[1]))) assert.ok(f.feat.text.replaceAll("'", '’').includes(q.replaceAll("'", '’')), `${k}: ${q}`);
    assert.deepEqual(validate(schema.$defs.pf2e_character_section, r.doc().json.character, schema), [], k);
  }
});

test('composition feats: print\'s spell in the block, and a Focus Point more only for one that costs one', () => {
  const points = { hymn_of_healing: 2, lingering_composition: 2, loremasters_etude: 2, rallying_anthem: 1, song_of_strength: 1, triple_time: 1, uplifting_overture: 1 };
  for (const [k, n] of Object.entries(points)) {
    const link = FEATS[k].feat.links.find((l) => l['game-obj'] === 'Spells');
    const b = blockOf(bard({ level: 5, more: [[slotOf(FEATS[k]), FEATS[k]]] }));
    const all = b.spell_list.flatMap((l) => l.spells.map((s) => [s.name, s.links[0].aonid, l.cantrips === true]));
    assert.deepEqual([b.focus_points, all.filter(([, a]) => a === link.aonid)], [n, [[link.name, link.aonid, n === 1]]], k);
  }
  assert.equal(blockOf(bard({ muse: MUSES.maestro })).focus_points, 2, 'the Maestro\'s own Lingering Composition');
});

test('Bardic Lore: trained, 2 more with legendary Occultism, and a pick that would raise it is marked', () => {
  const r = bard({ level: 5, muse: MUSES.enigma });
  assert.deepEqual([r.n('rank.skills.bardic_lore'), r.n('skills.bardic_lore')], [1, r.n('attributes.int') + 7]);
  assert.ok(r.doc().json.stat_block.statistics.skills.some((s) => s.name === 'Bardic Lore'));
  const raise = (n) => bard({ level: 20, muse: MUSES.enigma, more: [3, 7, 15].slice(0, n).map((l) => [`${id(2)}/skill-increase-${l}`, { value: 'occultism' }]) });
  const [master, legendary] = [raise(2), raise(3)];
  assert.deepEqual([master, legendary].map((x) => [x.n('rank.skills.occultism'), x.n('skills.bardic_lore') - x.n('attributes.int')]), [[3, 22], [4, 24]]);
  const up = bard({ level: 5, muse: MUSES.enigma, more: [[`${id(2)}/skill-increase-3`, { value: 'bardic_lore' }]] });
  assert.deepEqual([marks(up), up.n('rank.skills.bardic_lore')], [["off_list rule Bardic Lore's rank can't be increased by any other means"], 2]);
});

test('Multifarious Muse: another muse\'s 1st-level feat; your own muse\'s is repeated, and it can be taken again', () => {
  const take = (...feats) => bard({ level: 5, more: feats.flatMap((f, i) => [[[F2, F4][i], FEATS.multifarious_muse], [`${id(4 + 2 * i)}/feat`, f]]) });
  const one = take(FEATS.bardic_lore);
  assert.deepEqual([marks(one), one.n('rank.skills.bardic_lore')], [[], 1]);
  assert.deepEqual(marks(take(FEATS.bardic_lore, FEATS.lingering_composition)), []);
  assert.deepEqual(marks(take(FEATS.martial_performance)), ['repeated rule']);
  assert.deepEqual(marks(take(FEATS.hymn_of_healing)).length, 1);
});

test('Esoteric Polymath: a book, and one spell a day from it or one more signature spell', () => {
  const P = id(4);
  const day = (...more) => bard({ level: 5, more: [[F2, FEATS.esoteric_polymath], ...more] });
  const [book, spell, sig] = ['book', 'polymath-spell', 'polymath-signature'].map((x) => `${P}/${x}`);
  const three = SPELLS[3][0];
  const own = (p) => `${spellId(p.name)}_${p.spell.rank}`;
  // Nothing of it is ever open.
  assert.ok(!day().open.some((x) => x.startsWith(P)));
  const a = day([book, three], [spell, three]);
  assert.deepEqual([marks(a), learned(a)], [[], ['spell_fear_1', own(three)].sort()]);
  assert.equal(a.held['spellcasting.bard.book'].length, 1);
  // A cantrip keeps its plain id; an access spell can be learned from; a focus spell can't.
  const c = day([book, CANTRIPS[0]], [spell, CANTRIPS[0]]);
  assert.deepEqual([marks(c), learned(c)], [[], [spellId(CANTRIPS[0].name), 'spell_fear_1'].sort()]);
  assert.deepEqual(marks(day([book, VEIL])), []);
  assert.deepEqual(marks(day([book, COUNTER])).length, 1);
  // Not in the book, or above the highest rank with slots.
  assert.deepEqual(marks(day([spell, three])), ['off_list ask not in your book of occult spells, ask your GM']);
  assert.match(marks(day([book, SPELLS[4][0]], [spell, SPELLS[4][0]]))[0], /^off_list rule level 4 is outside/);
  assert.deepEqual(marks(bard({ level: 20, more: [[F2, FEATS.esoteric_polymath], [book, SPELLS[10][0]], [spell, SPELLS[10][0]]] })), []);
  // One already in the repertoire, at any rank: the signature choice is the one for it.
  const already = "off_list rule already in your repertoire: choose it as the day's signature spell";
  assert.deepEqual(marks(day([slotFor(5), SOOTHE], [book, SOOTHE], [spell, SOOTHE])), [already]);
  const same = day([spell, SOOTHE], [book, SOOTHE], [slotFor(1), SOOTHE]);
  assert.deepEqual(same.marks.map((m) => [m.code, m.app ?? m.step]).sort(), [['off_list', id(5)], ['repeated', id(5)]], 'the lasting pick stays, whichever came first');
  // The day's signature spell, and only one of the two.
  const s = day([sig, { value: 'spell_fear_1' }]);
  assert.deepEqual([marks(s), rows(s).map((x) => [x.name, x.signature])], [[], [['Fear', true]]]);
  const both = day([book, three], [spell, three], [sig, { value: 'spell_fear_1' }]);
  assert.deepEqual(both.marks.map((m) => [m.code, m.step]), [['over_pool', id(7)]]);
  assert.match(marks(day([slotFor(1), SOOTHE], [`${REP}/repertoire-cantrips`, CANTRIPS[0]], [sig, { value: spellId(CANTRIPS[0].name) }]))[0], /^off_list rule has traits cantrip/);
});

test('Well-Versed: +1 to each save, only against those effects', () => {
  const r = bard({ level: 5, more: [[F2, FEATS['well-versed']]] });
  const on = r.graph.view([{ against: 'auditory, illusion, linguistic, sonic, or visual effects' }]);
  assert.deepEqual(['fortitude', 'reflex', 'will'].map((s) => on.resolve(`saves.${s}`) - r.n(`saves.${s}`)), [1, 1, 1]);
});

// Levels 6 to 10 (fc82.99), each in its own level's slot.
const later = (...names) => bard({ level: 10, more: names.map((n) => [`${id(2)}/bard-feat-${LATER[n].feat.level}`, LATER[n]]) });

test('levels 6 to 10: each is read and in its slot with no mark, and what it says is print\'s', () => {
  for (const [k, f] of Object.entries(LATER)) {
    const r = later(k);
    assert.deepEqual([marks(r), lines(r).filter((l) => l.startsWith(f.name))], [[], []], k);
    const said = (r.doc().json.stat_block.defense.automatic_abilities ?? []).find((a) => a.name === f.name)?.text;
    if (said) assert.ok(f.feat.text.replace(/\s+/g, ' ').includes(said), k);
  }
});

test('levels 6 to 10: the composition spells, print\'s own, and a Focus Point only for one that costs one', () => {
  const points = { dirge_of_doom: 1, song_of_marching: 1, house_of_imaginary_walls: 1, fortissimo_composition: 2, ode_to_ouroboros: 2, symphony_of_the_unfettered_heart: 2 };
  for (const [k, n] of Object.entries(points)) {
    const b = blockOf(later(k));
    const link = LATER[k].feat.links.find((l) => l['game-obj'] === 'Spells' && l.name.toLowerCase() === LATER[k].name.toLowerCase());
    const spell = b.spell_list.flatMap((l) => l.spells.map((s) => [s, l.cantrips === true])).find(([s]) => s.name === LATER[k].name.toLowerCase());
    assert.deepEqual([b.focus_points, spell[1], spell[0].link?.aonid ?? spell[0].links?.[0]?.aonid], [n, n === 1, link.aonid], k);
  }
});

test('Eclectic Skill: your level in an untrained skill, and nothing more in a trained one', () => {
  const [with_, without] = [later('eclectic_skill'), later()];
  const gain = (s) => with_.n(`skills.${s}`) - without.n(`skills.${s}`);
  const untrained = Object.keys(SKILL_ATTRIBUTES).filter((s) => without.n(`rank.skills.${s}`) === 0);
  assert.ok(untrained.length > 5 && untrained.length < 16);
  for (const s of Object.keys(SKILL_ATTRIBUTES)) assert.equal(gain(s), untrained.includes(s) ? 10 : 0, s);
});

test('Educate Allies raises Well-Versed to +2, and Soulsight is an imprecise sense of 60 feet', () => {
  const r = bard({ level: 10, more: [[F2, read('feats/player_core/well-versed')], [`${id(2)}/bard-feat-6`, LATER.educate_allies]].map(([slot, f]) => (published.set(f['entry-id'], f), [slot, f])) });
  const V = 'auditory, illusion, linguistic, sonic, or visual effects';
  const gain = (...on) => r.graph.view(on).resolve('saves.will') - r.n('saves.will');
  const [versed, taught] = [{ against: V }, { situation: `against ${V}, after Educate Allies` }];
  assert.deepEqual([gain(versed), gain(taught), gain(versed, taught)], [1, 2, 2]);
  assert.match(JSON.stringify(later('soulsight').doc().json.stat_block.senses), /Spiritsense.*60/i);
});

test('Assured Knowledge: Automatic Knowledge without Assurance has no mark, and print\'s sentence is on the sheet', () => {
  const p = read('feats/player_core/automatic_knowledge');
  published.set(p['entry-id'], p);
  const knows = (...extra) => withPrerequisites(bard({ level: 6, muse: MUSES.enigma, more: [[at('skill-increase-3'), { value: 'occultism' }], ...extra, [at('skill-feat-6'), p], [`${id(5 + extra.length)}/skill`, { value: 'occultism' }]] }));
  for (const r of [knows(), knows([at('bard-feat-6'), LATER.assured_knowledge])]) assert.deepEqual(r.marks.filter((m) => ['prerequisite', 'off_list'].includes(m.code)), []);
});
