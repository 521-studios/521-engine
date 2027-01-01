// The Wizard's features, arcane theses and arcane schools (Player Core pp. 192-200, fc82.42 PR 2), built on the real root
// from copies of the published records, with every published remastered school.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Registry, build } from '../src/index.js';
import { MODULES } from '../pf2e/modules.js';
import { entryId, mergeOverlay, overlayFor, ownRecord, printedRules } from '../pf2e/records.js';
import { characterDocument, play } from '../pf2e/character.js';
import { withPrerequisites } from '../pf2e/prerequisites.js';
import { validate } from './helpers/json-schema.js';
import { COMMON_LANGUAGES, SKILL_ATTRIBUTES } from '../pf2e/rules.js';

const read = (p) => JSON.parse(readFileSync(new URL(`./fixtures/character/published/${p}.json`, import.meta.url), 'utf8'));
const all = (o) => Object.fromEntries(Object.entries(o).flatMap(([book, names]) => names.split(' ').map((n) => [n, read(`subclasses/${book}/${n}`)])));
const WIZARD = read('classes/player_core/wizard');
const THESES = all({ player_core: 'experimental_spellshaping improved_familiar_attunement spell_blending spell_substitution staff_nexus' });
const SCHOOLS = all({
  player_core: 'school_of_ars_grammatica school_of_battle_magic school_of_civic_wizardry school_of_mentalism school_of_protean_form school_of_the_boundary school_of_unified_magical_theory',
  prey_for_death: 'red_mantis_magic_school', pathfinder_215_to_blot_out_the_sun: 'school_of_magical_technologies',
  rival_academies: 'school_of_rooted_wisdom school_of_thassilonian_rune_magic school_of_the_reclamation', shining_kingdoms: 'school_of_gates school_of_kalistrade',
});
const FEATS = Object.fromEntries('bespell_strikes call_wizardly_tools cantrip_expansion conceal_spell counterspell energy_ablation enhanced_familiar familiar linked_focus nonlethal_spell reach_spell spell_protection_array spellbook_prodigy widen_spell magical_shorthand'
  .split(' ').map((n) => [n, read(`feats/player_core/${n}`)]));
const ADVANCED = read('feats/player_core/advanced_school_spell');
const EVOCATION = read('subclasses/core_rulebook/evocation');
const published = new Map([WIZARD, read('weapons/player_core/fist'), EVOCATION, ADVANCED, ...Object.values(THESES), ...Object.values(SCHOOLS), ...Object.values(FEATS)].map((p) => [p['entry-id'], p]));
const REGISTRY = new Registry();
for (const [hash, fn] of Object.entries(MODULES)) REGISTRY.addModule(hash, fn);
const LISTS = { skills: Object.keys(SKILL_ATTRIBUTES), languages: COMMON_LANGUAGES };
const ROOT = overlayFor({ id: 'pf2e:rules:character' });
const refOf = (p) => ({ name: p.name, entry_id: p['entry-id'], game_id: p['game-id'], version: '1.0', book: p.sources[0].name, page: p.sources[0].page });
// A made-up feat, by its level and traits, for the feat slots.
const featRef = (name, level, traits) => ({ name, entry_id: `feat:${level}:${traits.join('+')}`, game_id: '0'.repeat(32), version: '1.0', book: 'Player Core', page: 1 });
const recordFor = (ref) => {
  if (ref.id === ROOT.id) return ROOT;
  if (published.has(ref.entry_id)) return mergeOverlay(published.get(ref.entry_id), overlayFor(ref));
  if (!ref.entry_id) return ownRecord(ref);
  const [, level, traits] = /^feat:(\d+):(.*)$/.exec(ref.entry_id) ?? [undefined, 1, 'wizard'];
  return mergeOverlay({ name: ref.name, type: 'feat', 'entry-id': ref.entry_id, feat: { level: Number(level), text: '', traits: traits.split('+').map((name) => ({ name })) } }, overlayFor(ref));
};
const id = (n) => `01JG4ZH00000000000000000${String(n).padStart(2, '0')}`;
const choice = (n, slot, pick) => ({ kind: 'choice', id: id(n), v: 1, params: { slot, pick } });
const give = (n, effects) => ({ kind: 'give', id: id(n), v: 1, params: { record: { json: { name: 'Mine', effects } } } });
const [CLASS, THESIS, SCHOOL] = [id(2), id(5), id(6)];

// Intelligence +2: a boost of the class's and one more.
function wizard({ level = 1, thesis, school, more = [] } = {}) {
  const r = build(ROOT, [choice(1, 'root/level', { number: level }), choice(2, 'root/class', refOf(WIZARD)), choice(3, 'root/boosts-1', { value: 'int' }),
    ...(thesis ? [choice(5, `${CLASS}/arcane-thesis/thesis`, refOf(thesis))] : []), ...(school ? [choice(6, `${CLASS}/arcane-school/school`, refOf(school))] : []), ...more],
  recordFor, { registry: REGISTRY, lists: LISTS });
  return Object.assign(r, { n: (x) => r.graph.resolve(x), doc: () => characterDocument(r, { name: 'X' }) });
}
const lines = (r) => r.not_encoded.flatMap((x) => x.rules);
const blocks = (json) => (json.stat_block.offense.offensive_actions ?? []).filter((a) => a.offensive_action_type === 'spells');
const autos = (r) => (r.doc().json.stat_block.defense.automatic_abilities ?? []).map((a) => a.name);

test('every named feature up to 20th level is granted at its printed level, and print leaves no line unread', () => {
  const rules = printedRules(WIZARD);
  const { grants, encodes } = overlayFor({ entry_id: WIZARD['entry-id'] });
  assert.deepEqual(grants.map((g) => [g.feature, g.level]).sort(), rules.features.map((f) => [f.name.toLowerCase(), f.level]).sort());
  for (const g of grants) assert.ok(WIZARD.class.features.some((f) => f.name === ownRecord(g.ref).feature && f.level === g.level), g.id);
  assert.deepEqual(rules.not_encoded, encodes);
  assert.equal(recordFor(refOf(WIZARD)).not_encoded, undefined);
  for (const level of [1, 20]) {
    const r = wizard({ level, thesis: THESES.spell_substitution, school: SCHOOLS.school_of_battle_magic });
    assert.deepEqual([r.marks, r.doc().skipped], [[], undefined], `level ${level}`);
  }
});

test('ranks at each level that raises one, and the spell attack and DC with them', () => {
  const NODES = ['perception', 'saves.fortitude', 'saves.reflex', 'saves.will', 'weapons.simple', 'weapons.unarmed', 'weapons.martial', 'armor.unarmored', 'armor.light', 'spellcasting.wizard'];
  const at = Object.fromEntries([1, 5, 7, 9, 11, 13, 15, 17, 19].map((level) => { const r = wizard({ level }); return [level, NODES.map((x) => r.n(`rank.${x}`)).join('')]; }));
  assert.deepEqual(at, { 1: '1112110101', 5: '1122110101', 7: '1122110102', 9: '1222110102', 11: '2222220102', 13: '2222220202', 15: '2222220203', 17: '2223220203', 19: '2223220204' });
  assert.deepEqual([6, 7, 14, 15, 18, 19].map((level) => { const r = wizard({ level }); return [r.n('spellcasting.wizard.attack'), r.n('spellcasting.wizard.dc')]; }),
    [[10, 20], [13, 23], [20, 30], [23, 33], [26, 36], [29, 39]]);
  assert.deepEqual([12, 13].map((level) => wizard({ level }).n('weapon_specialization')), [0, 1]);
  const { json } = wizard({ level: 19 }).doc();
  assert.equal(json.character.spellcasting[0].slots[10], 1);
  assert.ok(json.stat_block.defense.automatic_abilities.some((a) => a.name === "Archwizard's Spellcraft" && a.text.includes("you can't use 10th-rank slots")));
});

// Focus spells print names in the runelords' sins, each under its own heading.
const INITIAL = new Set(SCHOOLS.school_of_thassilonian_rune_magic.subclass.sections.flatMap((x) => x.sections ?? []).flatMap((x) => x.sections ?? [])
  .filter((x) => !/Sin Spells/.test(x.name)).flatMap((x) => x.links ?? []).map((l) => l.name));

test('every published remastered school: its initial spell is print\'s, and what isn\'t read yet is named', () => {
  for (const [k, s] of Object.entries(SCHOOLS)) {
    const printed = s.subclass.sections.find((x) => x.name === 'School Spells');
    const initial = /initial: \*([^*]+)\*/.exec(printed.text)?.[1];
    const r = wizard({ school: s });
    const focus = r.graph.resolve('spells.focus').map((e) => [e.name, e.aonid]);
    assert.deepEqual(focus, initial ? [[initial, printed.links.find((l) => l.name === initial).aonid]] : [], k);
    assert.equal(r.n('focus_points'), initial ? 1 : 0, k);
    assert.deepEqual(r.marks.map((m) => m.reason), k === 'school_of_thassilonian_rune_magic' ? ['for runelords, ask your GM'] : [], k);
    // Every curriculum spell print names is on the list, and a branch's or sin's once it's chosen; a school without a curriculum has no slots for one.
    const named = (x) => [...JSON.stringify(x).matchAll(/"game-obj":"Spells","name":"([^"]+)"/g)].map((m) => m[1]).filter((n) => !INITIAL.has(n));
    const main = named(s.subclass.sections.filter((x) => x.name === 'Curriculum'));
    const held = (b) => (b.held['spellcasting.wizard.curriculum'] ?? []).map((e) => e.name).sort();
    assert.deepEqual(held(r), [...new Set(main)].sort(), k);
    assert.equal(r.open.some((x) => x.includes('/curriculum-')), main.length > 0, k);
    const parts = s.subclass.sections.filter((x) => /^(Branch|Sin) Curriculums$/.test(x.name));
    assert.deepEqual(r.open.filter((x) => /\/(branch|sin)$/.test(x)).length, parts.length, k);
    for (const x of parts) for (const y of x.sections) {
      const one = wizard({ school: s, more: [choice(7, `${SCHOOL}/${x.name.split(' ')[0].toLowerCase()}`, { value: entryId(y.name) })] });
      assert.deepEqual(held(one), [...new Set([...main, ...named(y)])].sort(), y.name);
      assert.deepEqual([one.not_encoded, one.marks], [r.not_encoded, r.marks], y.name);
      const cross = { kind: 'cross', id: id(9), v: 1, params: { on: { app: SCHOOL } } };
      const gone = wizard({ school: s, more: [choice(7, `${SCHOOL}/${x.name.split(' ')[0].toLowerCase()}`, { value: entryId(y.name) }), cross] });
      assert.deepEqual([held(gone), gone.graph.resolve('spells.focus'), autos(gone).filter((n) => /Anathema/.test(n))], [[], [], []], y.name);
    }
    // The advanced one comes with its feat.
    const advanced = /advanced: \*([^*]+)\*/.exec(printed.text)[1];
    const feat = { kind: 'give', id: id(8), v: 1, params: { record: refOf(ADVANCED) } };
    assert.deepEqual(wizard({ level: 8, school: s, more: [feat] }).graph.resolve('spells.focus').map((e) => e.name).sort(), [...(initial ? [initial] : []), advanced].sort(), k);
    assert.ok(!lines(r).some((l) => l.includes("rules aren't read yet")), k);
  }
  assert.equal(Object.values(SCHOOLS).filter((s) => wizard({ school: s }).n('focus_points') === 0).length, 1, 'only the runelords\' has none of its own');
  // A legacy school prints no sections: it says so, and gives nothing.
  const legacy = wizard({ school: EVOCATION });
  assert.ok(lines(legacy).includes("Evocation: its rules aren't read yet"));
  assert.equal(legacy.n('focus_points'), 0);
});

test('a school whose initial spell has no link says so; a malformed one never throws', () => {
  const school = (sections) => printedRules({ name: 'Odd', type: 'subclass', subclass: { class: 'Wizard', kind: 'Arcane School', sections } });
  assert.deepEqual(school([{ name: 'School Spells', text: 'initial: *lost spell*', links: [] }]).not_encoded, ['Odd: its initial school spell, lost spell, has no link. Not on the sheet']);
  for (const x of [undefined, 3, [null, 3], [{ name: 'School Spells' }], [{ name: 'School Spells', text: 4, links: 'x' }], [{ name: 'School Spells', links: [null] }, { name: 'Odd', sections: [null] }]]) assert.deepEqual(school(x).effects, []);
});

test('the focus spell block: as a creature\'s, with the class\'s attack and DC, heightened, and conditions reach it', () => {
  const r = wizard({ level: 5, school: SCHOOLS.school_of_battle_magic });
  const { json, paths } = r.doc();
  const [block, ...rest] = blocks(json);
  assert.equal(rest.length, 0);
  const { spells } = block;
  assert.deepEqual([block.name, spells.spell_type, spells.spell_tradition, spells.focus_points, spells.spell_attack, spells.saving_throw.dc, spells.saving_throw.text],
    ['Wizard School Spells', 'Wizard School Spells', 'Arcane', 1, 9, 19, 'DC 19']);
  assert.deepEqual(spells.spell_list.map((l) => [l.level, l.level_text, l.spells.map((s) => [s.name, s.links[0].aonid])]), [[3, '3rd', [['force bolt', 1896]]]]);
  const at = `/stat_block/offense/offensive_actions/${json.stat_block.offense.offensive_actions.indexOf(block)}/spells`;
  assert.deepEqual(['focus_points', 'spell_attack', 'saving_throw/dc'].map((k) => paths[`${at}/${k}`].node), ['focus_points', 'spellcasting.wizard.attack', 'spellcasting.wizard.dc']);
  const [drawn] = blocks(play(r, { conditions: [{ name: 'stupefied', value: 2 }] }).drawn);
  assert.deepEqual([drawn.spells.spell_attack, drawn.spells.saving_throw.dc, drawn.spells.saving_throw.text], [7, 17, 'DC 17']);
  assert.deepEqual(blocks(wizard().doc().json), []);
});

test('Focus Points: one for each focus spell that costs one, at most 3, the same spell once; a cantrip none', () => {
  const spell = (name, rest = {}) => ({ target: 'spells.focus', op: 'add', entry: { id: `wizard:${entryId(name)}`, name, aonid: 1000 + name.charCodeAt(0), class: 'wizard', block: 'Wizard School Spells', ...rest } });
  const w = (...effects) => wizard({ school: SCHOOLS.school_of_battle_magic, more: [give(30, effects)] });
  const points = (...effects) => w(...effects).n('focus_points');
  assert.equal(points(spell('a')), 2);
  assert.equal(points(spell('a'), spell('b')), 3);
  assert.equal(points(spell('a'), spell('b'), spell('c')), 3);
  assert.equal(points(spell('force bolt', { aonid: 1896 })), 1);
  // A Champion's lay on hands from the class and from a dedication: two entries, no conflict, one point.
  const twice = w(spell('b'), spell('b', { id: 'champion:b', class: 'champion', block: 'Champion Devotion Spells' }));
  assert.deepEqual([twice.n('focus_points'), twice.marks.filter((m) => m.code === 'list_conflict')], [2, []]);
  const cantrip = w(spell('hum', { cantrip: true }));
  assert.equal(cantrip.n('focus_points'), 1);
  assert.deepEqual(blocks(cantrip.doc().json)[0].spells.spell_list.map((l) => [l.cantrips, l.level_text, l.spells.length]), [[undefined, '1st', 1], [true, '(1st)', 1]]);
  // explain() names the list it counts.
  assert.deepEqual(cantrip.graph.explain('focus_points').modifiers[0].reads, ['spells.focus']);
  assert.equal(points(spell('a', { aonid: 1.5 }), spell('b', { name: ' ' })), 1, 'one with no aonid or name is not on the sheet, and gives no point');
  // A person's own block name: a type the creature schema has, and spaces round a name make no second block.
  const own = blocks(w(spell('a', { block: 'Moon Spells' }), spell('b', { block: ' Wizard School Spells ' })).doc().json);
  assert.deepEqual(own.map((b) => [b.name, b.spells.spell_type, b.spells.spell_list[0].spells.length]), [['Moon Spells', 'Focus Spells', 1], ['Wizard School Spells', 'Wizard School Spells', 2]]);
  // An entry the sheet can't place is skipped and reported.
  const why = (rest) => w(spell('odd', rest)).doc().skipped?.map((s) => [s.list, s.id, s.why]);
  assert.deepEqual([why({ class: 'bard' }), why({ class: 3 }), why({ block: '' }), why({ aonid: 'x' })],
    ['no class that casts', 'no class that casts', 'no block', 'no aonid'].map((x) => [['spells.focus', 'wizard:odd', x]]));
});

test('a school crossed out asks for nothing, and the spells picked on it go with no mark (fc82.96)', () => {
  const cross = { kind: 'cross', id: id(40), v: 1, params: { on: { app: SCHOOL } } };
  const WRONG = featRef('Wrong', 9, ['Fighter']);
  const under = (xs, f) => xs.filter((x) => f(x)?.startsWith(`${SCHOOL}/`));
  for (const [k, school] of Object.entries(SCHOOLS)) {
    const at = (...more) => wizard({ level: 5, school, more });
    const slot = at().open.find((x) => x.startsWith(`${SCHOOL}/`) && !/(branch|sin)$/.test(x));
    assert.ok(slot, k);
    const picked = at(choice(41, slot, WRONG));
    assert.ok(picked.marks.some((m) => m.slot === slot && m.code === 'off_list'), `${k}: marked while the school counts`);
    const gone = at(choice(41, slot, WRONG), cross);
    assert.deepEqual([under(gone.open, (x) => x), under(gone.marks, (m) => m.slot), gone.marks.filter((m) => m.code === 'crossed_out').length], [[], [], 1], k);
    assert.ok(!gone.open.includes(`${CLASS}/arcane-school/school`), `${k}: the school is still the answer`);
    // Turned off, it's all back.
    assert.deepEqual(at({ ...cross, on: false }).open, at().open, k);
  }
});

test("a spell prepared in a crossed-out school's slot isn't prepared (fc82.96)", () => {
  const school = SCHOOLS.school_of_battle_magic;
  const taught = recordFor(refOf(school)).effects.find((e) => e.entry?.name === 'breathe fire').entry;
  const spell = { name: 'breathe fire', type: 'spell', 'entry-id': 'spell:breathe_fire', aonid: taught.aonid, spell: { rank: 1, traits: [], spell_access: [{ access_type: 'tradition', name: 'arcane' }] } };
  published.set(spell['entry-id'], spell);
  const BOOK = `${CLASS}/wizard-spellcasting`;
  const ref = { name: spell.name, entry_id: spell['entry-id'], game_id: '1'.repeat(32), version: '1.0', book: 'Player Core', page: 1 };
  const more = [choice(41, `${BOOK}/book-1`, ref), choice(42, `${BOOK}/prepare-1`, { value: taught.id }), choice(43, `${SCHOOL}/prepare-curriculum-1`, { value: taught.id })];
  const cross = { kind: 'cross', id: id(40), v: 1, params: { on: { app: SCHOOL } } };
  const rows = (steps) => blocks(wizard({ level: 3, school, more: steps }).doc().json).flatMap((b) => b.spells.spell_list ?? []).flatMap((l) => l.spells).filter((s) => s.name.startsWith('breathe fire'));
  const [both, gone, one] = [more, [...more, cross], more.slice(0, 2)].map(rows);
  assert.deepEqual([both.length, gone], [1, one]);
  assert.notEqual(JSON.stringify(both), JSON.stringify(gone));
});

test("a sin's spell that the school's own curriculum has too stays with that line crossed out (fc82.96)", () => {
  const school = SCHOOLS.school_of_thassilonian_rune_magic;
  const line = recordFor(refOf(school)).effects.find((e) => e.entry?.name === 'mind probe');
  const lust = choice(7, `${SCHOOL}/sin`, { value: 'lust' });
  const cross = { kind: 'cross', id: id(40), v: 1, params: { on: { app: SCHOOL, line } } };
  const probes = (...more) => wizard({ school, more }).held['spellcasting.wizard.curriculum'].filter((e) => e.name === 'mind probe').length;
  assert.deepEqual([probes(), probes(lust), probes(cross), probes(lust, cross)], [1, 1, 0, 1]);
});

test('crossing out the school takes its focus spell and its point', () => {
  const r = wizard({ school: SCHOOLS.school_of_battle_magic, more: [{ kind: 'cross', id: id(40), v: 1, params: { on: { app: SCHOOL } } }] });
  assert.deepEqual([r.n('focus_points'), blocks(r.doc().json)], [0, []]);
});

test('Experimental Spellshaping: a 1st-level spellshape feat, and from 4th a daily one of up to half your level', () => {
  const reasons = (level, slot, ref) => wizard({ level, thesis: THESES.experimental_spellshaping, more: [choice(7, `${THESIS}/${slot}`, ref)] }).marks.map((m) => m.code);
  const shape = (level, ...more) => featRef('Shape', level, ['Spellshape', 'Wizard', ...more]);
  assert.deepEqual([reasons(1, 'feat', shape(1)), reasons(1, 'feat', shape(2)), reasons(1, 'feat', featRef('Plain', 1, ['Wizard']))], [[], ['off_list'], ['off_list']]);
  for (const [level, max] of [[4, 2], [5, 2], [6, 3], [20, 10]]) assert.deepEqual([reasons(level, 'daily-feat', shape(max)), reasons(level, 'daily-feat', shape(max + 1))], [[], ['off_list']], `level ${level}`);
  const open = (level) => wizard({ level, thesis: THESES.experimental_spellshaping });
  assert.deepEqual([3, 4].map((level) => open(level).daily.includes(`${THESIS}/daily-feat`)), [false, true]);
});

test('the other theses: Familiar is granted; a rule that changes no number is on the sheet; what waits is quoted', () => {
  const r = (k) => wizard({ thesis: THESES[k] });
  const familiar = r('improved_familiar_attunement');
  assert.deepEqual(familiar.doc().json.character.feats.map((f) => [f.kind, f.feat.name, f.slot]), [['class', 'Familiar', `${THESIS}/familiar`]]);
  assert.deepEqual(['Drain Familiar', 'Drain Bonded Item'].map((n) => autos(familiar).includes(n)), [true, false], 'instead of Drain Bonded Item');
  assert.ok(autos(r('spell_substitution')).includes('Spell Substitution'));
  assert.equal(familiar.doc().json.character.familiar.abilities_per_day, 3);
  for (const k of ['staff_nexus']) {
    // Each quoted line is print's, word for word.
    const quoted = lines(r(k)).filter((l) => l.startsWith(`${THESES[k].name}: "`)).map((l) => /"(.*)" Not on the sheet/.exec(l)[1]);
    assert.ok(quoted.length, k);
    for (const q of quoted) assert.ok(THESES[k].subclass.text.includes(q), q);
  }
  const { subclasses } = r('spell_blending').doc().json.character;
  assert.deepEqual(subclasses.map((s) => [s.kind, s.subclass.name, s.slot]), [['arcane_thesis', 'Spell Blending', `${CLASS}/arcane-thesis/thesis`]]);
});

test('the text abilities are print\'s, sentence by sentence', () => {
  const texts = JSON.stringify([WIZARD, THESES, SCHOOLS]);
  const abilities = [wizard(), ...['spell_substitution', 'improved_familiar_attunement'].map((k) => wizard({ thesis: THESES[k] }))].flatMap((r) => r.doc().json.stat_block.defense.automatic_abilities);
  const text = (name) => abilities.find((a) => a.name === name).text.split(/(?<=\.) /);
  // The first sentence of the two free actions is put together from print's fields, or reworded to stand alone.
  for (const s of [...text('Drain Bonded Item').slice(1), ...text('Spell Substitution'), ...text('Drain Familiar').slice(1)]) assert.ok(texts.includes(s.replace(/^Requirements: /, '')), s);
});

test('the School of Unified Magical Theory: a 1st-level wizard feat, its own school spell, and no curriculum', () => {
  const school = SCHOOLS.school_of_unified_magical_theory;
  const marks = (ref) => wizard({ school, more: [choice(7, `${SCHOOL}/feat`, ref)] }).marks.map((m) => m.code);
  assert.deepEqual([marks(featRef('One', 1, ['Wizard'])), marks(featRef('Two', 2, ['Wizard'])), marks(featRef('Other', 1, ['Bard']))], [[], ['off_list'], ['off_list']]);
  const r = wizard({ school });
  assert.deepEqual(r.graph.resolve('spells.focus').map((e) => e.name), ['hand of the apprentice']);
  assert.ok(autos(r).includes('School of Unified Magical Theory'));
  assert.ok(r.open.includes(`${SCHOOL}/book-1`), 'its extra 1st-rank spell');
});

test('a thesis or school of another kind is off the list', () => {
  const swap = wizard({ thesis: SCHOOLS.school_of_battle_magic, school: THESES.staff_nexus });
  assert.deepEqual(swap.marks.map((m) => [m.code, m.reason]).sort(), [['off_list', 'kind is not arcane_school'], ['off_list', 'kind is not arcane_thesis']]);
});

test('crossing out the class whole leaves no spell attack, DC or slots, and no school spells block', () => {
  const r = wizard({ school: SCHOOLS.school_of_battle_magic, more: [{ kind: 'cross', id: id(40), v: 1, params: { on: { app: CLASS } } }] });
  const { json } = r.doc();
  assert.deepEqual([json.character.spellcasting, blocks(json)], [undefined, []]);
});

test('the 14 Wizard feats up to 5th level: each is read, in its slot with no mark, and what is quoted is print\'s', () => {
  const { magical_shorthand: _, ...feats } = FEATS;
  assert.equal(Object.keys(feats).length, 14);
  for (const [k, f] of Object.entries(feats)) {
    const slot = `${CLASS}/wizard-feat-${f.feat.level > 2 ? 4 : 2}`;
    const r = wizard({ level: 5, more: [choice(7, slot, refOf(f))] });
    assert.deepEqual([r.marks, lines(r).filter((l) => l.includes("rules aren't read yet"))], [[], []], k);
    assert.ok(r.steps.every((x) => x.status === 'applied'), k);
    for (const q of lines(r).filter((l) => l.startsWith(`${f.name}: `)).flatMap((l) => [...l.matchAll(/"([^"]+)"/g)].map((m) => m[1]))) assert.ok(`${f.feat.text} ${f.feat.special}`.replaceAll("'", '’').includes(q.replaceAll("'", '’')), `${k}: ${q}`);
    r.doc();
  }
});

test('what the feats change: two cantrips, a force die on every Strike, +1 to saves in the array, and Magical Shorthand', () => {
  const take = (f, level = 5) => wizard({ level, more: [choice(7, `${CLASS}/wizard-feat-${f.feat.level > 2 ? 4 : 2}`, refOf(f))] });
  const r = take(FEATS.cantrip_expansion);
  assert.deepEqual([r.n('spellcasting.wizard.cantrips'), r.doc().json.character.spellcasting[0].cantrips], [7, 7]);
  const array = take(FEATS.spell_protection_array);
  const on = { situation: 'against magic, in a Spell Protection Array' };
  assert.deepEqual(['fortitude', 'reflex', 'will'].map((s) => array.graph.view([on]).resolve(`saves.${s}`) - array.n(`saves.${s}`)), [1, 1, 1]);
  const bespell = take(FEATS.bespell_strikes);
  const fist = bespell.graph.damages().find((d) => d.startsWith('strikes.'));
  const damage = (g) => g.explain(fist).formula;
  assert.ok(!damage(bespell.graph).includes('force') && damage(bespell.graph.view([{ situation: 'with Bespell Strikes' }])).includes('1d6 force'));
  assert.ok(play(bespell, {}).switches.situations.some((s) => s.situation === 'with Bespell Strikes'));
  assert.equal(take(FEATS.familiar).doc().json.character.familiar.abilities_per_day, 2);
  assert.equal(wizard({ level: 5, thesis: THESES.improved_familiar_attunement, more: [choice(7, `${CLASS}/wizard-feat-2`, refOf(FEATS.enhanced_familiar))] }).doc().json.character.familiar.abilities_per_day, 5);
  const prodigy = take(FEATS.spellbook_prodigy);
  assert.deepEqual(prodigy.doc().json.character.feats.map((f) => [f.kind, f.feat.name]).sort(), [['class', 'Spellbook Prodigy'], ['skill', 'Magical Shorthand']]);
});

test('the Wizard feats of levels 6 to 10: each is read and has no mark; text and the one line are print\'s', () => {
  const UPPER = Object.fromEntries('convincing_illusion explosive_arrival irresistible_magic split_slot bond_conservation form_retention knowledge_is_power scroll_adept'.split(' ').map((n) => [n, read(`feats/player_core/${n}`)]));
  const said = {};
  for (const [k, f] of Object.entries(UPPER)) {
    published.set(f['entry-id'], f);
    const r = wizard({ level: 10, more: [choice(7, `${CLASS}/wizard-feat-${f.feat.level}`, refOf(f))] });
    assert.deepEqual([r.marks, lines(r).filter((l) => l.includes("rules aren't read yet"))], [[], []], k);
    const print = f.feat.text.replace(/\s+/g, ' ');
    for (const q of lines(r).filter((l) => l.startsWith(`${f.name}: `)).flatMap((l) => [...l.matchAll(/"([^"]+)"/g)].map((m) => m[1]))) assert.ok(print.includes(q), `${k}: ${q}`);
    said[k] = (r.doc().json.stat_block.defense.automatic_abilities ?? []).find((a) => a.name === f.name)?.text;
    for (const s of said[k]?.split(/(?<=\.) /) ?? []) assert.ok(print.includes(s), `${k}: ${s}`);
  }
  assert.deepEqual(Object.keys(said).filter((k) => said[k]), ['irresistible_magic', 'split_slot', 'form_retention', 'scroll_adept']);
});

// The War Mage (Battlecry! p. 68, fc82.66), a Wizard's class archetype.
const MAGE = Object.fromEntries(Object.entries({ archetype: 'archetypes/battlecry/war_mage', dedication: 'feats/battlecry/war_mage_dedication', dressing: 'feats/battlecry/mages_field_dressing', reinforcement: 'feats/battlecry/shield_spell_reinforcement',
  siege: 'feats/battlecry/siege_ritualist', lore: 'feats/player_core/additional_lore', block: 'feats/player_core/shield_block', warrior: 'backgrounds/player_core/warrior', longsword: 'weapons/player_core/longsword' }).map(([k, p]) => [k, read(p)]));
for (const p of Object.values(MAGE)) published.set(p['entry-id'], p);
const ARCH = id(4);
const mage = ({ more = [], ...o } = {}) => wizard({ ...o, more: [choice(4, `${CLASS}/class-archetype`, refOf(MAGE.archetype)), ...more] });
const codes = (r) => r.marks.map((m) => [m.code, m.reason]);
const sword = { kind: 'equip', id: id(40), v: 1, params: { item: refOf(MAGE.longsword) } };

test('a War Mage: battle magic, Shield Block and armor for the bond, thesis and robes', () => {
  const at = (r) => ['armor.light', 'armor.medium', 'armor.heavy', 'armor.unarmored'].map((n) => r.n(`rank.${n}`)).join('');
  assert.deepEqual([1, 10, 11, 13, 20].map((level) => at(mage({ level }))), ['1101', '1101', '2202', '2202', '2202']);
  assert.deepEqual([1, 11, 13].map((level) => at(wizard({ level }))), ['0001', '0001', '0002']);
  const r = mage({ level: 13 });
  assert.deepEqual(codes(r), []);
  const { character } = r.doc().json;
  assert.deepEqual([character.subclasses.map((s) => s.subclass.name), character.class_archetype.replaced], [['School of Battle Magic'], ['Arcane Bond', 'Arcane Thesis', 'Defensive Robes']]);
  assert.deepEqual(character.feats.map((f) => f.feat.name).sort(), ['Additional Lore', 'Shield Block', 'War Mage Dedication']);
  assert.ok(!r.open.some((s) => /thesis|\/school$/.test(s)) && !autos(r).includes('Drain Bonded Item') && autos(r).includes('War Magic'));
  assert.ok(!lines(r).some((l) => /aren't read/.test(l)));
  const schema = JSON.parse(readFileSync(new URL('../schemas/lab-record-0.1.schema.json', import.meta.url), 'utf8'));
  assert.deepEqual(validate(schema.$defs.pf2e_character_section, character, schema), []);
  // The school's own slots, as any battle mage's.
  assert.deepEqual(character.spellcasting, wizard({ level: 13, school: SCHOOLS.school_of_battle_magic }).doc().json.character.spellcasting);
});

test('martial weapons count as simple ones, at whatever rank those are', () => {
  const rank = (make, level) => make({ level, more: [sword] }).n(`strikes.${id(40)}.melee.rank`);
  assert.deepEqual([rank(wizard, 1), rank(mage, 1), rank(mage, 10), rank(mage, 11)], [0, 1, 1, 2]);
  assert.equal(mage().n('rank.weapons.martial'), 0);
});

test('War Mage Dedication: Warfare Lore, and another Lore if a background or the class trained it', () => {
  const slot = `${ARCH}/dedication/lore`;
  const lore = (more, level = 2) => mage({ level, more });
  const warrior = choice(10, 'root/background', refOf(MAGE.warrior));
  const trained = choice(11, `${CLASS}/skills`, { value: 'warfare_lore' });
  for (const [more, open] of [[[], false], [[warrior], true], [[trained], true], [[warrior, trained], true]]) {
    const r = lore(more);
    assert.deepEqual([r.n('rank.skills.warfare_lore'), r.open.includes(slot)], [1, open]);
  }
  assert.ok(!lore([warrior], 1).open.includes(slot));
  assert.equal(lore([warrior], 3).n('rank.skills.warfare_lore'), 2, "Additional Lore's increases still come");
  const both = lore([warrior, choice(12, slot, { value: 'sailing_lore' })]);
  assert.deepEqual([both.n('rank.skills.sailing_lore'), both.open.includes(slot), both.marks], [1, false, []]);
  assert.deepEqual(codes(lore([choice(12, slot, { value: 'sailing_lore' })])).map(([c]) => c), ['over_count']);
  // Additional Lore for it from 1st level counts too (fc82.95), and the dedication gives no second one, whose increases would count twice.
  const early = (value, level) => lore([{ kind: 'give', id: id(13), v: 1, at: 1, params: { record: refOf(MAGE.lore) } }, choice(14, `${id(13)}/lore`, { value })], level);
  const had = early('warfare_lore', 3);
  assert.deepEqual([had.n('rank.skills.warfare_lore'), had.open.includes(slot), codes(had)], [2, true, [['given', undefined]]]);
  assert.equal(had.doc().json.character.feats.filter((f) => f.feat.name === 'Additional Lore').length, 1);
  const crossed = lore([{ kind: 'give', id: id(13), v: 1, at: 1, params: { record: refOf(MAGE.lore) } }, choice(14, `${id(13)}/lore`, { value: 'warfare_lore' }), { kind: 'cross', id: id(15), v: 1, params: { on: { app: id(13) } } }], 5);
  assert.deepEqual([crossed.n('rank.skills.warfare_lore'), codes(crossed).some(([c]) => c === 'not_distinct')], [2, false], 'its pick still counts, once');
  const other = early('sailing_lore', 3);
  assert.deepEqual([other.n('rank.skills.warfare_lore'), other.n('rank.skills.sailing_lore'), other.open.includes(slot), codes(other)], [2, 2, false, [['given', undefined]]]);
});

test('a War Mage\'s own answers are marked, its feats are read, and crossed out, the Wizard is as before', () => {
  assert.deepEqual(codes(mage({ school: SCHOOLS.school_of_mentalism })), [['off_list', 'War Mage gives School of Battle Magic']]);
  const four = mage({ level: 4, more: [MAGE.dressing, MAGE.reinforcement, MAGE.siege].map((f, i) => ({ kind: 'give', id: id(20 + i), v: 1, params: { record: refOf(f) } })) });
  assert.deepEqual([lines(four).filter((l) => /aren't read/.test(l)), lines(four).filter((l) => /^Siege Ritualist/.test(l)).length], [[], 3]);
  assert.deepEqual(withPrerequisites(mage({ level: 2 })).marks, []);
  const [plain, off] = [wizard({ level: 13, more: [sword] }), mage({ level: 13, more: [sword, { kind: 'cross', id: id(60), v: 1, params: { on: { app: ARCH } } }] })];
  const see = (r) => [r.doc().json.character.feats, r.doc().json.character.proficiencies, r.doc().json.character.spellcasting, autos(r), r.n(`strikes.${id(40)}.melee.rank`), r.open];
  assert.deepEqual(see(off), see(plain));
});

const LATER = Object.fromEntries('arcana_of_iron intimidating_spell shielding_formation spellshield secrets_of_steel battlefield_arcana'.split(' ').map((n) => [n, read(`feats/battlecry/${n}`)]));
for (const p of Object.values(LATER)) published.set(p['entry-id'], p);

test('a War Mage\'s later feats (Battlecry! pp. 68-69): weapon ranks, a bigger Bespell Strikes, a focus spell and the bond back (fc82.93)', () => {
  const gives = (make, level, ...feats) => make({ level, more: [sword, ...feats.map((f, i) => ({ kind: 'give', id: id(20 + i), v: 1, params: { record: refOf(f) } }))] });
  const all = gives(mage, 20, ...Object.values(LATER));
  assert.deepEqual(lines(all).filter((l) => /aren't read/.test(l)), []);
  // Arcana of Iron: trained in advanced weapons; with weapon expertise (11th), expert in martial and advanced.
  const ranks = (level, ...feats) => ['simple', 'martial', 'advanced'].map((w) => gives(mage, level, ...feats).n(`rank.weapons.${w}`)).join('');
  assert.deepEqual([ranks(10), ranks(11), ranks(10, LATER.arcana_of_iron), ranks(11, LATER.arcana_of_iron)], ['100', '200', '101', '222']);
  // Its 1d8 takes the place of Bespell Strikes' 1d6, and is nothing without it.
  const force = (...feats) => { const { graph } = gives(mage, 10, ...feats); return graph.view([{ situation: 'with Bespell Strikes' }]).explain(`strikes.${id(40)}.melee.damage`).formula.match(/\d+d\d+ force/g); };
  assert.deepEqual([force(FEATS.bespell_strikes), force(FEATS.bespell_strikes, LATER.arcana_of_iron), force(LATER.arcana_of_iron)], [['1d6 force'], ['1d8 force'], null]);
  const steel = gives(mage, 10, FEATS.bespell_strikes, LATER.secrets_of_steel);
  const crit = `strikes.${id(40)}.melee.critical_specialization`;
  assert.deepEqual([steel.n(crit), steel.graph.view([{ situation: 'with Bespell Strikes' }]).resolve(crit)], [0, 1]);
  // Shielding Formation: one more Focus Point, in a block beside the school's.
  const focus = (r) => r.doc().json.stat_block.offense.offensive_actions.filter((a) => a.spells?.focus_points).map(({ spells: x }) => [x.name, x.focus_points, x.spell_list.flatMap((l) => l.spells.map((e) => [e.name, e.links[0].aonid]))]);
  const school = focus(gives(mage, 8));
  assert.deepEqual(focus(gives(mage, 8, LATER.shielding_formation)), [['War Mage Focus Spells', school[0][1] + 1, [['shielding formation', 2489]]], [school[0][0], school[0][1] + 1, school[0][2]]]);
  // Spellshield gives back the bond the archetype took.
  assert.deepEqual([gives(mage, 8), gives(mage, 8, LATER.spellshield)].map((r) => autos(r).filter((n) => n === 'Drain Bonded Item').length), [0, 1]);
});

// The remastered runelord (Rival Academies p. 114, fc82.66), a Wizard's class archetype.
const RUNE = Object.fromEntries(Object.entries({ archetype: 'archetypes/rival_academies/runelord', dedication: 'feats/rival_academies/runelord_dedication', embed: 'feats/rival_academies/embed_aeon_stone', resonance: 'feats/rival_academies/aeon_resonance',
  glaive: 'weapons/player_core/glaive', trident: 'weapons/player_core/trident' }).map(([k, p]) => [k, read(p)]));
for (const p of Object.values(RUNE)) published.set(p['entry-id'], p);
const runelord = ({ more = [], sin = 'envy', ...o } = {}) => wizard({ ...o, more: [choice(4, `${CLASS}/class-archetype`, refOf(RUNE.archetype)), ...(sin ? [choice(7, `${ARCH}/school/sin`, { value: sin })] : []), ...more] });

test('a runelord: a sin for the thesis, with its own school spell, and the advanced one at 8th', () => {
  const r = runelord({ level: 8 });
  assert.deepEqual(withPrerequisites(r).marks, []);
  const { character } = r.doc().json;
  assert.deepEqual([character.subclasses.map((s) => s.subclass.name), character.class_archetype.replaced], [['School of Thassilonian Rune Magic'], ['Arcane Thesis']]);
  assert.deepEqual(character.feats.map((f) => f.feat.name).sort(), ['Advanced School Spell', 'Runelord Dedication']);
  assert.ok(autos(r).includes('Drain Bonded Item') && autos(r).includes('Anathema (Envy)') && autos(r).includes('Personal Rune') && autos(r).includes('Runelord Dedication'));
  assert.ok(!r.open.some((s) => /thesis|\/school$|\/sin$/.test(s)) && !lines(r).some((l) => /aren't read|Runelord|Thassilonian/.test(l)));
  assert.ok(r.graph.resolve('languages').some((e) => e.id === 'thassilonian' && e.name === 'Thassilonian'));
  const focus = (sin, level) => runelord({ level, sin }).graph.resolve('spells.focus').map((e) => e.name);
  assert.deepEqual([focus('envy', 7), focus('envy', 8), focus('wrath', 1), focus(undefined, 7).length], [['cutting eye'], ['cutting eye', 'personal runewell'], ['vengeful glare'], 1]);
  assert.deepEqual([focus(null, 7), focus(null, 8)], [[], ['personal runewell']]);
  assert.deepEqual([runelord({ level: 7 }).n('focus_points'), r.n('focus_points')], [1, 2]);
  assert.ok(runelord({ sin: null }).open.includes(`${ARCH}/school/sin`));
  const schema = JSON.parse(readFileSync(new URL('../schemas/lab-record-0.1.schema.json', import.meta.url), 'utf8'));
  assert.deepEqual(validate(schema.$defs.pf2e_character_section, character, schema), []);
});

test('a runelord\'s martial polearms and spears count as simple weapons; its feats are read; crossed out, the Wizard is as before', () => {
  const equip = (w) => ({ kind: 'equip', id: id(40), v: 1, params: { item: refOf(w) } });
  const rank = (make, w, level) => make({ level, more: [equip(w)] }).n(`strikes.${id(40)}.melee.rank`);
  assert.deepEqual([1, 10, 11].map((l) => rank(runelord, RUNE.glaive, l)), [1, 1, 2]);
  assert.deepEqual([rank(wizard, RUNE.glaive, 11), rank(runelord, MAGE.longsword, 11), rank(wizard, RUNE.trident, 11), rank(runelord, RUNE.trident, 11)], [0, 0, 0, 2]);
  const four = runelord({ level: 4, more: [RUNE.embed, RUNE.resonance].map((f, i) => ({ kind: 'give', id: id(20 + i), v: 1, params: { record: refOf(f) } })) });
  assert.deepEqual([lines(four).filter((l) => /aren't read/.test(l)), lines(four).filter((l) => /^Aeon Resonance/.test(l)).length], [[], 1]);
  assert.deepEqual(codes(runelord({ sin: null, school: SCHOOLS.school_of_mentalism })), [['off_list', 'Runelord gives School of Thassilonian Rune Magic']]);
  const cross = { kind: 'cross', id: id(60), v: 1, params: { on: { app: ARCH } } };
  const see = (r) => [r.doc().json.character.feats, r.doc().json.character.proficiencies, r.doc().json.character.spellcasting, r.graph.resolve('spells.focus'), r.graph.resolve('languages'), autos(r), r.n(`strikes.${id(40)}.melee.rank`), r.open];
  assert.deepEqual(see(runelord({ level: 13, more: [equip(RUNE.glaive), cross] })), see(wizard({ level: 13, more: [equip(RUNE.glaive)] })));
});

test('a runelord\'s later feats (Rival Academies pp. 116-117): the bonded weapon\'s critical specialization, and a slot for a curriculum spell (fc82.93)', () => {
  const feats = Object.fromEntries('rod_of_rule sinbladed_spell sin_reservoir sin_counterspell orichalcum_bond'.split(' ').map((n) => [n, read(`feats/rival_academies/${n}`)]));
  for (const p of Object.values(feats)) published.set(p['entry-id'], p);
  const gives = (level, list, more = []) => runelord({ level, more: [...list.map((f, i) => ({ kind: 'give', id: id(20 + i), v: 1, params: { record: refOf(f) } })), ...more] });
  assert.deepEqual(lines(gives(20, Object.values(feats))).filter((l) => /aren't read/.test(l)), []);
  // Rod of Rule: a polearm or a spear, under its switch.
  const crit = (w) => { const r = gives(6, [feats.rod_of_rule], [{ kind: 'equip', id: id(40), v: 1, params: { item: refOf(w) } }]); const n = `strikes.${id(40)}.melee.critical_specialization`; return [r.n(n), r.graph.view([{ situation: 'with your arcane bonded weapon' }]).resolve(n)]; };
  assert.deepEqual([RUNE.glaive, RUNE.trident, MAGE.longsword].map(crit), [[0, 1], [0, 1], [0, 0]]);
  // Sin Reservoir: up to two ranks below your highest, and the slot takes a curriculum spell. At 8th level (4th-rank spells), 2nd at most.
  const slot = (level, rank) => gives(level, [feats.sin_reservoir], [choice(21, `${id(20)}/slot`, { value: `rank_${rank}` })]);
  const slots = (r, rank) => r.n(`spellcasting.wizard.curriculum_slots.${rank}`);
  assert.deepEqual([slots(gives(8, [feats.sin_reservoir]), 2), slots(slot(8, 2), 2), slots(slot(8, 2), 1)], [1, 2, 1]);
  assert.deepEqual([[8, 2], [8, 3], [9, 3], [18, 7], [18, 8], [19, 8]].map(([l, k]) => codes(slot(l, k)).filter(([c]) => c !== 'given').length), [0, 1, 0, 0, 1, 0]);
});
