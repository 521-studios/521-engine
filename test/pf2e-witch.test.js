// The Witch (Player Core p. 178) and every published patron (fc82.58), as pf2e-cleric.test.js. Every patron comes from print.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Registry, build } from '../src/index.js';
import { MODULES } from '../pf2e/modules.js';
import { entryId, mergeOverlay, overlayFor, ownRecord, printedRules, shippedRecords, spellId } from '../pf2e/records.js';
import { characterDocument } from '../pf2e/character.js';
import { withPrerequisites } from '../pf2e/prerequisites.js';
import { validate } from './helpers/json-schema.js';
import { COMMON_LANGUAGES, SKILL_ATTRIBUTES } from '../pf2e/rules.js';

const read = (p) => JSON.parse(readFileSync(new URL(`./fixtures/character/published/${p}.json`, import.meta.url), 'utf8'));
const schema = JSON.parse(readFileSync(new URL('../schemas/lab-record-0.1.schema.json', import.meta.url), 'utf8'));
const WITCH = read('classes/player_core/witch');
const PATRONS = Object.fromEntries(Object.entries({
  player_core: 'faiths_flamekeeper silence_in_snow spinner_of_threads starless_shadow the_inscribed_one the_resentment wilding_steward',
  howl_of_the_wild: 'devourer_of_decay ripple_in_the_deep whisper_of_wings',
  divine_mysteries: 'baba_yaga choir_politic mosquito_witch paradox_of_opposites the_unseen_broker', rival_academies: 'cobyslarni',
  advanced_players_guide: 'curse fate fervor night rune wild winter', dark_archive: 'pacts', legends: 'baba_yaga', monsters_of_myth: 'mosquito_witch',
}).flatMap(([book, names]) => names.split(' ').map((n) => [`${book}/${n}`, read(`subclasses/${book}/${n}`)])));
const [SHADOW, STEWARD, FLAME, INSCRIBED, SNOW, RESENTMENT] = ['starless_shadow', 'wilding_steward', 'faiths_flamekeeper', 'the_inscribed_one', 'silence_in_snow', 'the_resentment'].map((n) => PATRONS[`player_core/${n}`]);
const SPELL = Object.fromEntries('bane fear heal shield detect_magic mist soothe'.split(' ').map((n) => [n, read(`spells/player_core/${n}`)]));
const FEAT = Object.fromEntries('basic_lesson cackle cauldron witchs_armaments familiars_language rites_of_convocation sympathetic_strike'.split(' ').map((n) => [n, read(`feats/player_core/${n}`)]));
const SENESCHAL = read('archetypes/war_of_immortals/seneschal');
const CHARGE = ['feats/war_of_immortals/seneschal_witch_dedication', 'feats/player_core/witchs_charge', 'feats/war_of_immortals/seneschal_spell', 'feats/war_of_immortals/patrons_glamour'].map(read);
const LATER = Object.fromEntries('multifaceted_will spiritual_secret watcher_on_the_wall patrons_whisper unstable_patronage patron_reborn'.split(' ').map((n) => [n, read(`feats/war_of_immortals/${n}`)]));
const HOWL = ['portents_of_the_haruspex', 'scatter_swarm'].map((n) => read(`feats/howl_of_the_wild/${n}`));
const OLDER = Object.fromEntries('basic_lesson cackle cauldron eldritch_nails familiars_language improved_familiar_witch living_hair rites_of_convocation wortwitch cantrip_expansion enhanced_familiar counterspell conceal_spell reach_spell widen_spell'.split(' ').map((n) => [n, read(`feats/advanced_players_guide/${n}`)]));
OLDER.tresses = read('feats/pathfinder_166_despair_on_danger_island/syu_tak-nwas_skillful_tresses');
const published = new Map([WITCH, SENESCHAL, ...CHARGE, ...Object.values(LATER), ...Object.values(FEAT), ...Object.values(OLDER), ...HOWL, read('weapons/player_core/fist'), ...Object.values(PATRONS), ...Object.values(SPELL)].map((p) => [p['entry-id'], p]));
const REGISTRY = new Registry();
for (const [hash, fn] of Object.entries(MODULES)) REGISTRY.addModule(hash, fn);
const LISTS = { skills: Object.keys(SKILL_ATTRIBUTES), languages: COMMON_LANGUAGES };
const ROOT = overlayFor({ id: 'pf2e:rules:character' });
const refOf = (p) => ({ name: p.name, entry_id: p['entry-id'], game_id: p['game-id'], version: '1.0', book: p.sources[0].name, page: p.sources[0].page });
const recordFor = (ref) => (ref.id === ROOT.id ? ROOT : published.has(ref.entry_id) ? mergeOverlay(published.get(ref.entry_id), overlayFor(ref)) : ownRecord(ref));
const id = (n) => `01JG4ZH000000000000000${String(n).padStart(4, '0')}`;
const [CLASS, PATRON] = [id(2), id(3)];

// Slots under the class: 'familiar/familiar-1'. patron is the third step.
function witch(patron, { level = 1, more = [], steps = [] } = {}) {
  const picks = [['root/level', { number: level }], ['root/class', WITCH], patron ? [`${CLASS}/patron/patron`, patron] : ['root/boosts-1', { value: 'str' }], ...more];
  const r = build(ROOT, [...picks.map(([slot, p], i) => ({ kind: 'choice', id: id(i + 1), v: 1, params: { slot, pick: p.sources ? refOf(p) : p } })), ...steps], recordFor, { registry: REGISTRY, lists: LISTS });
  return Object.assign(r, { n: (x) => r.graph.resolve(x), doc: () => characterDocument(r, { name: 'X' }) });
}
// A copy of a spell with other traits, on the records.
function made(p, name, traits, rest) {
  const copy = { ...JSON.parse(JSON.stringify(p)), name, 'entry-id': `made:${name}` };
  Object.assign(copy.spell, { traits: traits.map((t) => ({ name: t })), ...rest });
  published.set(copy['entry-id'], copy);
  return copy;
}
const lines = (r) => r.not_encoded.flatMap((x) => x.rules);
const codes = (r) => r.marks.map((m) => [m.code, m.reason]);
const held = (r, list) => (r.held[`spellcasting.witch.${list}`] ?? []);
const autos = (r) => Object.fromEntries((r.doc().json.stat_block.defense.automatic_abilities ?? []).map((a) => [a.name, a.text]));
const blocks = (r) => (r.doc().json.stat_block.offense.offensive_actions ?? []).filter((a) => a.offensive_action_type === 'spells');
const rare = (p) => (p.subclass.traits ?? []).some((t) => t.name === 'Rare');

test('the class: every named feature is granted at its printed level, and print leaves no line unread', () => {
  const rules = printedRules(WITCH);
  const { grants, encodes } = overlayFor({ entry_id: WITCH['entry-id'] });
  const named = rules.features.map((f) => [f.name.toLowerCase(), f.level]).filter(([n]) => n !== 'familiar ability');
  assert.deepEqual(grants.map((g) => [g.feature, g.level]).sort(), named.sort());
  for (const g of grants) assert.ok(WITCH.class.features.some((f) => f.name === ownRecord(g.ref).feature && f.level === g.level), g.id);
  assert.deepEqual([...rules.not_encoded, ...rules.features.filter((f) => f.name === 'Familiar ability').map((f) => `${f.name} (level ${f.level})`)], encodes);
  assert.equal(recordFor(refOf(WITCH)).not_encoded, undefined);
  const quoted = ownRecord({ id: 'pf2e:class-feature:witch:familiar' }).not_encoded.map((l) => /"(.*)"/.exec(l)[1]);
  for (const q of [...quoted, 'you can use only one hex each turn, and any attempts to use a second hex on that turn fail and the actions are lost.']) assert.ok(JSON.stringify(WITCH.class.features).includes(q), q);
});

test('ranks at each level that raises one, and the spell attack, DC and slots with them', () => {
  const NODES = ['perception', 'saves.fortitude', 'saves.reflex', 'saves.will', 'weapons.simple', 'weapons.unarmed', 'weapons.martial', 'armor.unarmored', 'armor.light', 'spellcasting.witch'];
  const at = Object.fromEntries([1, 5, 7, 9, 11, 13, 15, 17, 19].map((level) => { const r = witch(FLAME, { level }); return [level, NODES.map((x) => r.n(`rank.${x}`)).join('')]; }));
  assert.deepEqual(at, { 1: '1112110101', 5: '1212110101', 7: '1212110102', 9: '1222110102', 11: '2222220102', 13: '2222220202', 15: '2222220203', 17: '2223220203', 19: '2223220204' });
  assert.deepEqual(witch(FLAME, { level: 17 }).held['degrees.saves.will'].map((e) => [e.from, e.to]), [['success', 'critical_success']]);
  assert.deepEqual([12, 13].map((level) => witch(FLAME, { level }).n('weapon_specialization')), [0, 1]);
  const [one, five, last] = [1, 5, 19].map((level) => witch(FLAME, { level }).doc().json.character.spellcasting[0]);
  assert.deepEqual([one.tradition, one.type, one.attribute, one.attack, one.dc, one.cantrips, one.slots], ['divine', 'prepared', 'int', 4, 14, 5, { 1: 2 }]);
  assert.deepEqual([five.slots, last.slots[9], last.slots[10]], [{ 1: 3, 2: 3, 3: 2 }, 3, 1]);
  assert.ok(autos(witch(FLAME, { level: 19 }))["Patron's Gift"].includes("you can't use 10th-rank slots"));
});

test('every published patron at 1st and 20th level: tradition, skill, hex cantrip, spell and familiar ability are print\'s', () => {
  assert.equal(Object.keys(PATRONS).length, 26);
  const sent = { fear: 1524, 'share lore': 2363, 'spirit object': 2437, 'pact broker': 2436 }; // remastered ones print links to legacy
  for (const [k, p] of Object.entries(PATRONS)) for (const level of [1, 20]) {
    const at = `${k} ${level}`;
    const r = witch(p, { level });
    const part = (n) => p.subclass.sections.find((x) => (n instanceof RegExp ? n.test(x.name) : x.name === n));
    // Rare is the GM's to allow; nothing else is marked.
    assert.deepEqual(r.marks.map((m) => m.code), rare(p) ? ['off_list'] : [], at);
    assert.ok(r.marks.every((m) => m.kind === 'ask'), at);
    const tradition = part('Spell List').text;
    assert.deepEqual(held(r, 'tradition').map((e) => e.id), [tradition], at);
    const skill = part('Patron Skill').text.toLowerCase();
    assert.deepEqual(['rank.skills', 'skills.class_trains', 'class.witch.trains'].map((n) => r.n(`${n}.${skill}`)), [1, 1, 1], at);
    assert.equal(r.n(`class.${CLASS}.skill_slots`), 4, at); // 3 and Intelligence +1
    // The hex cantrip and the spells, by the links of the sections they're printed in: the first is the hex.
    const links = p.subclass.sections.flatMap((x) => x.links ?? []).filter((l) => l['game-obj'] === 'Spells').map((l) => [l.name, p.edition === 'remastered' ? sent[l.name] ?? l.aonid : l.aonid]);
    const [hex, ...spells] = links;
    assert.deepEqual(r.held['spells.focus'].map((e) => [e.name, e.aonid, e.cantrip, e.block]), [[...hex, true, 'Witch Hexes']], at);
    assert.equal(r.n('focus_points'), 0, at);
    const slot = `${PATRON}/lesson-spell`;
    const ids = spells.map(([n]) => spellId(n));
    assert.deepEqual(held(r, 'learned').map((e) => [e.id, e.aonid, e.level]), spells.length === 1 ? [[ids[0], spells[0][1], 1]] : [], at);
    assert.equal(r.open.includes(slot), spells.length === 2, at);
    if (spells.length === 2) ids.forEach((value, i) => {
      const picked = witch(p, { level, more: [[slot, { value }]] });
      assert.deepEqual([codes(picked), held(picked, 'learned').map((e) => [e.id, e.aonid])], [[], [[value, spells[i][1]]]], at);
    });
    // Only a remastered patron has a familiar ability.
    const familiar = part(/^Familiar of /);
    assert.equal(familiar !== undefined, p.edition === 'remastered', at);
    const fixed = r.doc().json.character.familiar.abilities.filter((a) => a.kind === 'fixed' && !['Pet', 'Communication'].includes(a.name)).map((a) => [a.name, a.text]);
    assert.deepEqual(fixed, familiar ? [[familiar.name, familiar.text]] : [], at);
    assert.deepEqual(lines(r).filter((l) => l.startsWith(`${p.name}: `)).length, k === 'legends/baba_yaga' ? 3 : 0, at);
    assert.ok(!lines(r).some((l) => l.includes("rules aren't read yet")), at);
    const { json, skipped } = r.doc();
    assert.deepEqual([skipped, json.character.spellcasting[0].tradition, json.character.subclasses[0].kind], [undefined, tradition, 'patron'], at);
    assert.deepEqual(validate(schema.$defs.pf2e_character_section, json.character, schema), [], at);
  }
});

test('the wordings that differ: "the hex" with no "cantrip", "You learn", and links to the legacy spell', () => {
  const hexes = (p) => witch(p).held['spells.focus'].map((e) => e.name);
  assert.deepEqual([hexes(INSCRIBED), hexes(SNOW)], [['discern secrets'], ['clinging ice']]);
  const [fear] = held(witch(SHADOW), 'learned');
  assert.deepEqual([fear.id, fear.name, fear.aonid], [spellId(SPELL.fear.name), SPELL.fear.name, SPELL.fear.aonid]);
});

test('a patron that prints less, or something else, says so and never throws', () => {
  const patron = (sections, rest) => printedRules({ name: 'Odd', type: 'subclass', subclass: { class: 'Witch', kind: 'Patron', sections, ...rest } });
  const link = (name, aonid) => ({ name, aonid, 'game-obj': 'Spells' });
  const lesson = (text, links) => patron([{ name: 'Lesson of Odds', text, links }]);
  assert.ok(patron([{ name: 'Spell List', text: 'constructor' }]).not_encoded.includes('Odd: Spell List: "constructor" Not on the sheet'));
  assert.ok(patron([{ name: 'Patron Skill', text: 'constructor' }]).not_encoded.includes('Odd: Patron Skill: "constructor" Not on the sheet'));
  const more = lesson('You gain the *a* hex cantrip and your familiar learns *b*. You also gain *c*.', [link('a', 1), link('b', 2)]);
  assert.ok(more.not_encoded.includes('Odd: the spell your familiar learns: "*b*. You also gain *c*." Not on the sheet'), 'a sentence more is quoted, not lost');
  assert.ok(lesson('You gain the *a* hex cantrip and your familiar learns *b*.', [link('a', 1)]).not_encoded.includes('Odd: b has no link. Not on the sheet'));
  const early = lesson('Your patron is cruel. You also gain +1 AC. You gain the *a* hex cantrip and your familiar learns *b*.', [link('a', 1), link('b', 2)]).not_encoded;
  assert.deepEqual(early.filter((l) => /AC|cruel/.test(l)), ['Odd: "You also gain +1 AC." Not on the sheet']);
  assert.ok(patron([{ name: 'Spell List', text: 'occult' }, { text: 'You gain +1 AC.' }]).not_encoded.includes('Odd: "You gain +1 AC." Not on the sheet'));
  const half = lesson('You gain the *a* hex cantrip and your familiar learns your choice of *b* or *c*.', [link('a', 1), link('b', 2)]);
  assert.deepEqual([half.choices.map((c) => c.options.map((o) => o.id)), half.effects.map((e) => e.target)], [[['spell_b']], ['spells.focus']], 'still a pick');
  assert.ok(patron([{ name: 'Notes', text: 'x' }]).not_encoded.some((l) => /its spell list, skill, hex cantrip, spell for your familiar can't be read/.test(l)));
  for (const x of [undefined, 3, [], [null, 3], [{ name: 'Lesson of Odds' }], [{ name: 'Lesson of Odds', text: 4, links: 'x' }], [{ name: 'Granted Spell', text: '*b*', links: [null] }]]) assert.deepEqual(patron(x).effects, []);
  const bare = mergeOverlay({ name: 'Bare', type: 'subclass', 'entry-id': 'x', subclass: { class: 'Witch', kind: 'Patron' } }, null);
  assert.deepEqual(bare.not_encoded, ["Bare: its rules aren't read yet"]);
});

test('the patron\'s skill is a class skill: one you had already gives another pick', () => {
  const trained = { kind: 'give', id: id(60), v: 1, params: { record: { json: { name: 'Mine', effects: [{ target: 'skills.before_class.occultism', op: 'rank', value: 1 }] } } } };
  assert.deepEqual([witch(SHADOW, { steps: [trained] }), witch(FLAME, { steps: [trained] })].map((r) => r.n(`class.${CLASS}.skill_slots`)), [5, 4]);
});

test('the spells the familiar learns: of the patron\'s tradition, none before a patron, and what each level opens', () => {
  const kinds = (patron, slot, spell) => witch(patron, { more: [[`${CLASS}/familiar/${slot}`, spell]] }).marks.map((m) => m.kind);
  const pick = (patron, slot, spell, level = 1) => codes(witch(patron, { level, more: [[`${CLASS}/familiar/${slot}`, spell]] }));
  assert.deepEqual([pick(FLAME, 'familiar-1', SPELL.bane), pick(SHADOW, 'familiar-1', SPELL.heal).map(([c]) => c)], [[], ['off_list']]);
  assert.deepEqual(pick(undefined, 'familiar-1', SPELL.bane), [['off_list', 'choose a patron first']]);
  assert.deepEqual([pick(FLAME, 'familiar-cantrips', SPELL.shield), pick(FLAME, 'familiar-cantrips', SPELL.bane).map(([c]) => c), pick(FLAME, 'learned', SPELL.bane)], [[], ['off_list'], []]);
  const rare = made(SPELL.bane, 'Rare Bane', ['Uncommon', 'Divine']);
  const focus = made(SPELL.bane, 'Focus Bane', ['Divine'], { spell_type: 'focus' });
  assert.deepEqual([kinds(FLAME, 'familiar-1', rare), kinds(FLAME, 'learned', rare), kinds(FLAME, 'learned', focus)], [['ask'], [], ['rule']]);
  assert.ok(!witch(FLAME).open.includes(`${CLASS}/familiar/learned`), 'Learn a Spell is never waiting');
  const both = witch(FLAME, { more: [SPELL.bane, SPELL.heal].map((s) => [`${CLASS}/familiar/learned`, s]) });
  assert.deepEqual(codes(both), [], 'and has no limit');
  // The patron's own, taken again.
  assert.deepEqual(pick(SHADOW, 'familiar-1', SPELL.fear).map(([c]) => c), ['repeated']);
  const choices = ownRecord({ id: 'pf2e:class-feature:witch:familiar' }).choices.filter((c) => c.count);
  assert.equal(choices.reduce((n, c) => n + c.count, 0), 10 + 5 + 2 * 19);
  assert.deepEqual(choices.filter((c) => c.level > 1).map((c) => c.from.level.max), Array.from({ length: 19 }, (_, i) => Math.ceil((i + 2) / 2)));
});

test('prepared spells: from what the familiar knows, the patron\'s too, in a block of the patron\'s tradition', () => {
  const at = (slot, value) => [`${CLASS}/${slot}`, value];
  const r = witch(SHADOW, { more: [at('familiar/familiar-cantrips', SPELL.detect_magic), at('witch-spellcasting/prepare-1', { value: 'spell_fear' }), at('witch-spellcasting/prepare-cantrips', { value: 'spell_detect_magic' }), at('hexes/hex', { value: 'phase_familiar' })] });
  assert.deepEqual(codes(r), []);
  const [prepared, hexes] = blocks(r).map((b) => b.spells);
  assert.deepEqual([prepared.name, prepared.spell_tradition, prepared.spell_attack, prepared.spell_list.map((l) => [l.level_text, l.spells.map((s) => s.name)])], ['Occult Prepared Spells', 'Occult', 4, [['1st', ['fear']], ['(1st)', ['detect magic']]]]);
  assert.deepEqual([hexes.name, hexes.spell_type, hexes.spell_tradition, hexes.focus_points, hexes.spell_list.map((l) => [l.cantrips, l.spells.map((s) => s.name)])], ['Witch Hexes', 'Witch Hexes', 'Occult', 1, [[undefined, ['phase familiar']], [true, ['shroud of night']]]]);
  assert.deepEqual(codes(witch(SHADOW, { more: [at('witch-spellcasting/prepare-1', { value: 'spell_soothe' })] })).map(([c]) => c), ['off_list']);
  // A cantrip in a slot, a spell among the cantrips, and a 2nd-rank spell in a 1st-rank slot.
  const wrong = (slot, spell, level = 3) => codes(witch(SHADOW, { level, more: [at('familiar/learned', spell), at(`witch-spellcasting/${slot}`, { value: spellId(spell.name) })] })).map(([c]) => c);
  const second = made(SPELL.fear, 'Second', ['Occult'], { rank: 2 });
  assert.deepEqual([wrong('prepare-1', SPELL.detect_magic), wrong('prepare-cantrips', SPELL.soothe), wrong('prepare-1', second), wrong('prepare-2', second)], [['off_list'], ['off_list'], ['off_list'], []]);
  const hexAt = (value) => witch(SHADOW, { more: [at('hexes/hex', { value })] }).held['spells.focus'].find((e) => !e.cantrip).aonid;
  assert.deepEqual([hexAt('patrons_puppet'), hexAt('phase_familiar')], [1882, 1884]);
  assert.ok(autos(r).Hexes.startsWith('You can use only one hex each turn'));
});

test('crossing out the patron takes its tradition, hex and spell; two patrons of two traditions name none', () => {
  const gone = witch(SHADOW, { steps: [{ kind: 'cross', id: id(40), v: 1, params: { on: { app: PATRON } } }] });
  assert.deepEqual([held(gone, 'tradition'), held(gone, 'learned'), gone.held['spells.focus'] ?? [], gone.doc().json.character.spellcasting[0].tradition], [[], [], [], undefined]);
  const both = witch(SHADOW, { steps: [{ kind: 'give', id: id(41), v: 1, params: { record: refOf(FLAME) } }] });
  assert.deepEqual([held(both, 'tradition').map((e) => e.id).sort(), both.doc().json.character.spellcasting[0].tradition], [['divine', 'occult'], undefined]);
});

// Feats, 1st to 4th level (PR 2). A Witch has no class feat at 1st; the first is at 2nd. picks: the feat's own slots.
const feat = (level, f, picks = {}, more = [], patron = SHADOW) => witch(patron, { level: Math.max(level, 2), more: [[`${CLASS}/witch-feat-${level}`, f], ...Object.entries(picks).map(([c, value]) => [`${id(4)}/${c}`, { value }]), ...more] });
// Print's own records of what the feats give, as entries: [id, name, aonid].
const OF = (n, hex) => { const p = read(`spells/player_core/${n}`); return hex ? [`witch:${n}`, p.name.toLowerCase(), p.aonid] : [spellId(p.name), p.name, p.aonid]; };
const has = (r, list, want) => assert.deepEqual(entries(r.held[list]).filter(([, , a]) => a === want[2]), [want]);
const entries = (list) => (list ?? []).map((e) => [e.id, e.name, e.aonid]);
const hexBlock = (r) => blocks(r).filter((b) => /hex/i.test(b.name)).map((b) => b.spells.spell_list.flatMap((l) => l.spells.map((x) => x.name)));
const hexes = (r) => (r.held['spells.focus'] ?? []).map((e) => e.aonid).sort();

test('every Witch feat is taken with no mark, and quotes print', () => {
  for (const f of [...Object.values(FEAT), ...HOWL, ...Object.values(OLDER).filter((x) => x !== OLDER.tresses)]) {
    const r = feat(f.feat.level > 2 ? 4 : 2, f);
    assert.deepEqual(codes(witch(SHADOW, { level: 4, more: [[`${CLASS}/witch-feat-${f.feat.level > 2 ? 4 : 2}`, f]] })), [], f.name);
    assert.ok(r.doc().json, f.name);
    for (const l of mergeOverlay(f, overlayFor(refOf(f)) ?? undefined).not_encoded ?? []) for (const [, q] of l.matchAll(/"([^"]+)"/g)) assert.ok(f.feat.text.includes(q), `${f.name}: ${q}`);
  }
});

test('Cackle: the hex, and a second Focus Point', () => {
  const r = feat(2, FEAT.cackle);
  has(r, 'spells.focus', OF('cackle', true));
  const [names, ...others] = hexBlock(r);
  assert.ok(names.includes('cackle') && names.length === 2 && !others.length, 'in the one block with the patron\'s hex');
  assert.equal(r.n('focus_points') - witch(SHADOW, { level: 2 }).n('focus_points'), 1);
});

test('Basic Lesson: each lesson gives its hex and its spell, whatever the tradition; the Elements has a pick', () => {
  const LESSONS = { dreams: ['veil_of_dreams', 'sleep'], life: ['life_boost', 'spirit_link'], protection: ['blood_ward', 'mystic_armor'], vengeance: ['needle_of_vengeance', 'phantom_pain'] };
  const added = (r) => held(r, 'learned').map((e) => [e.id, e.aonid, e.level]).filter(([, a]) => a !== 1524);
  const before = hexes(witch(SHADOW, { level: 2 }));
  for (const [lesson, [hex, taught]] of Object.entries(LESSONS)) for (const patron of [SHADOW, FLAME]) {
    const r = feat(2, FEAT.basic_lesson, { lesson }, [], patron);
    has(r, 'spells.focus', OF(hex, true));
    has(r, 'spellcasting.witch.learned', OF(taught));
    assert.ok(held(r, 'learned').every((e) => e.level === 1), lesson);
    assert.equal(hexBlock(r).length, 1, lesson);
    assert.deepEqual([codes(r), r.open.filter((s) => s.startsWith(id(4)))], [[], []], lesson);
  }
  const r = feat(2, FEAT.basic_lesson, { lesson: 'elements' });
  has(r, 'spells.focus', OF('elemental_betrayal', true));
  assert.deepEqual([hexes(r).length - before.length, added(r), r.open.filter((s) => s.startsWith(id(4)))], [1, [], [`${id(4)}/element-spell`]]);
  for (const n of ['breathe_fire', 'gust_of_wind', 'hydraulic_push', 'pummeling_rubble']) {
    const picked = feat(2, FEAT.basic_lesson, { lesson: 'elements', 'element-spell': `spell_${n}` });
    has(picked, 'spellcasting.witch.learned', OF(n));
    assert.deepEqual([added(picked).length, codes(picked)], [1, []], n);
  }
  assert.deepEqual(codes(feat(2, FEAT.basic_lesson, { lesson: 'life', 'element-spell': 'spell_breathe_fire' })).map(([c]) => c), ['over_count'], 'only the Elements has one');
});

test('a legacy patron and a lesson that teach one spell, in two editions: one entry, already_has, and no fault', () => {
  for (const [patron, picks, spell] of [['night', { lesson: 'dreams' }, 'spell_sleep'], ['winter', { lesson: 'elements', 'element-spell': 'spell_gust_of_wind' }, 'spell_gust_of_wind']]) {
    const r = feat(2, FEAT.basic_lesson, picks, [], PATRONS[`advanced_players_guide/${patron}`]);
    assert.equal(held(r, 'learned').filter((e) => e.id === spell).length, 1, patron);
    assert.deepEqual(r.marks.filter((m) => m.code !== 'given').map((m) => [m.code, m.kind === 'fault']), [['already_has', false]], patron);
  }
});

test('Witch\'s Armaments: print\'s attack for the one picked, a different one each time', () => {
  const strikes = (r) => r.doc().json.stat_block.offense.offensive_actions.filter((a) => a.offensive_action_type === 'attack').map((a) => a.attack).map((a) => [a.weapon, a.damage[0].formula, a.damage[0].damage_type, (a.traits ?? []).map((t) => t.name).sort()]).filter(([w]) => w !== 'fist');
  const PRINT = { eldritch_nails: ['nails', '1d6', 'slashing', ['Agile', 'Unarmed']], iron_teeth: ['jaws', '1d8', 'piercing', []], living_hair: ['hair', '1d4', 'bludgeoning', ['Agile', 'Disarm', 'Finesse', 'Trip', 'Unarmed']] };
  for (const [armament, want] of Object.entries(PRINT)) assert.deepEqual(strikes(feat(2, FEAT.witchs_armaments, { armament })), [want], armament);
  for (const [name, die, type, traits] of Object.values(PRINT)) for (const x of [name, die, type, ...traits.map((t) => (name === 'jaws' ? '' : t.toLowerCase()))]) assert.ok(FEAT.witchs_armaments.feat.text.includes(x), x);
  for (const a of ['eldritch_nails', 'iron_teeth', 'living_hair']) {
    const { stat_block: { statistics, offense } } = ownRecord({ id: `pf2e:witchs-armament:${a}` }).json;
    assert.deepEqual([statistics.category, offense.weapon_modes[0].weapon_group.name], ['Unarmed', 'Brawling'], a);
  }
  assert.deepEqual(strikes(feat(2, FEAT.witchs_armaments)), [], 'none until one is picked');
  const two = (second) => witch(SHADOW, { level: 4, more: [[`${CLASS}/witch-feat-2`, FEAT.witchs_armaments], [`${id(4)}/armament`, { value: 'iron_teeth' }], [`${CLASS}/witch-feat-4`, FEAT.witchs_armaments], [`${id(6)}/armament`, { value: second }]] });
  assert.deepEqual([strikes(two('living_hair')).map(([w]) => w).sort(), codes(two('living_hair'))], [['hair', 'jaws'], []]);
  assert.deepEqual([strikes(two('iron_teeth')).map(([w]) => w), codes(two('iron_teeth')).map(([c]) => c)], [['jaws'], ['not_distinct']], 'the same one twice is one attack');
  assert.ok(Object.values(two('iron_teeth').doc().paths).some((x) => String(x.node).startsWith(`strikes.${id(4)}/iron-teeth.`)), 'the first one\'s');
});

// The Advanced Player's Guide's (fc82.59).
test('the older Basic Lesson and Cackle give the older hexes and spells; Lesson of Calamity asks the GM in both', () => {
  const FOCUS = { dreams: [808, 'spell_sleep', 288], life: [799, 'spell_spirit_link', 302], protection: [791, 'spell_mage_armor', 176], vengeance: [801, 'spell_phantom_pain', 220], calamity: [854, 'spell_ill_omen', 696] };
  const taught = (r) => held(r, 'learned').map((e) => [e.id, e.aonid]);
  for (const [lesson, [hex, spell, aonid]] of Object.entries(FOCUS)) {
    const r = feat(2, OLDER.basic_lesson, { lesson });
    assert.ok(hexes(r).includes(hex), lesson);
    assert.ok(taught(r).some(([i, a]) => i === spell && a === aonid), lesson);
    assert.deepEqual(r.marks.map((m) => [m.code, m.kind, m.reason]), lesson === 'calamity' ? [['off_list', 'ask', 'needs access, ask your GM: uncommon']] : [], lesson);
  }
  for (const [n, aonid] of [['burning_hands', 30], ['air_bubble', 5], ['hydraulic_push', 154], ['pummeling_rubble', 708]]) {
    const r = feat(2, OLDER.basic_lesson, { lesson: 'elements', 'element-spell': `spell_${n}` });
    assert.ok(hexes(r).includes(797) && taught(r).some(([i, a]) => i === `spell_${n}` && a === aonid), n);
    assert.deepEqual(codes(r), [], n);
  }
  const now = feat(2, FEAT.basic_lesson, { lesson: 'calamity' });
  assert.deepEqual([hexes(now).includes(854), taught(now).some(([i, a]) => i === 'spell_ill_omen' && a === 1566), now.marks.map((m) => m.kind)], [true, true, ['ask']]);
  assert.ok(hexes(feat(2, OLDER.cackle)).includes(792));
});

test('the older Living Hair, Eldritch Nails, Enhanced Familiar and Cantrip Expansion', () => {
  const strikes = (r) => r.doc().json.stat_block.offense.offensive_actions.filter((a) => a.offensive_action_type === 'attack').map((a) => [a.attack.weapon, a.attack.damage[0].formula, a.attack.damage[0].damage_type]).filter(([w]) => w !== 'fist');
  assert.deepEqual(strikes(feat(2, OLDER.living_hair)), [['hair', '1d4', 'bludgeoning']]);
  assert.deepEqual(strikes(feat(4, OLDER.eldritch_nails)), [['nails', '1d6', 'slashing']]);
  const plain = witch(SHADOW, { level: 2 });
  assert.equal(feat(2, OLDER.enhanced_familiar).n('familiar.abilities') - plain.n('familiar.abilities'), 2);
  assert.equal(feat(2, OLDER.cantrip_expansion).n('spellcasting.witch.cantrips') - plain.n('spellcasting.witch.cantrips'), 2);
});

test('Improved Familiar: a specific familiar needs two abilities fewer; Wortwitch: the familiar is a leshy', () => {
  const refTo = (name) => shippedRecords().find((r) => r.id === `pf2e:specific-familiar:${name}`).ref;
  const AT = `${CLASS}/familiar/familiar`;
  const pick = (level, name, f) => withPrerequisites(witch(SHADOW, { level, more: [[`${AT}/specific`, refTo(name)], ...(f ? [[`${CLASS}/witch-feat-4`, f]] : [])] }));
  const short = (r) => r.marks.some((m) => m.code === 'prerequisite');
  // 3 abilities at 4th level; an imp needs 8, a spellslime 4 and a poppet 1.
  assert.deepEqual([short(pick(4, 'spellslime')), short(pick(4, 'spellslime', OLDER.improved_familiar_witch)), short(pick(4, 'imp', OLDER.improved_familiar_witch))], [true, false, true]);
  const left = (r) => r.doc().json.character.familiar.abilities_per_day;
  assert.deepEqual([left(pick(4, 'spellslime', OLDER.improved_familiar_witch)), left(pick(4, 'poppet')), left(pick(4, 'poppet', OLDER.improved_familiar_witch))], [1, 2, 3]);
  assert.equal(left(witch(SHADOW, { level: 4, more: [[`${CLASS}/witch-feat-4`, OLDER.improved_familiar_witch]] })), 3, 'and nothing for an ordinary one');
  const plant = shippedRecords().find((r) => r.id === 'pf2e:familiar-ability:plant').ref;
  const wort = feat(2, OLDER.wortwitch, {}, [[`${id(4)}/body`, plant]]);
  const f = wort.doc().json.character.familiar;
  assert.deepEqual([codes(wort), f.abilities_per_day, f.abilities.some((a) => a.name === 'Plant' && a.kind === 'fixed'), f.traits.map((t) => t.name)], [[], 3, true, ['Minion', 'Plant']]);
  // "This leshy replaces your previous familiar": one or the other.
  const both = feat(2, OLDER.wortwitch, {}, [[`${id(4)}/body`, plant], [`${AT}/specific`, refTo('poppet')]]);
  assert.deepEqual(both.marks.filter((m) => m.code === 'over_max').map((m) => [m.node, m.kind, m.apps.length]), [['familiar.forms', 'rule', 2]]);
});

test('a Seneschal (War of Immortals p. 62): manifest will and a spell of its choice for the patron\'s lesson, whatever the patron', () => {
  const ids = (r, list) => (r.held[list] ?? []).map((e) => e.id).sort();
  const HEXES = 'spells.focus';
  const ARCH = id(4);
  for (const [name, patron] of Object.entries(PATRONS)) {
    const [plain, r] = [witch(patron), witch(patron, { more: [[`${CLASS}/class-archetype`, SENESCHAL]] })];
    assert.deepEqual([ids(r, HEXES), ids(r, 'spellcasting.witch.learned')], [['witch:manifest_will'], []], name);
    // What isn't the lesson stays: its spell list, skill and familiar.
    assert.deepEqual([r.held['spellcasting.witch.tradition'], r.held['familiar.fixed'], Object.keys(SKILL_ATTRIBUTES).map((s) => r.n(`rank.skills.${s}`))],
      [plain.held['spellcasting.witch.tradition'], plain.held['familiar.fixed'], Object.keys(SKILL_ATTRIBUTES).map((s) => plain.n(`rank.skills.${s}`))], name);
    assert.ok(r.open.includes(`${ARCH}/familiar-spell`) && !r.open.some((s) => s.endsWith('/lesson-spell')), name);
    assert.deepEqual(r.replaced.map((x) => x.name).filter((x, i, all) => all.indexOf(x) === i), ['Patron’s lesson'], name);
  }
  const two = witch(SHADOW, { level: 2, more: [[`${CLASS}/class-archetype`, SENESCHAL], [`${ARCH}/familiar-spell`, SPELL.bane]] });
  assert.deepEqual([two.marks.filter((m) => m.kind !== 'info'), ids(two, 'spellcasting.witch.learned')], [[], ['spell_bane']]);
  // No picked spell of another tradition without a mark; crossed out, the lesson is back.
  assert.deepEqual(witch(SHADOW, { more: [[`${CLASS}/class-archetype`, SENESCHAL], [`${ARCH}/familiar-spell`, SPELL.heal]] }).marks.map((m) => m.code), ['off_list']);
  const { json } = two.doc();
  assert.deepEqual(json.character.feats.map((f) => f.feat.name).sort(), ['Seneschal Witch Dedication', "Witch's Charge"]);
  assert.deepEqual(validate(schema.$defs.pf2e_character_section, json.character, schema), []);
  assert.deepEqual(json.character.class_archetype.replaced, ['Patron’s lesson']);
  assert.ok(JSON.stringify(json.stat_block).includes('manifest will') && !JSON.stringify(json.stat_block).includes('shroud of night'));
  assert.ok(!two.not_encoded.some((x) => x.rules.some((l) => /aren't read yet/.test(l))));
  const off = witch(SHADOW, { more: [[`${CLASS}/class-archetype`, SENESCHAL]], steps: [{ kind: 'cross', id: id(60), v: 1, params: { on: { app: ARCH } } }] });
  assert.deepEqual([ids(off, HEXES), ids(off, 'spellcasting.witch.learned')], [['witch:shroud_of_night'], ['spell_fear']]);
  // Nor does its dedication, or the feat that gave, stay.
  const gone = witch(SHADOW, { level: 2, more: [[`${CLASS}/class-archetype`, SENESCHAL]], steps: [{ kind: 'cross', id: id(60), v: 1, params: { on: { app: ARCH } } }] });
  assert.deepEqual(gone.applications.filter((a) => a.record.type === 'feat').map((a) => [a.record.name, a.ended]), [['Seneschal Witch Dedication', true], ["Witch's Charge", true]]);
});

test('a Seneschal\'s later feats (War of Immortals pp. 62-63): saves in manifest will, message in the patron\'s tradition, and darkvision (fc82.93)', () => {
  const make = (patron, feats, more = []) => witch(patron, { level: 20, more: [[`${CLASS}/class-archetype`, SENESCHAL], ...more],
    steps: feats.map((n, i) => ({ kind: 'give', id: id(50 + i), v: 1, params: { record: refOf(LATER[n]) } })) });
  const r = make(SHADOW, Object.keys(LATER));
  assert.deepEqual(lines(r).filter((l) => /aren't read yet/.test(l)), []);
  const on = r.graph.view([{ situation: "in manifest will's area, against spells with the tradition trait you chose" }]);
  assert.deepEqual(['saves.fortitude', 'saves.reflex', 'saves.will', 'ac'].map((n) => on.resolve(n) - r.n(n)), [1, 1, 1, 0]);
  assert.ok(r.doc().json.stat_block.senses.special_senses.some((s) => s.name === 'Darkvision'));
  assert.ok(['fortitude', 'reflex', 'will'].every((s) => on.explain(`saves.${s}`).modifiers.some((c) => c.bonus_type === 'status' && c.value === 1)), 'a status bonus');
  // message: one innate cantrip, of 10th rank at 20th level, in whichever tradition the patron has.
  const innate = (x) => blocks(x).filter((b) => b.spells.spell_type === 'Innate Spells').map(({ spells: s }) => [s.name, s.spell_tradition, s.spell_list.map((l) => [l.cantrips, l.level, l.spells.map((e) => [e.name, e.links[0].aonid])])]);
  for (const [name, patron] of Object.entries(PATRONS)) {
    const [{ name: t }] = witch(patron).held['spellcasting.witch.tradition'];
    assert.deepEqual(innate(make(patron, ['patrons_whisper'])), [[`${t} Innate Spells`, t, [[true, 10, [['message', 1598]]]]]], name);
  }
  // No patron yet, or two of two traditions: it can't say which, and the document reports it.
  for (const x of [make(undefined, ['patrons_whisper']), make(SHADOW, ['patrons_whisper'], [[`${CLASS}/patron/patron`, SNOW]])]) {
    assert.deepEqual([innate(x), x.doc().skipped.filter((s) => s.list === 'spells.innate')], [[], [{ list: 'spells.innate', id: 'witch:message', why: 'no tradition' }]]);
  }
});

test('Patron\'s Glamour (War of Immortals p. 62): illusory disguise, once per day, in the patron\'s tradition at the rank of a witch\'s cantrips (fc82.94)', () => {
  const innate = (level, patron = SHADOW, n = 1) => blocks(witch(patron, { level, more: [[`${CLASS}/class-archetype`, SENESCHAL]],
    steps: Array.from({ length: n }, (_, i) => ({ kind: 'give', id: id(50 + i), v: 1, params: { record: refOf(CHARGE[3]) } })) }))
    .filter((b) => b.spells.spell_type === 'Innate Spells').map(({ spells: s }) => [s.spell_tradition, s.spell_list.map((l) => [l.cantrips, l.level, l.spells.map((e) => [e.name, e.count, e.links[0].aonid])])]);
  for (let level = 1; level <= 20; level++) assert.deepEqual(innate(level), [['Occult', [[undefined, Math.ceil(level / 2), [['illusory disguise', 1, 1568]]]]]], String(level));
  assert.equal(innate(4, STEWARD)[0][0], 'Primal');
  assert.deepEqual(innate(5, SHADOW, 2), innate(5), 'given twice, the rank and the spell are the same');
  // A person's own bonus changes the uses, as it does any number.
  const more = witch(SHADOW, { level: 4, more: [[`${CLASS}/class-archetype`, SENESCHAL]], steps: [{ kind: 'give', id: id(50), v: 1, params: { record: refOf(CHARGE[3]) } },
    { kind: 'give', id: id(51), v: 1, params: { record: { json: { name: 'Mine', effects: [{ target: 'innate.patrons_glamour.uses', value: 2 }] } } } }] });
  assert.deepEqual([blocks(more).find((b) => b.spells.spell_type === 'Innate Spells').spells.spell_list[0].spells[0].count, more.marks.filter((m) => m.code === 'bad_reference')], [3, []]);
  assert.deepEqual(Object.entries(more.doc().paths).filter(([p]) => p.endsWith('/spell_list/0/spells/0/count')).map(([, x]) => x.node), ['innate.patrons_glamour.uses']);
});

test('a Seneschal\'s spell is common and of 1st rank; manifest will is a cantrip; a patron given, or a second one, has no lesson either', () => {
  const ARCH = id(4);
  const seneschal = (more = [], steps = []) => witch(SHADOW, { more: [[`${CLASS}/class-archetype`, SENESCHAL], ...more], steps });
  const learn = (spell) => seneschal([[`${ARCH}/familiar-spell`, spell]]).marks.map((m) => [m.code, m.kind]);
  assert.deepEqual([['Plain', ['occult']], ['Uncommon', ['uncommon', 'occult']], ['Second', ['occult'], { rank: 2 }], ['Cantrip', ['occult', 'cantrip']], ['Focus', ['occult', 'focus'], { spell_type: 'focus' }]].map(([n, traits, rest]) => learn(made(SPELL.bane, n, traits, rest))),
    [[], [['off_list', 'ask']], [['off_list', 'rule']], [['off_list', 'rule']], [['off_list', 'rule']]]);
  const r = seneschal();
  assert.deepEqual(r.held['spells.focus'].map((e) => [e.name, e.aonid, e.cantrip]), [['manifest will', 2147, true]]);
  const taught = (x) => [x.held['spells.focus'].map((e) => e.id), held(x, 'learned').map((e) => e.id)];
  const second = seneschal([[`${CLASS}/patron/patron`, SNOW]]);
  assert.deepEqual([taught(second), codes(second).map(([c]) => c)], [[['witch:manifest_will'], []], ['over_count']]);
  const given = witch(undefined, { more: [[`${CLASS}/class-archetype`, SENESCHAL]], steps: [{ kind: 'give', id: id(50), v: 1, params: { record: refOf(SHADOW), level: 1 } }] });
  assert.deepEqual([taught(given), given.held['spellcasting.witch.tradition'].map((e) => e.id)], [[['witch:manifest_will'], []], ['occult']]);
  // Another class's subclass given to them isn't their patron, so it keeps what it gives.
  const order = read('subclasses/player_core/storm');
  published.set(order['entry-id'], order);
  const both = seneschal([], [{ kind: 'give', id: id(50), v: 1, params: { record: refOf(order), level: 1 } }]);
  assert.deepEqual([both.replaced.map((x) => x.app), both.held['spells.focus'].length], [[id(3)], 2]);
  // Crossed out, the spell it taught goes with it.
  const off = seneschal([[`${ARCH}/familiar-spell`, SPELL.bane]], [{ kind: 'cross', id: id(60), v: 1, params: { on: { app: ARCH } } }]);
  assert.deepEqual(taught(off), [['witch:shroud_of_night'], ['spell_fear']]);
});

// Levels 6 to 10 (Player Core pp. 188-189, fc82.99).
const UPPER = Object.fromEntries('ceremonial_knife greater_lesson incredible_familiar murksight spirit_familiar_witch stitched_familiar witchs_bottle double_double major_lesson witchs_communion enhanced_familiar'.split(' ').map((n) => [n, read(`feats/player_core/${n}`)]));
for (const p of Object.values(UPPER)) published.set(p['entry-id'], p);

test('Greater and Major Lesson: each lesson of its tier or lower, with its hex, its spell at its rank, and a Focus Point', () => {
  const options = (f) => overlayFor(refOf(f)).choices[0].options.map((o) => o.id);
  const [basic, greater, major] = [FEAT.basic_lesson, UPPER.greater_lesson, UPPER.major_lesson].map(options);
  assert.deepEqual([basic.length, greater.slice(-6), major.slice(-15)], [6, basic, greater]);
  const fresh = (lesson, r, before) => [r.held['spells.focus'], held(r, 'learned')].map((l, i) => l.filter((e) => !before[i].includes(e.id)).map((e) => [e.name, e.level ?? 0])).concat([lesson]);
  const GIVES = { mischief: ["deceiver's cloak", 'Mad Monkeys', 3], shadow: ['malicious shadow', 'Chilling Darkness', 3], snow: ['personal blizzard', 'Wall of Wind', 3], decay: ['mycological malady', 'Insect Form', 3], flock: ['sheltering wings', 'Levitate', 3],
    shark: ['blood in the water', 'Feet to Fins', 3], memory: ['unravel knowledge', 'Hypercognition', 3], vows: ['censure falsehoods', 'Ring of Truth', 3], favors: ['return the favor', 'Mind of Menace', 3],
    death: ['curse of death', 'Raise Dead', 6], renewal: ['restorative moment', 'Field of Life', 6], bargains: ['over the coals', 'Subconscious Suggestion', 5], frozen_queen: ['glacial heart', 'Wall of Ice', 5] };
  const plain = witch(SHADOW, { level: 10 });
  const before = [plain.held['spells.focus'].map((e) => e.id), held(plain, 'learned').map((e) => e.id)];
  for (const lesson of major.filter((x) => !basic.includes(x))) {
    const r = feat(10, UPPER.major_lesson, { lesson });
    const [hex, spell, rank] = GIVES[lesson];
    assert.deepEqual(fresh(lesson, r, before), [[[hex, 0]], [[spell, rank]], lesson]);
    assert.deepEqual([codes(r), r.n('focus_points') - plain.n('focus_points')], [lesson === 'frozen_queen' ? [['off_list', 'needs access, ask your GM: rare']] : [], 1], lesson);
    assert.ok(r.doc().json, lesson);
  }
  assert.deepEqual(codes(feat(6, UPPER.greater_lesson, { lesson: 'death' })).map(([c]) => c), ['off_list'], 'a major one waits for Major Lesson');
  const both = (second, first = FEAT.basic_lesson) => witch(SHADOW, { level: 6, more: [[`${CLASS}/witch-feat-2`, first], [`${id(4)}/lesson`, { value: 'life' }], [`${CLASS}/witch-feat-6`, UPPER.greater_lesson], [`${id(6)}/lesson`, { value: second }]] });
  assert.deepEqual([codes(both('dreams')), codes(both('life')).map(([c]) => c)], [[], ['not_distinct']]);
  assert.deepEqual(codes(both('life', OLDER.basic_lesson)).map(([c]) => c), ['not_distinct'], 'the older Basic Lesson counts too');
});

test('the other Witch feats of levels 6 to 10: two more familiar abilities, what the familiar does, and text', () => {
  const plain = witch(SHADOW, { level: 8 });
  const both = witch(SHADOW, { level: 8, more: [[`${CLASS}/witch-feat-2`, UPPER.enhanced_familiar], [`${CLASS}/witch-feat-8`, UPPER.incredible_familiar]] });
  assert.equal(both.n('familiar.abilities') - plain.n('familiar.abilities'), 4, 'a base of six, from two');
  const does = (r) => r.doc().json.character.familiar.abilities;
  for (const [f, name, patron] of [[UPPER.spirit_familiar_witch, 'Shed Spirit [two-actions] (spirit)', SHADOW], [UPPER.stitched_familiar, 'Stitching Strike [two-actions]', STEWARD]]) {
    const own = does(feat(8, f, {}, [], patron)).find((a) => a.name === name);
    assert.ok(own.text.endsWith(f.feat.abilities[0].effect), name);
  }
  for (const [n, level] of [['ceremonial_knife', 6], ['murksight', 8], ['double_double', 10], ['witchs_communion', 10]]) {
    const r = feat(level, UPPER[n]);
    const text = autos(r)[UPPER[n].name];
    for (const s of text.split('. ')) assert.ok(UPPER[n].feat.text.replace(/\s+/g, ' ').includes(s.replace(/\.$/, '')), `${n}: ${s}`);
  }
  assert.deepEqual(lines(feat(8, UPPER.witchs_bottle)), lines(plain), 'nothing on the sheet');
});
