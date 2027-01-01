// The Sorcerer: its features, bloodlines, repertoire and feats of levels 1 to 10 (Player Core 2 pp. 144-155, fc82.98.4, fc82.99), on the real root
// from copies of the published records. Made-up spells fill a repertoire, as pf2e-bard.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Registry, build } from '../src/index.js';
import { MODULES } from '../pf2e/modules.js';
import { mergeOverlay, overlayFor, ownRecord, printedRules } from '../pf2e/records.js';
import { characterDocument, play } from '../pf2e/character.js';
import { withPrerequisites } from '../pf2e/prerequisites.js';
import { validate } from './helpers/json-schema.js';
import { COMMON_LANGUAGES, SKILL_ATTRIBUTES } from '../pf2e/rules.js';

const read = (p) => JSON.parse(readFileSync(new URL(`./fixtures/character/published/${p}.json`, import.meta.url), 'utf8'));
const schema = JSON.parse(readFileSync(new URL('../schemas/lab-record-0.1.schema.json', import.meta.url), 'utf8'));
const SORCERER = read('classes/player_core_2/sorcerer');
const LINES = Object.fromEntries('aberrant angelic demonic diabolic draconic elemental fey hag imperial undead'.split(' ').map((n) => [n, read(`subclasses/player_core_2/${n}`)]));
const [AESIR, GENIE, OLD_IMPERIAL] = ['battlecry/aesir', 'advanced_players_guide/genie', 'core_rulebook/imperial'].map((p) => read(`subclasses/${p}`));
const FEATS = Object.fromEntries('arcane_evolution divine_evolution occult_evolution primal_evolution propelling_sorcery cantrip_expansion anoint_ally'.split(' ').map((n) => [n, read(`feats/player_core_2/${n}`)]));
const LATER = Object.fromEntries('advanced_bloodline greater_bloodline diverting_vortex energy_ward bloodline_resistance crossblooded_evolution explosion_of_power signature_spell_expansion'.split(' ').map((n) => [n, read(`feats/player_core_2/${n}`)]));
const [HEAL, FEAR, HASTE] = ['heal', 'fear', 'haste'].map((n) => read(`spells/player_core/${n}`));
let aonid = 90000;
const made = (name, rank, tradition, traits = [], type = 'spell') => ({ name, type: 'spell', 'entry-id': `00000000-0000-4000-8000-${String(aonid).padStart(12, '0')}`, 'game-id': '0'.repeat(32), aonid: aonid++, sources: [{ name: 'Player Core', page: 1 }],
  spell: { name, rank, spell_type: type, traits: traits.map((t) => ({ name: t })), spell_access: [{ access_type: 'tradition', name: tradition }] } });
const CANTRIPS = Array.from({ length: 7 }, (_, i) => made(`Cantrip ${i}`, 1, 'divine', ['Cantrip'], 'cantrip'));
const SPELLS = Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((r) => [r, Array.from({ length: 3 }, (_, i) => made(`Rank ${r} Spell ${i}`, r, 'divine'))]));
const [ARCANE, MENTAL, CALM] = [made('Arcane Learned', 1, 'arcane'), made('Mind Trick', 1, 'occult', ['Mental']), made('Occult Calm', 1, 'occult')];
const published = new Map([SORCERER, read('weapons/player_core/fist'), ...Object.values(LINES), AESIR, GENIE, OLD_IMPERIAL, ...Object.values(FEATS), ...Object.values(LATER), HEAL, FEAR, HASTE, ...CANTRIPS, ...Object.values(SPELLS).flat(), ARCANE, MENTAL, CALM].map((p) => [p['entry-id'], p]));
const REGISTRY = new Registry();
for (const [hash, fn] of Object.entries(MODULES)) REGISTRY.addModule(hash, fn);
const LISTS = { skills: Object.keys(SKILL_ATTRIBUTES), languages: COMMON_LANGUAGES };
const ROOT = overlayFor({ id: 'pf2e:rules:character' });
const refOf = (p) => ({ name: p.name, entry_id: p['entry-id'], game_id: p['game-id'], version: '1.0', book: p.sources[0].name, page: p.sources[0].page });
const recordFor = (ref) => (ref.id === ROOT.id ? ROOT : published.has(ref.entry_id) ? mergeOverlay(published.get(ref.entry_id), overlayFor(ref)) : ownRecord(ref));
const id = (n) => `01JG4ZH000000000000000${String(n).padStart(4, '0')}`;
const at = (feature) => `${id(2)}/${feature}`;
const [REP, SIG] = [at('spell-repertoire'), at('signature-spells')];

// line: a bloodline, or [bloodline, { choice: option }]. more: [slot, pick], from the fourth step on.
function sorcerer({ level = 1, line = LINES.angelic, more = [] } = {}) {
  const [bloodline, chosen = {}] = [line].flat();
  const picks = [['root/level', { number: level }], ['root/class', SORCERER], ...(bloodline ? [[`${at('bloodline')}/bloodline`, bloodline]] : []), ...Object.entries(chosen).map(([c, v]) => [`${id(3)}/${c}`, { value: v }]), ...more];
  const r = withPrerequisites(build(ROOT, picks.map(([slot, p], i) => ({ kind: 'choice', id: id(i + 1), v: 1, params: { slot, pick: p.sources ? refOf(p) : p } })), recordFor, { registry: REGISTRY, lists: LISTS }));
  return Object.assign(r, { n: (x, ...on) => r.graph.view(on.map((situation) => ({ situation }))).resolve(x), doc: () => characterDocument(r, { name: 'X' }) });
}
const learned = (r) => r.held['spellcasting.sorcerer.learned'] ?? [];
const gifts = (r) => learned(r).map((e) => `${e.traits?.includes('cantrip') ? 'c' : e.level} ${e.name}`).sort();
const lines = (r) => r.not_encoded.flatMap((x) => x.rules);
const wrong = (r) => r.marks.filter((m) => !['empty', 'unfilled', 'missing'].includes(m.code));
const abilities = (r) => Object.fromEntries((r.doc().json.stat_block.defense.automatic_abilities ?? []).map((a) => [a.name, a.text]));
const blocks = (r) => r.doc().json.stat_block.offense.offensive_actions.filter((a) => a.offensive_action_type === 'spells');

test('the class: every named feature at its printed level, and its ranks', () => {
  const own = overlayFor({ entry_id: SORCERER['entry-id'] });
  const SHARED = ['ancestry and background', 'attribute boosts', 'initial proficiencies', 'skill feats', 'sorcerer feats', 'general feats', 'skill increases', 'ancestry feats'];
  assert.deepEqual(own.grants.map((g) => `${ownRecord(g.ref).name} ${g.level}`.toLowerCase()).sort(), SORCERER.class.features.filter((f) => !SHARED.includes(f.name.toLowerCase())).map((f) => `${f.name} ${f.level}`.toLowerCase()).sort());
  const ranks = (level) => { const r = sorcerer({ level }); return ['saves.fortitude', 'saves.reflex', 'saves.will', 'perception', 'weapons.simple', 'weapons.unarmed', 'armor.unarmored', 'spellcasting.sorcerer'].map((n) => r.n(`rank.${n}`)).join(''); };
  assert.deepEqual([1, 5, 7, 9, 11, 13, 15, 17, 19].map(ranks), ['11211111', '21211111', '21211112', '22211112', '22222212', '22222222', '22222223', '22322223', '22322224']);
  const r = sorcerer({ level: 20 });
  assert.deepEqual(wrong(r), []);
  assert.deepEqual(lines(r), []);
});

test('slots and repertoire: the table, less the bloodline\'s gifts', () => {
  for (const row of SORCERER.class.spell_slots.rows) {
    const r = sorcerer({ level: row.level });
    assert.equal(r.n('spellcasting.sorcerer.cantrip_picks'), 4);
    // Each slot is a spell known: the picks at that rank and the gift.
    const rank = (k) => 1 + overlayRank(k, row.level);
    for (const k of Object.keys(row.slots)) {
      const slots = Number.parseInt(row.slots[k], 10) || 0;
      assert.equal(r.n(`spellcasting.sorcerer.slots.${k}`), slots);
      if (slots && k !== '10') assert.equal(rank(Number(k)), slots, `rank ${k} at ${row.level}`);
    }
  }
});
const LEARNS = ownRecord({ id: 'pf2e:class-feature:sorcerer:spell-repertoire' }).choices.filter((c) => c.adds?.rank);
const overlayRank = (k, level) => LEARNS.filter((c) => c.adds.rank === k && c.level <= level).reduce((n, c) => n + c.count, 0);

test('every bloodline: a tradition, two skills, ten gifts at their levels, a bloodline spell and blood magic', () => {
  const all = [...Object.entries(LINES).flatMap(([n, l]) => (n === 'draconic' ? ['arcane', 'divine', 'occult', 'primal', 'adamantine', 'conspirator', 'diabolic', 'empyreal', 'fortune', 'horned', 'mirage', 'omen'].map((v) => [l, { exemplar: v }])
    : n === 'elemental' ? ['air', 'earth', 'fire', 'metal', 'water', 'wood'].map((v) => [l, { influence: v }]) : [[l]])), [AESIR]];
  assert.equal(all.length, 27);
  for (const line of all) {
    const r = sorcerer({ level: 17, line });
    const name = `${line[0].name} ${JSON.stringify(line[1] ?? '')}`;
    assert.deepEqual([wrong(r), lines(r)], [[], []], name);
    assert.equal(r.held['spellcasting.sorcerer.tradition'].length, 1, name);
    assert.equal(Object.keys(SKILL_ATTRIBUTES).filter((s) => r.n(`rank.skills.${s}`) === 1).length, 2, name);
    assert.deepEqual(gifts(r).map((g) => g[0]).join(''), '123456789c', name);
    assert.deepEqual([1, 3, 9].map((level) => learned(sorcerer({ level, line })).length), [2, 3, 6], name);
    assert.equal(r.held['spells.focus'].length, 1, name);
    assert.ok(Object.keys(abilities(r)).some((a) => a.startsWith('Blood Magic (')), name);
  }
});

test('what the book prints: angelic, the draconic exemplars and the elements', () => {
  assert.deepEqual(gifts(sorcerer({ level: 17 })), ['1 Heal', '2 Spiritual Armament', '3 Holy Light', '4 Divine Wrath', '5 Divine Immolation', '6 Blessed Boundary', '7 Divine Decree', '8 Moment of Renewal', '9 Foresight', 'c Light']);
  const dragon = (exemplar) => { const r = sorcerer({ level: 17, line: [LINES.draconic, { exemplar }] }); return [r.held['spellcasting.sorcerer.tradition'][0].id, ...gifts(r).filter((g) => /^[258]/.test(g))]; };
  assert.deepEqual(dragon('occult'), ['occult', '2 Blood Vendetta', '5 Slither', '8 Unrelenting Observation']);
  assert.deepEqual(dragon('omen'), ['occult', '2 Status', '5 Wave of Despair', '8 Quandary']);
  const element = (influence) => { const r = sorcerer({ level: 11, line: [LINES.elemental, { influence }] }); return [...gifts(r).filter((g) => /^[c136]/.test(g)), abilities(r)['Blood Magic Damage']]; };
  assert.deepEqual(element('metal'), ['1 Thunderstrike', '3 Lightning Bolt', '6 Chain Lightning', 'c Electric Arc', "Your blood magic's damage is piercing."]);
  const fire = abilities(sorcerer({ level: 11, line: [LINES.elemental, { influence: 'fire' }] }));
  assert.deepEqual([fire['Sorcerous Gift (Tree of Seasons)'], fire['Sorcerous Gift (Elemental Form)']], ['All pods are summer.', 'Elemental influence only.']);
  // Until you choose, there is no tradition.
  assert.equal(sorcerer({ line: LINES.draconic }).held['spellcasting.sorcerer.tradition'].length, 0);
});

test('blood magic: a bonus to you is a switch', () => {
  const gain = (line, node, ...on) => { const r = sorcerer({ line }); return r.n(node, ...on) - r.n(node); };
  assert.deepEqual(['fortitude', 'reflex', 'will'].map((s) => gain(LINES.angelic, `saves.${s}`, 'with Divine Aura')), [1, 1, 1]);
  assert.deepEqual(['fortitude', 'will'].map((s) => gain(LINES.aberrant, `saves.${s}`, 'with Eerie Veil')), [0, 2]);
  assert.equal(gain([LINES.draconic, { exemplar: 'arcane' }], 'ac', 'with Scaly Hide'), 1);
  assert.equal(gain(LINES.fey, 'skills.performance', 'with Cloak of Ribbons'), 2);
  assert.deepEqual(['ac', 'saves.will'].map((n) => gain(LINES.imperial, n, 'with Imperious Defense, for AC')), [1, 0]);
  assert.deepEqual(['ac', 'saves.will'].map((n) => gain(LINES.imperial, n, 'with Imperious Defense, for saving throws')), [0, 1]);
  assert.deepEqual(play(sorcerer({ line: LINES.undead }), { name: 'X' }).switches.situations, []);
});

test('the sheet: one block of the bloodline\'s tradition, with slots, and the bloodline spell with its numbers', () => {
  const more = [...CANTRIPS.slice(0, 4).map((c) => [`${REP}/repertoire-cantrips`, c]), ...SPELLS[1].slice(0, 2).map((x) => [`${REP}/repertoire-level-1`, x])];
  const r = sorcerer({ more });
  assert.deepEqual(wrong(r), []);
  const doc = r.doc();
  assert.deepEqual(validate(schema.$defs.pf2e_character_section, doc.json.character, schema), []);
  const [focus, known] = [/Focus|Bloodline/, /Spontaneous/].map((x) => blocks(r).find((b) => x.test(b.name)));
  assert.equal(known.name, 'Divine Spontaneous Spells');
  assert.deepEqual(known.spells.spell_list.map((l) => l.spells.map((s) => s.name + (s.count_text ? ` ${s.count_text}` : ''))), [['heal', 'rank 1 spell 0', 'rank 1 spell 1 3 slots'], ['cantrip 0', 'cantrip 1', 'cantrip 2', 'cantrip 3', 'light']]);
  assert.deepEqual([focus.name, focus.spells.spell_list[0].spells[0].name, focus.spells.saving_throw.dc], ['Sorcerer Bloodline Spells', 'angelic halo', r.n('spellcasting.sorcerer.dc')]);
  // A spell of another tradition isn't offered, and a gift picked again adds nothing.
  assert.ok(wrong(sorcerer({ more: [[`${REP}/repertoire-level-1`, ARCANE]] })).length > 0);
  assert.ok(sorcerer({ more: [[`${REP}/repertoire-level-1`, HEAL]] }).marks.some((m) => m.code === 'repeated'));
});

test('signature spells: one of each rank, a gift among them', () => {
  const r = sorcerer({ level: 3, more: [[`${SIG}/signature-1`, { value: 'spell_heal_1' }], [`${SIG}/signature-2`, { value: 'spell_spiritual_armament_2' }]] });
  assert.deepEqual(wrong(r), []);
  assert.ok(wrong(sorcerer({ level: 3, more: [[`${SIG}/signature-1`, { value: 'spell_spiritual_armament_2' }]] })).length > 0, 'not at another rank');
});

test('the feats: evolutions need their tradition, and what each gives', () => {
  const slot = `${id(2)}/sorcerer-feat-4`;
  const evolve = (feat, line, more = []) => sorcerer({ level: 4, line, more: [[slot, FEATS[feat]], ...more] });
  const lacks = (r) => r.marks.filter((m) => m.code === 'prerequisite').map((m) => m.text);
  for (const [feat, yes] of [['arcane_evolution', 'imperial'], ['divine_evolution', 'angelic'], ['occult_evolution', 'hag'], ['primal_evolution', 'fey']]) {
    assert.deepEqual([lacks(evolve(feat, LINES[yes])), evolve(feat, LINES[yes]).prerequisites], [[], []], feat);
    assert.deepEqual(lacks(evolve(feat, LINES[yes === 'fey' ? 'hag' : 'fey'])), [`bloodline that grants ${feat.split('_')[0]} spells`], feat);
  }
  assert.deepEqual(lacks(evolve('primal_evolution', [LINES.draconic, { exemplar: 'primal' }])), []);
  assert.match(abilities(evolve('divine_evolution', LINES.angelic))['Divine Evolution'], /only to cast your choice of heal or harm/);
  const [ARC, OCC] = [id(4), id(4)];
  // Arcane: a skill, and for the day a signature spell or one from the book.
  const book = [[`${ARC}/skill`, { value: 'stealth' }], [`${ARC}/book`, ARCANE]];
  const arcane = evolve('arcane_evolution', LINES.imperial, [...book, [`${ARC}/evolution-spell`, ARCANE]]);
  assert.deepEqual(wrong(arcane), []);
  assert.equal(arcane.n('rank.skills.stealth'), 1);
  assert.ok(gifts(arcane).includes('1 Arcane Learned'));
  assert.ok(!gifts(evolve('arcane_evolution', LINES.imperial, book)).includes('1 Arcane Learned'), 'only once prepared');
  // Occult: a mental occult spell.
  const occult = (spell) => evolve('occult_evolution', LINES.hag, [[`${OCC}/evolution-spell`, spell]]);
  assert.deepEqual(wrong(occult(MENTAL)), []);
  assert.ok(gifts(occult(MENTAL)).includes('1 Mind Trick'));
  assert.ok(wrong(occult(CALM)).length > 0, 'not mental');
  const two = sorcerer({ level: 2, more: [[`${id(2)}/sorcerer-feat-2`, FEATS.propelling_sorcery]] });
  assert.match(abilities(two)['Blood Magic (Propelling Sorcery)'], /^You channel your magic outward/);
  assert.equal(sorcerer({ level: 2, more: [[`${id(2)}/sorcerer-feat-2`, FEATS.cantrip_expansion]] }).n('spellcasting.sorcerer.cantrip_picks'), 6);
  assert.deepEqual(lines(sorcerer({ level: 2, more: [[`${id(2)}/sorcerer-feat-2`, FEATS.anoint_ally]] })), []);
});

test('Divine and Primal Evolution: a slot of their own at the highest rank below 10th', () => {
  const evolve = (feat, line, level) => sorcerer({ level, line, more: [[`${id(2)}/sorcerer-feat-4`, FEATS[feat]]] });
  const casts = (r) => r.doc().json.character.spellcasting[0];
  for (const [feat, line, name, spells] of [['divine_evolution', LINES.angelic, 'Divine Evolution', ['heal', 'harm']], ['primal_evolution', LINES.fey, 'Primal Evolution', ['summon animal', 'summon plant or fungus']]]) {
    for (const [level, rank] of [[4, 2], [5, 3], [18, 9], [20, 9]]) {
      const r = evolve(feat, line, level);
      const doc = r.doc();
      assert.deepEqual(validate(schema.$defs.pf2e_character_section, doc.json.character, schema), []);
      const [extra] = casts(r).extra_slots;
      assert.deepEqual([extra.name, extra.slots, extra.rank, extra.spells.map((s) => s.name)], [name, 1, rank, spells], `${level}`);
      assert.deepEqual(casts(r).slots, casts(sorcerer({ level, line })).slots, "not in the class's slots");
      const block = blocks(r).find((b) => b.name === name);
      assert.deepEqual(block.spells.spell_list.map((l) => [l.level, l.spells.map((s) => `${s.name}${s.count_text ? ` ${s.count_text}` : ''}`)]), [[rank, [...spells].sort().map((s, i) => (i ? `${s} 1 slot` : s))]]);
      assert.equal(r.applications.find((a) => a.path === doc.paths['/character/spellcasting/0/extra_slots/0'].app).record.name, name);
    }
  }
  assert.ok(!('extra_slots' in casts(sorcerer({ level: 4 }))));
  // A homemade entry that can't be read is skipped and reported.
  const own = (entry) => { const r = sorcerer({ level: 4, more: [[`${id(2)}/sorcerer-feat-4`, FEATS.divine_evolution]] }); r.held['spellcasting.sorcerer.extra_slots'].push({ id: 'mine', name: 'Mine', slots: 1, spells: [{ name: 'heal' }], sources: ['x@y'], ...entry }); return r.doc(); };
  for (const entry of [{ name: ' ' }, { slots: 0 }, { spells: [] }, { spells: 'heal' }, { spells: [{ name: '' }] }, { spells: [null] }]) {
    const doc = own(entry);
    assert.deepEqual([doc.json.character.spellcasting[0].extra_slots.length, doc.skipped.filter((x) => x.id === 'mine').length], [1, 1], JSON.stringify(entry));
  }
  assert.equal(own({}).json.character.spellcasting[0].extra_slots.length, 2);
  assert.deepEqual(lines(evolve('divine_evolution', LINES.angelic, 4)), []);
});

test('an older bloodline is read too, and says what it can\'t', () => {
  const rules = printedRules(GENIE);
  assert.ok(rules.not_encoded.includes('Genie: its 2nd spell: "variable". Not on the sheet'));
  assert.ok(rules.not_encoded.some((l) => /from before the remaster/.test(l)));
  assert.match(abilities(sorcerer())['Blood Magic'], /you choose one blood magic effect you know/);
  assert.ok(rules.not_encoded.includes('Genie: Genie Type: there is no choice for it on the sheet, only its text'));
  const old = sorcerer({ line: OLD_IMPERIAL });
  assert.deepEqual(['skills.stealth', 'skills.arcana', 'saves.will'].map((n) => old.n(n, 'with Imperial blood magic') - old.n(n)), [1, 1, 0]);
  const r = sorcerer({ line: GENIE });
  assert.deepEqual([gifts(r), r.held['spellcasting.sorcerer.tradition'][0].id], [['1 Illusory Disguise', 'c Detect Magic'], 'arcane']);
});

// Levels 6 to 10 (fc82.99), each in its own level's slot, which is the fourth step.
const later = (name, { level = 10, more = [], ...o } = {}) => sorcerer({ level, ...o, more: [...(name ? [[at(`sorcerer-feat-${LATER[name].feat.level}`), LATER[name]]] : []), ...more] });

test('levels 6 to 10: each is read and in its slot with no mark, and what it says is print\'s', () => {
  const plain = (x) => x.replace(/[*\u2019]/g, (c) => (c === '*' ? '' : "'")).replace(/\s+/g, ' ');
  for (const [k, f] of Object.entries(LATER)) {
    const r = later(k);
    assert.deepEqual([wrong(r), lines(r).filter((l) => l.startsWith(f.name)).length], [[], ['energy_ward', 'crossblooded_evolution'].includes(k) ? 1 : 0], k);
  }
  const said = abilities(later('explosion_of_power'))['Blood Magic (Explosion of Power)'];
  assert.ok(plain(LATER.explosion_of_power.feat.text).endsWith(plain(said)));
});

test('Advanced and Greater Bloodline: each bloodline\'s spell, and a Focus Point with it', () => {
  const both = [[at('sorcerer-feat-6'), LATER.advanced_bloodline], [at('sorcerer-feat-10'), LATER.greater_bloodline]];
  for (const [k, line] of [...Object.entries(LINES), ['aesir', AESIR], ['genie', GENIE], ['old_imperial', OLD_IMPERIAL]]) {
    const print = line.subclass.sections.find((s) => s.name === 'Bloodline Spells');
    const tiers = ['initial', 'advanced', 'greater'].map((w) => new RegExp(`${w}: \\*([^*]+)\\*`).exec(print.text)[1]);
    const foci = (r) => [r.held['spells.focus'].map((e) => `${e.name} ${e.aonid}`).sort(), r.n('focus_points')];
    const want = (...n) => [n.map((i) => `${tiers[i]} ${print.links.find((l) => l.name === tiers[i]).aonid}`).sort(), n.length];
    assert.deepEqual([foci(later(null, { line })), foci(later('advanced_bloodline', { line })), foci(later('greater_bloodline', { line })), foci(later(null, { line, more: both }))], [want(0), want(0, 1), want(0, 2), want(0, 1, 2)], k);
  }
});

test('Diverting Vortex and Bloodline Resistance: +1 status', () => {
  const v = later('diverting_vortex');
  assert.equal(v.n('ac', 'with Diverting Vortex, against ranged weapon attacks and physical ranged unarmed attacks') - v.n('ac'), 1);
  const b = later('bloodline_resistance');
  const on = b.graph.view([{ against: 'spells and magical effects' }]);
  assert.deepEqual(['saves.fortitude', 'saves.reflex', 'saves.will', 'ac'].map((n) => on.resolve(n) - b.n(n)), [1, 1, 1, 0]);
});

test('Crossblooded Evolution: another bloodline\'s blood magic as that bloodline has it, and nothing else of it', () => {
  const cross = (value, line = LINES.hag) => later('crossblooded_evolution', { line, more: [[`${id(4)}/bloodline`, { value }]] });
  const magic = (r) => Object.fromEntries(Object.entries(abilities(r)).filter(([n]) => n.startsWith('Blood Magic (')));
  const switches = (r) => play(r, {}).switches.situations.map((s) => s.situation).filter(Boolean).sort();
  const own = later(null, { line: LINES.hag });
  for (const [k, line] of [...Object.entries(LINES), ['aesir', AESIR]].filter(([n]) => n !== 'hag')) {
    const r = cross(k === 'elemental' ? 'elemental_air' : k);
    const theirs = later(null, { line: k === 'elemental' ? [line, { influence: 'air' }] : k === 'draconic' ? [line, { exemplar: 'arcane' }] : line });
    assert.deepEqual([wrong(r), magic(r)], [[], { ...magic(own), ...magic(theirs) }], k);
    assert.deepEqual(switches(r), [...new Set([...switches(own), ...switches(theirs)])].sort(), k);
    assert.deepEqual([gifts(r), r.held['spells.focus'].map((e) => e.name), r.held['spellcasting.sorcerer.tradition']?.map((e) => e.id)], [gifts(own), own.held['spells.focus'].map((e) => e.name), own.held['spellcasting.sorcerer.tradition']?.map((e) => e.id)], k);
  }
  assert.equal(abilities(cross('elemental_metal'))['Blood Magic Damage (Crossblooded Evolution)'], "Your elemental blood magic's damage is piercing.");
  // The influences are print's.
  for (const o of ['air', 'earth', 'fire', 'metal', 'water', 'wood']) {
    const printed = abilities(later(null, { line: [LINES.elemental, { influence: o }] }))['Blood Magic Damage'];
    assert.equal(abilities(cross(`elemental_${o}`))['Blood Magic Damage (Crossblooded Evolution)'].split(' is ')[1], printed.split(' is ')[1], o);
  }
  assert.deepEqual(wrong(cross('hag')).filter((m) => m.kind === 'rule').map((m) => m.reason), ["your own bloodline's"]);
});

test('Signature Spell Expansion: two more signature spells, of 3rd rank or lower', () => {
  const r = later('signature_spell_expansion', { line: LINES.angelic, more: [[`${id(4)}/signature`, { value: learned(later(null)).find((e) => e.level === 2).id }], [`${id(4)}/signature`, { value: learned(later(null)).find((e) => e.level === 3).id }]] });
  const signed = (x) => x.doc().json.character.spellcasting[0].learned.filter((e) => e.signature).map((e) => e.rank).sort();
  assert.deepEqual([wrong(r), signed(r), signed(later(null))], [[], [2, 3], []]);
  const high = later('signature_spell_expansion', { more: [[`${id(4)}/signature`, { value: learned(later(null)).find((e) => e.level === 5).id }]] });
  assert.equal(wrong(high).length, 1);
  const second = learned(later(null)).find((e) => e.level === 2).id;
  const own = later('signature_spell_expansion', { more: [[`${id(4)}/signature`, { value: second }], [`${id(2)}/signature-spells/signature-2`, { value: second }]] });
  assert.deepEqual(own.marks.filter((m) => m.code === 'not_distinct').length, 1, "one the class's own pick has");
});
