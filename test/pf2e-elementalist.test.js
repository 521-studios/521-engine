// The elementalist (Rage of Elements p. 58, bd_521Studios-fc82.66), a class archetype of the Wizard, the Druid and some Witches.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Registry, build } from '../src/index.js';
import { MODULES } from '../pf2e/modules.js';
import { mergeOverlay, overlayFor, ownRecord, shippedRecords, spellId } from '../pf2e/records.js';
import { characterDocument } from '../pf2e/character.js';
import { withPrerequisites } from '../pf2e/prerequisites.js';
import { COMMON_LANGUAGES, SKILL_ATTRIBUTES } from '../pf2e/rules.js';
import { validate } from './helpers/json-schema.js';

const read = (p) => JSON.parse(readFileSync(new URL(`./fixtures/character/published/${p}.json`, import.meta.url), 'utf8'));
const schema = JSON.parse(readFileSync(new URL('../schemas/lab-record-0.1.schema.json', import.meta.url), 'utf8'));
const P = Object.fromEntries(Object.entries({
  wizard: 'classes/player_core/wizard', druid: 'classes/player_core/druid', witch: 'classes/player_core/witch', fighter: 'classes/player_core/fighter', shield: 'feats/player_core/shield_block', born: 'feats/player_core/storm_born', bornOlder: 'feats/core_rulebook/storm_born', leshy: 'feats/player_core/leshy_familiar', fist: 'weapons/player_core/fist',
  elementalist: 'archetypes/rage_of_elements/elementalist', dedication: 'feats/rage_of_elements/elementalist_dedication', elemental: 'feats/rage_of_elements/elemental_familiar', dousing: 'feats/rage_of_elements/dousing_spell',
  familiar: 'feats/player_core/familiar', advanced: 'feats/player_core/advanced_school_spell', battle: 'subclasses/player_core/school_of_battle_magic', unified: 'subclasses/player_core/school_of_unified_magical_theory',
  universalist: 'subclasses/core_rulebook/universalist', storm: 'subclasses/player_core/storm', older: 'subclasses/core_rulebook/storm', leaf: 'subclasses/player_core/leaf', resentment: 'subclasses/player_core/the_resentment', inscribed: 'subclasses/player_core/the_inscribed_one',
}).map(([k, p]) => [k, read(p)]));
const LATER = 'burning_spell current_spell expanded_elemental_magic growth_spell metabolize_element redirect_elements reverberating_spell rockslide_spell water_step wind-tossed_spell'.split(' ');
for (const n of LATER) P[n] = read(`feats/rage_of_elements/${n}`);
const S = Object.fromEntries('detect_magic mystic_armor breathe_fire gust_of_wind pummeling_rubble hydraulic_push sleep heal force_barrage'.split(' ').map((n) => [n, read(`spells/player_core/${n}`)]));
let aonid = 91000;
const made = (name, traits, { rank = 1, traditions = ['divine'], type = 'spell' } = {}) => ({ name, type: 'spell', 'entry-id': `00000000-0000-4000-8000-0000000${aonid}`, 'game-id': '0'.repeat(32), aonid: aonid++, sources: [{ name: 'Player Core', page: 1 }],
  spell: { name, rank, spell_type: type, traits: traits.map((t) => ({ name: t })), spell_access: traditions.map((t) => ({ access_type: 'tradition', name: t })) } });
Object.assign(S, { iron: made('Iron', ['Metal']), smoke: made('Smoke', ['Air', 'Fire']), slag: made('Slag', ['Fire', 'Metal']), spark: made('Spark', ['Cantrip', 'Fire'], { type: 'cantrip' }), ore: made('Ore', ['Cantrip', 'Metal'], { type: 'cantrip' }), rare: made('Rare', ['Fire', 'Uncommon']), focus: made('Focus', ['Fire'], { type: 'focus' }) });
const published = new Map([...Object.values(P), ...Object.values(S)].map((p) => [p['entry-id'], p]));
const REGISTRY = new Registry();
for (const [hash, fn] of Object.entries(MODULES)) REGISTRY.addModule(hash, fn);
const LISTS = { skills: Object.keys(SKILL_ATTRIBUTES), languages: COMMON_LANGUAGES };
const ROOT = overlayFor({ id: 'pf2e:rules:character' });
const refOf = (p) => (p.sources ? { name: p.name, entry_id: p['entry-id'], game_id: p['game-id'], version: '1.0', book: p.sources[0].name, page: p.sources[0].page } : p);
const recordFor = (ref) => (ref.id === ROOT.id ? ROOT : published.has(ref.entry_id) ? mergeOverlay(published.get(ref.entry_id), overlayFor(ref)) : ownRecord(ref));
const id = (n) => `01JG4ZH000000000000000${String(n).padStart(4, '0')}`;
const [CLASS, ARCH] = [id(2), id(3)];
const choice = (n, slot, p) => ({ kind: 'choice', id: id(n), v: 1, params: { slot, pick: refOf(p) } });
const cross = { kind: 'cross', id: id(99), v: 1, params: { on: { app: ARCH } } };
const make = (cls, { level = 1, archetype = true, philosophy = 'inner_sea_elementalism', more = [] } = {}) => {
  const r = withPrerequisites(build(ROOT, [choice(1, 'root/level', { number: level }), choice(2, 'root/class', cls), ...(archetype ? [choice(3, `${CLASS}/class-archetype`, P.elementalist)] : []),
    ...(archetype && philosophy ? [choice(4, `${ARCH}/philosophy`, { value: philosophy })] : []), ...more], recordFor, { registry: REGISTRY, lists: LISTS }));
  const doc = characterDocument(r, { name: 'X' }).json;
  assert.deepEqual(validate(schema.$defs.pf2e_character_section, doc.character, schema), []);
  return Object.assign(r, { n: (x) => r.graph.resolve(x), doc, said: r.marks.map((m) => [m.code, m.kind, m.text ?? m.reason]), focus: r.graph.resolve('spells.focus').map((e) => e.name) });
};
const lines = (r) => r.not_encoded.flatMap((x) => x.rules);
const OFF = ['off_list', 'rule', 'not on the elemental spell list, for your philosophy'];
const SCHOOLS = Object.fromEntries(shippedRecords().filter((r) => r.traits.includes('elemental_school')).map((r) => [r.id.split(':').at(-1), r.ref]));

test('the spell list is the universal one and your philosophy\'s elements, whatever the tradition, for every spell choice', () => {
  const slots = { wizard: `${CLASS}/wizard-spellcasting/book-1`, druid: `${CLASS}/druid-spellcasting/prepare-1`, witch: `${CLASS}/familiar/familiar-1` };
  const at = (cls, spell, philosophy, archetype = true) => make(P[cls], { philosophy, archetype, more: [...(cls === 'witch' ? [choice(8, `${CLASS}/patron/patron`, P.inscribed)] : []), choice(9, slots[cls], S[spell])] }).said;
  const YES = { inner_sea_elementalism: ['mystic_armor', 'breathe_fire', 'gust_of_wind', 'pummeling_rubble', 'hydraulic_push', 'smoke'], elemental_cycle: ['mystic_armor', 'breathe_fire', 'pummeling_rubble', 'hydraulic_push', 'iron', 'slag'] };
  const ALL = ['mystic_armor', 'breathe_fire', 'gust_of_wind', 'pummeling_rubble', 'hydraulic_push', 'smoke', 'iron', 'slag', 'sleep', 'heal', 'force_barrage'];
  const ask = ['off_list', 'ask', 'needs access, ask your GM: its prerequisite'];
  for (const cls of ['wizard', 'druid', 'witch']) for (const [p, yes] of Object.entries(YES)) for (const s of ALL) assert.deepEqual(at(cls, s, p), [...(cls === 'witch' ? [ask] : []), ...(yes.includes(s) ? [] : [OFF])], `${cls} ${p} ${s}`);
  // The other slots that take a spell: cantrips, a new level's, and Learn a Spell.
  const slot = (cls, where, s, o = {}) => make(P[cls], { level: 3, ...o, more: [choice(9, `${CLASS}/${where}`, s)] }).said;
  for (const [cls, where, yes, no] of [['wizard', 'wizard-spellcasting/book-cantrips', S.spark, S.ore], ['wizard', 'wizard-spellcasting/book-level-2', S.smoke, S.iron], ['wizard', 'wizard-spellcasting/learned', S.smoke, S.sleep],
    ['druid', 'druid-spellcasting/prepare-cantrips', S.spark, S.ore], ['druid', 'druid-spellcasting/learned', S.smoke, S.heal]]) assert.deepEqual([slot(cls, where, yes), slot(cls, where, no)], [[], [OFF]], `${cls} ${where}`);
  assert.deepEqual(slot('wizard', 'wizard-spellcasting/book-cantrips', S.heal, { archetype: false, philosophy: null }), [['off_list', 'rule', 'lacks traits arcane, cantrip']]);
  // With no philosophy chosen, only the universal spells.
  assert.deepEqual([at('wizard', 'mystic_armor', null), at('wizard', 'breathe_fire', null)], [[], [OFF]]);
  // An uncommon one asks, as on any list, and a focus spell is no spell for a book.
  assert.deepEqual([at('wizard', 'rare', 'elemental_cycle'), at('wizard', 'focus', 'elemental_cycle')], [[['off_list', 'ask', 'needs access, ask your GM: uncommon']], [['off_list', 'rule', 'has traits focus']]]);
  // Without the archetype the list is the class's.
  assert.deepEqual([at('wizard', 'sleep', null, false), at('wizard', 'heal', null, false), at('druid', 'heal', null, false), at('druid', 'iron', null, false)], [[], [['off_list', 'rule', 'lacks traits arcane']], [], [['off_list', 'rule', 'lacks traits primal']]]);
  // The list's name is no trait of the spell on the sheet.
  assert.ok(!JSON.stringify(make(P.wizard, { more: [choice(9, slots.wizard, S.mystic_armor)] }).doc).includes('elemental_list'));
});

test('the dedication: one element a day, with resistance to its effects', () => {
  const at = (level, value) => make(P.druid, { level, more: [choice(9, `${ARCH}/dedication/attunement`, { value })] });
  const res = (r) => r.doc.stat_block.defense.hitpoints[0].resistances?.map((x) => [x.name, x.value]);
  assert.deepEqual([res(at(2, 'air')), res(at(3, 'fire')), res(at(20, 'water'))], [[['air', 1]], [['fire', 1]], [['water', 10]]]);
  assert.deepEqual([at(2, 'air').said, at(2, 'metal').said], [[], [['off_list', 'rule', 'not on list spells.elements']]]);
  assert.ok(make(P.druid, { level: 2 }).open.includes(`${ARCH}/dedication/attunement`));
  assert.deepEqual(make(P.witch, { level: 2 }).doc.character.feats.map((f) => f.feat.name), ['Elementalist Dedication']);
});

test('a druid of the storm order may take updraft for tempest surge, with air in its philosophy', () => {
  const storm = (order, philosophy, swap = true) => make(P.druid, { philosophy, more: [choice(8, `${CLASS}/druidic-order/order`, order), ...(swap ? [choice(9, `${ARCH}/order-spell`, { value: 'updraft' })] : [])] });
  for (const o of [P.storm, P.older]) assert.deepEqual([storm(o, 'inner_sea_elementalism').focus, storm(o, 'inner_sea_elementalism').said, storm(o, 'inner_sea_elementalism', false).focus], [['updraft'], [], ['tempest surge']]);
  const why = [['off_list', 'rule', 'for a druid of the storm order with air in its philosophy']];
  assert.deepEqual([storm(P.storm, 'elemental_cycle').said, storm(P.leaf, 'inner_sea_elementalism').said], [why, why]);
});

test('an elementalist wizard is a universalist, or has the school of an element of its philosophy', () => {
  const SCHOOL = id(8);
  const school = (p, o = {}) => make(P.wizard, { ...o, more: [choice(8, `${CLASS}/arcane-school/school`, p), ...(o.more ?? [])] });
  assert.deepEqual(Object.keys(SCHOOLS), ['air', 'earth', 'fire', 'metal', 'water', 'wood']);
  const print = P.elementalist.archetype.sections.concat(P.elementalist.archetype.adjustments).flatMap((x) => [x, ...(x.sections ?? [])]).find((x) => x.name === 'Elemental Focus Spells').sections;
  const give = { kind: 'give', id: id(20), v: 1, params: { record: refOf(P.advanced) } };
  for (const x of print) {
    const e = x.name.toLowerCase();
    const philosophy = ['air'].includes(e) ? 'inner_sea_elementalism' : 'elemental_cycle';
    const r = school(SCHOOLS[e], { philosophy });
    assert.deepEqual([r.said, r.focus, r.n('spellcasting.wizard.curriculum_slots.1'), r.n('spellcasting.wizard.curriculum_slots.2')], [[], [x.links[0].name], 1, 0], e);
    const both = school(SCHOOLS[e], { philosophy, level: 8, more: [give] }).graph.resolve('spells.focus').map((y) => [y.name, y.aonid]).sort();
    assert.deepEqual(both, x.links.map((l) => [l.name, l.aonid]).sort(), e);
    // Crossed out, it asks for no spells (fc82.96).
    const asks = (more) => school(SCHOOLS[e], { philosophy, more }).open.some((o) => o.startsWith(`${SCHOOL}/`));
    assert.deepEqual([asks([]), asks([{ kind: 'cross', id: id(60), v: 1, params: { on: { app: SCHOOL } } }])], [true, false], e);
  }
  assert.deepEqual([school(P.unified).said, school(P.universalist).said, school(SCHOOLS.metal).said, school(P.battle).said], [[], [], ...Array(2).fill([['off_list', 'rule', "an elementalist's school is an element of its philosophy, or Unified Magical Theory"]])]);
  assert.deepEqual(school(SCHOOLS.fire, { archetype: false }).said, [['off_list', 'rule', 'has traits elemental_school']]);
  // Its curriculum is any spell with the trait, whatever the list, in the book and prepared.
  const taught = (s, slot = 'curriculum-1') => school(SCHOOLS.fire, { more: [choice(9, `${SCHOOL}/${slot}`, s)] }).said;
  assert.deepEqual([taught(S.slag), taught(S.breathe_fire), taught(S.mystic_armor), taught(S.rare), taught(S.spark, 'curriculum-cantrip')],
    [[['off_list', 'ask', 'not on the elemental spell list, for your philosophy, ask your GM']], [], [['off_list', 'rule', 'lacks traits fire']], [['off_list', 'ask', 'needs access, ask your GM: uncommon']], []]);
  // Learned with the GM's say, it is prepared without a second ask.
  assert.equal(school(SCHOOLS.fire, { more: [choice(9, `${SCHOOL}/curriculum-1`, S.rare), choice(10, `${SCHOOL}/prepare-curriculum-1`, { value: spellId('Rare') })] }).said.length, 1);
  const day = (s) => school(SCHOOLS.fire, { more: [choice(9, `${CLASS}/wizard-spellcasting/book-1`, s), choice(10, `${SCHOOL}/prepare-curriculum-1`, { value: spellId(s.name) })] }).said;
  assert.deepEqual([day(S.breathe_fire), day(S.mystic_armor)], [[], [['off_list', 'rule', 'lacks traits fire']]]);
});

test('its feats to 4th level: Elemental Familiar\'s own abilities, in print\'s words; and crossed out, the class is as before', () => {
  const own = Object.fromEntries(shippedRecords().filter((r) => r.traits.includes('elemental_familiar')).map((r) => [r.id.split('_').at(-1), r.ref]));
  assert.equal(Object.keys(own).length, 6);
  for (const s of Object.values(own)) assert.ok(P.elemental.feat.text.includes(`**${s.name}** ${ownRecord(s).text}`), s.name);
  const give = (n, p) => ({ kind: 'give', id: id(n), v: 1, params: { record: refOf(p) } });
  const four = (e) => make(P.wizard, { level: 4, more: [give(20, P.familiar), give(21, P.elemental), give(22, P.dousing), choice(23, `${id(21)}/ability`, own[e])] });
  const fire = four('fire');
  assert.deepEqual([fire.said.filter(([c]) => c !== 'given'), four('metal').said.filter(([c]) => c === 'off_list').length], [[], 1]);
  assert.ok(fire.held['familiar.traits'].some((t) => t.id === 'fire') && !lines(fire).some((l) => /aren't read/.test(l)));
  const day = make(P.wizard, { level: 4, more: [give(20, P.familiar), choice(23, `${id(20)}/familiar/abilities`, own.fire)] });
  assert.deepEqual(day.said.filter(([c]) => c === 'off_list'), [['off_list', 'rule', 'has traits elemental_familiar']], 'only the feat offers them');
  const see = (r) => [r.doc.character.feats, r.doc.character.proficiencies, r.doc.character.spellcasting, r.focus, r.graph.resolve('spells.elements'), r.open, r.said.filter(([c]) => c !== 'crossed_out')];
  for (const cls of [P.wizard, P.druid]) assert.deepEqual(see(make(cls, { level: 9, more: [cross] })), see(make(cls, { level: 9, archetype: false })), cls.name);
  assert.deepEqual(make(P.fighter).said, [['off_list', 'ask', 'needs access, ask your GM: its prerequisite']]);
});

test("its later feats are read, and Expanded Elemental Magic puts every element in the philosophy (fc82.93)", () => {
  const give = (n, p) => ({ kind: 'give', id: id(n), v: 1, params: { record: refOf(p) } });
  for (const n of LATER) assert.ok(!lines(make(P.wizard, { level: 20, more: [give(50, P[n])] })).some((l) => /aren't read yet/.test(l)), n);
  const has = (philosophy, more = [], cls = P.wizard) => make(cls, { level: 6, philosophy, more: [give(50, P.expanded_elemental_magic), ...more] });
  const given = (r) => r.said.filter(([c]) => c !== 'given');
  for (const philosophy of ['inner_sea_elementalism', 'elemental_cycle']) {
    const r = has(philosophy);
    assert.deepEqual([r.held['spells.elements'].map((e) => e.id).sort(), r.held['spells.other_elements'] ?? [], given(r)], [['air', 'earth', 'fire', 'metal', 'water', 'wood'], [], []], philosophy);
    for (const s of ['smoke', 'slag', 'iron', 'gust_of_wind']) assert.deepEqual(given(has(philosophy, [choice(9, `${CLASS}/wizard-spellcasting/book-1`, S[s])])), [], `${philosophy} ${s}`);
    assert.deepEqual(given(has(philosophy, [choice(9, `${CLASS}/wizard-spellcasting/book-1`, S.sleep)])), [OFF]);
  }
  // Air is in the Elemental Cycle then, so a storm druid may take updraft; another druid still can't.
  const swap = (philosophy, order) => given(has(philosophy, [choice(8, `${CLASS}/druidic-order/order`, order), choice(9, `${ARCH}/order-spell`, { value: 'updraft' })], P.druid)).length;
  assert.deepEqual([swap('elemental_cycle', P.storm), swap('inner_sea_elementalism', P.storm), swap('elemental_cycle', P.leaf), swap('inner_sea_elementalism', P.leaf)], [0, 0, 1, 1]);
  // Current Spell: +1 to AC, or +2 against ranged attacks, and +1 to saves against the element.
  const r = make(P.druid, { level: 6, more: [give(50, P.current_spell)] });
  const up = (n, ...on) => r.graph.view(on.map((x) => ({ situation: `with Current Spell${x}` }))).resolve(n) - r.n(n);
  const [ranged, element] = [', against ranged attacks', ', against effects with the air or water trait of the spell you cast'];
  assert.deepEqual([up('ac', ''), up('ac', '', ranged), up('ac'), ...['fortitude', 'reflex', 'will'].map((s) => up(`saves.${s}`, element)), up('saves.will', '')], [1, 2, 0, 1, 1, 1, 0]);
});
